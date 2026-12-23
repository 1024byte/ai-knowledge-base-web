import { ref } from 'vue'
import { chatApi } from '@/api/chat'
import { knowledgeBaseApi } from '@/api/knowledgeBase'
import type { ChatMessage, SearchResult, SessionInfo, SourceSegment } from '@/types/chat'
import type { KnowledgeBaseOption } from '@/types/knowledge-base'

/** 旧接口只返回文件名，包装成片段结构，保证面板可复用 */
const toSegments = (sources: string[] | undefined): SourceSegment[] =>
  (sources ?? []).map((source, i) => ({
    index: i + 1,
    content: '',
    source,
    score: 0,
    docId: null,
    chunkIndex: null,
    category: null,
    previewUrl: null
  }))

/** 从片段列表提取文件名，供旧格式降级展示 */
const toSources = (segments: SourceSegment[]): string[] =>
  segments.map((s) => s.source).filter((s): s is string => !!s)

const SESSION_STORAGE_KEY = 'knowledge_base_session_id'
const SCOPE_STORAGE_KEY = 'chat_scope_kb_id'

/** 读取持久化的问答范围；null 表示尚未选定知识库（不发起检索） */
const readScopeKbId = (): number | null => {
  const raw = localStorage.getItem(SCOPE_STORAGE_KEY)
  if (!raw) return null
  const num = Number(raw)
  return Number.isFinite(num) && num > 0 ? num : null
}

export function useChat() {
  const messages = ref<ChatMessage[]>([])
  const isLoading = ref(false)
  const isStreaming = ref(false)
  const searchResults = ref<SearchResult[]>([])
  const sessionId = ref('')
  const sessions = ref<SessionInfo[]>([])
  /** 当前问答范围：单库检索，null = 暂无可选知识库（不可提问） */
  const scopeKbId = ref<number | null>(readScopeKbId())
  const kbOptions = ref<KnowledgeBaseOption[]>([])

  let abortController: AbortController | null = null

  const ensureSessionId = () => {
    if (!sessionId.value) {
      sessionId.value = crypto.randomUUID()
      localStorage.setItem(SESSION_STORAGE_KEY, sessionId.value)
    }
  }

  const restoreSession = async () => {
    const savedSessionId = localStorage.getItem(SESSION_STORAGE_KEY)
    if (!savedSessionId) return

    sessionId.value = savedSessionId
    try {
      const history = await chatApi.getHistory(savedSessionId)
      messages.value = history.map((msg, index) => ({
        id: index + 1,
        role: msg.role,
        content: msg.content,
        // 优先结构化引用；旧会话只有文件名时降级展示
        sources: msg.sources ?? [],
        sourceSegments: msg.sourceSegments ?? [],
        timestamp: new Date(msg.createTime)
      }))
    } catch (error) {
      console.error('[Chat] 恢复会话失败:', error)
      sessionId.value = ''
      localStorage.removeItem(SESSION_STORAGE_KEY)
    }
  }

  const switchSession = async (targetSessionId: string) => {
    sessionId.value = targetSessionId
    localStorage.setItem(SESSION_STORAGE_KEY, targetSessionId)
    try {
      const history = await chatApi.getHistory(targetSessionId)
      messages.value = history.map((msg, index) => ({
        id: index + 1,
        role: msg.role,
        content: msg.content,
        // 优先结构化引用；旧会话只有文件名时降级展示
        sources: msg.sources ?? [],
        sourceSegments: msg.sourceSegments ?? [],
        timestamp: new Date(msg.createTime)
      }))
      // 恢复该会话最近一次使用的问答范围（会话列表已带 kbId）
      if (sessions.value.length > 0) {
        const target = sessions.value.find((s) => s.sessionId === targetSessionId)
        const targetKbId = target?.kbId ?? null
        // 会话记录的库仍可检索时恢复；否则保留当前范围，避免下拉出现无匹配项
        if (targetKbId != null && kbOptions.value.some((k) => k.id === targetKbId)) {
          setScopeKbId(targetKbId)
        }
      }
    } catch (error) {
      console.error('[Chat] 切换会话失败:', error)
      messages.value = []
    }
  }

  /** 切换问答范围（单库）；null 表示暂无可用知识库 */
  const setScopeKbId = (kbId: number | null) => {
    scopeKbId.value = kbId
    if (kbId == null) {
      localStorage.removeItem(SCOPE_STORAGE_KEY)
    } else {
      localStorage.setItem(SCOPE_STORAGE_KEY, String(kbId))
    }
  }

  /**
   * 加载可选知识库，并把问答范围收敛为单个知识库：
   * 优先沿用上次选择，其次回退到第一个可选知识库；无任何可选库时置空（不可提问）。
   */
  const loadKbOptions = async () => {
    try {
      kbOptions.value = await knowledgeBaseApi.getSelectable()
      const current = scopeKbId.value
      if (current != null && kbOptions.value.some((k) => k.id === current)) {
        return
      }
      setScopeKbId(kbOptions.value.length > 0 ? kbOptions.value[0].id : null)
    } catch (error) {
      console.error('[Chat] 加载知识库范围失败:', error)
      kbOptions.value = []
      setScopeKbId(null)
    }
  }

  const tryStreamAsk = (question: string, assistantIndex: number, kbId: number | null): Promise<boolean> => {
    return new Promise((resolve) => {
      let resolved = false
      let messageId: string | null = null
      let receivedSources = false

      const applySources = (list: SourceSegment[]) => {
        receivedSources = true
        const msg = messages.value[assistantIndex]
        // 整体替换，不追加：第二次推送的是精确过滤后的列表
        msg.sourceSegments = list
        msg.sources = toSources(list)
        msg.sourcesPending = !!msg.streaming
      }

      chatApi.askStream(
        question,
        sessionId.value,
        kbId,
        {
          onStart: (msgId: string, _sessId: string) => {
            messageId = msgId
            console.log('[Chat] SSE start, messageId:', messageId)
          },
          onToken: (token: string) => {
            if (token) {
              messages.value[assistantIndex].content += token
            }
          },
          onSources: applySources,
          onDone: (_sessionId: string) => {
            if (resolved) return
            resolved = true
            console.log('[Chat] 流式完成')
            const msg = messages.value[assistantIndex]
            msg.streaming = false
            msg.sourcesPending = false
            // 全程未收到 sources 事件（旧后端 / 事件丢失）时兜底补拉一次
            if (!receivedSources && messageId) {
              chatApi.getSources(messageId)
                .then((data) => {
                  msg.sourceSegments = data
                  msg.sources = toSources(data)
                })
                .catch((err) => console.warn('[Chat] 兜底获取引用来源失败:', err))
            }
            resolve(true)
          },
          onError: (error: string) => {
            if (resolved) return
            resolved = true
            console.warn('[Chat] 流式失败:', error, '→ 降级到旧接口')
            resolve(false)
          }
        },
        abortController?.signal
      ).catch((err: any) => {
        if (err.name === 'AbortError') {
          if (!resolved) {
            resolved = true
            resolve(false)
          }
          return
        }
        if (!resolved) {
          resolved = true
          console.warn('[Chat] 流式异常:', err.message, '→ 降级到旧接口')
          resolve(false)
        }
      })
    })
  }

  const fallbackAsk = async (question: string, assistantIndex: number, kbId: number | null) => {
    const msg = messages.value[assistantIndex]
    console.log('[Chat] 使用旧接口 /chat/ask')
    try {
      const response = await chatApi.ask(question, sessionId.value, kbId)
      msg.content = response.answer
      // 优先使用旧接口返回的结构化引用片段（含正文快照与预览链接）；
      // 仅在后端未返回该字段时，降级为仅文件名的包装结构
      const segments = response.sourceSegments?.length
        ? response.sourceSegments
        : toSegments(response.sources)
      msg.sourceSegments = segments
      msg.sources = response.sources ?? toSources(segments)
      msg.processingTimeMs = response.processingTimeMs
      msg.streaming = false
    } catch (error: any) {
      console.error('[Chat] 旧接口也失败了:', error)
      if (!msg.content) {
        msg.content = '抱歉，发生了错误，请稍后重试。'
      }
      msg.streaming = false
    }
  }

  const sendMessage = async (question: string) => {
    // 单库检索：未选定知识库时不发起提问，避免退化为全库检索
    const kbId = scopeKbId.value
    if (kbId == null) {
      console.warn('[Chat] 未选定检索知识库，已忽略本次提问')
      return
    }

    ensureSessionId()

    // 本轮问答使用的范围：仅在发送时读取，切换范围只影响后续提问
    console.log('[Chat] 发送问题:', question.substring(0, 50), '范围: kbId=', kbId)

    messages.value.push({
      id: Date.now(),
      role: 'user',
      content: question,
      timestamp: new Date()
    })

    messages.value.push({
      id: Date.now() + 1,
      role: 'assistant',
      content: '',
      sources: [],
      timestamp: new Date(),
      streaming: true
    })
    const assistantIndex = messages.value.length - 1

    console.log('[Chat] 消息数组长度:', messages.value.length, 'assistantIndex:', assistantIndex)

    isLoading.value = true
    isStreaming.value = true
    abortController = new AbortController()

    const streamSuccess = await tryStreamAsk(question, assistantIndex, kbId)

    if (!streamSuccess) {
      const wasAborted = abortController === null
      if (wasAborted) {
        if (!messages.value[assistantIndex].content) {
          messages.value[assistantIndex].content = '（已停止生成）'
        }
        messages.value[assistantIndex].streaming = false
      } else {
        messages.value[assistantIndex].content = ''
        messages.value[assistantIndex].streaming = true
        await fallbackAsk(question, assistantIndex, kbId)
      }
    }

    isLoading.value = false
    isStreaming.value = false
    abortController = null
  }

  const stopStreaming = () => {
    if (abortController) {
      abortController.abort()
      abortController = null
    }
  }

  const searchDocuments = async (query: string, topK: number = 5) => {
    isLoading.value = true
    try {
      searchResults.value = await chatApi.search(query, topK)
    } catch (error) {
      console.error('[Chat] 搜索失败:', error)
      searchResults.value = []
    } finally {
      isLoading.value = false
    }
  }

  const fetchSessions = async () => {
    try {
      sessions.value = await chatApi.getSessions()
    } catch (error) {
      console.error('[Chat] 加载会话列表失败:', error)
      sessions.value = []
    }
  }

  const deleteSession = async (targetSessionId: string) => {
    try {
      await chatApi.deleteSession(targetSessionId)
      sessions.value = sessions.value.filter(s => s.sessionId !== targetSessionId)
      if (sessionId.value === targetSessionId) {
        messages.value = []
        sessionId.value = ''
        localStorage.removeItem(SESSION_STORAGE_KEY)
      }
    } catch (error) {
      console.error('[Chat] 删除会话失败:', error)
      throw error
    }
  }

  const deleteAllSessions = async () => {
    try {
      await chatApi.deleteAllSessions()
      sessions.value = []
      messages.value = []
      sessionId.value = ''
      localStorage.removeItem(SESSION_STORAGE_KEY)
    } catch (error) {
      console.error('[Chat] 清空会话失败:', error)
      throw error
    }
  }

  const clearMessages = () => {
    messages.value = []
    searchResults.value = []
    sessionId.value = ''
    localStorage.removeItem(SESSION_STORAGE_KEY)
  }

  return {
    messages,
    isLoading,
    isStreaming,
    searchResults,
    sessionId,
    sessions,
    scopeKbId,
    kbOptions,
    sendMessage,
    stopStreaming,
    searchDocuments,
    restoreSession,
    switchSession,
    setScopeKbId,
    loadKbOptions,
    fetchSessions,
    deleteSession,
    deleteAllSessions,
    clearMessages
  }
}