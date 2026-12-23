<template>
  <div class="chat-container">
    <div class="chat-topbar">
      <div class="topbar-right">
        <el-button text @click="handleNewSession">
          <el-icon :size="16"><Plus /></el-icon>
          <span>新会话</span>
        </el-button>
        <el-button text @click="handleOpenSessions">
          <el-icon :size="16"><Clock /></el-icon>
          <span>历史会话</span>
        </el-button>
      </div>
    </div>

    <div class="chat-main-area">
      <div class="chat-title-bar">
        <div class="chat-title-left">
          <h3>AI 智能问答</h3>
          <p>基于已向量化的知识片段回答问题</p>
          <!-- 问答范围：单库检索，默认沿用上次选择 -->
          <div v-if="kbOptions.length > 0" class="scope-row">
            <el-icon :size="14"><Collection /></el-icon>
            <span class="scope-label">检索范围</span>
            <el-select
              :model-value="scopeKbId ?? undefined"
              size="small"
              class="scope-select"
              placeholder="请选择知识库"
              @change="handleScopeChange"
            >
              <el-option
                v-for="kb in kbOptions"
                :key="kb.id"
                :value="kb.id"
                :label="kb.name"
              />
            </el-select>
          </div>
          <div v-else class="scope-row">
            <el-icon :size="14"><Collection /></el-icon>
            <span class="scope-label">暂无可检索的知识库，请先在知识管理中完成解析与向量化</span>
          </div>
        </div>
        <span class="chat-session-no">会话 #{{ sessionNo }}</span>
      </div>

      <div class="chat-messages" ref="messagesRef">
        <div v-if="messages.length === 0" class="welcome-state">
          <div class="welcome-avatar">
            <el-icon :size="48"><ChatDotRound /></el-icon>
          </div>
          <p class="welcome-title">您好，我是 AI 智能助手</p>
          <p class="welcome-desc">基于已向量化的知识片段，为您提供准确的知识问答服务</p>
        </div>

        <div v-else class="messages-wrapper">
          <div
            v-for="msg in messages"
            :key="msg.id"
            :class="['message-bubble', msg.role]"
          >
            <div class="bubble-avatar" v-if="msg.role === 'assistant'">
              <el-avatar :size="32">
                <el-icon :size="18"><ChatDotRound /></el-icon>
              </el-avatar>
            </div>
            <div class="bubble-content">
              <div class="bubble-header">
                <span class="bubble-name">{{ msg.role === 'user' ? '我' : 'AI 助手' }}</span>
                <span class="bubble-time">{{ formatTime(msg.timestamp) }}</span>
              </div>
              <div
                class="bubble-text"
                v-html="renderMarkdown(msg.content)"
                v-citation="{
                  indexes: citeIndexesOf(msg),
                  onCite: (nums: number[]) => emit('cite-click', { indexes: nums, sources: msg.sourceSegments ?? [] })
                }"
              ></div>
              <span v-if="msg.streaming && msg.content" class="typing-cursor">|</span>
              <div v-if="msg.streaming && !msg.content" class="typing-wait">
                <div class="typing-dots">
                  <span></span><span></span><span></span>
                </div>
              </div>

              <!-- 旧会话降级：只有文件名、没有结构化片段时不渲染角标，仅列文件名 -->
              <div
                v-if="msg.role === 'assistant' && (msg.sources?.length ?? 0) > 0 && (msg.sourceSegments?.length ?? 0) === 0"
                class="degraded-sources"
              >
                <span class="degraded-label">参考来源</span>
                <el-tag
                  v-for="(name, i) in msg.sources"
                  :key="`${name}-${i}`"
                  size="small"
                  type="info"
                  effect="plain"
                >
                  {{ name }}
                </el-tag>
              </div>
            </div>
            <div class="bubble-avatar" v-if="msg.role === 'user'">
              <el-avatar :size="32" :icon="User" />
            </div>
          </div>
        </div>
      </div>

      <div class="chat-input-area">
        <div class="input-wrapper">
          <el-input
            v-model="inputText"
            type="textarea"
            :rows="3"
            :placeholder="scopeKbId ? '请输入客户咨询内容...' : '请先选择检索的知识库'"
            resize="none"
            :disabled="!scopeKbId || (isLoading && !isStreaming)"
            @keydown.enter.exact.prevent="handleSend"
          />
          <div class="input-footer">
            <span class="input-tip">Enter 发送，Shift+Enter 换行</span>
            <el-button
              v-if="isStreaming"
              type="danger"
              @click="handleStop"
            >
              停止生成
            </el-button>
            <el-button
              v-else
              type="primary"
              :disabled="!scopeKbId || !inputText.trim() || (isLoading && !isStreaming)"
              @click="handleSend"
            >
              <el-icon :size="16"><Position /></el-icon>
              <span>发送</span>
            </el-button>
          </div>
        </div>
      </div>
    </div>

    <el-dialog
      v-model="showSessionDialog"
      title="历史会话"
      width="480px"
    >
      <div v-if="sessionLoading" class="session-loading">
        <el-icon class="is-loading" :size="24"><Loading /></el-icon>
        <span>加载中...</span>
      </div>
      <div v-else-if="sessions.length === 0" class="session-empty">
        暂无历史会话
      </div>
      <div v-else class="session-list">
        <div class="session-list-header">
          <span>共 {{ sessions.length }} 个会话</span>
          <el-button text type="danger" size="small" @click="handleDeleteAllSessions">
            清空全部
          </el-button>
        </div>
        <div
          v-for="session in sessions"
          :key="session.sessionId"
          :class="['session-item', { active: session.sessionId === sessionId }]"
          @click="handleSwitchSession(session.sessionId)"
        >
          <div class="session-info">
            <span class="session-preview">{{ session.preview }}</span>
            <span class="session-time">{{ formatSessionTime(session.lastActiveTime) }}</span>
          </div>
          <el-button
            text
            type="danger"
            size="small"
            @click.stop="handleDeleteSession(session.sessionId)"
          >
            <el-icon><Delete /></el-icon>
          </el-button>
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted } from 'vue'
import { ElMessageBox, ElMessage } from 'element-plus'
import {
  Plus,
  Clock,
  Loading,
  Delete,
  ChatDotRound,
  Collection,
  User,
  Position
} from '@element-plus/icons-vue'
import { useChat } from '@/composables/useChat'
import { renderMarkdown } from '@/utils/markdown'
import { vCitation } from '@/directives/citation'
import { formatTime } from '@/utils/format'
import dayjs from 'dayjs'
import type { ChatMessage, SourceSegment } from '@/types/chat'

const emit = defineEmits<{
  (e: 'sources-change', payload: { sources: SourceSegment[]; streaming: boolean; uncited: boolean }): void
  (e: 'cite-click', payload: { indexes: number[]; sources: SourceSegment[] }): void
}>()

const {
  messages,
  isLoading,
  isStreaming,
  sessionId,
  sessions,
  scopeKbId,
  kbOptions,
  sendMessage,
  stopStreaming,
  clearMessages,
  restoreSession,
  switchSession,
  setScopeKbId,
  loadKbOptions,
  fetchSessions,
  deleteSession,
  deleteAllSessions
} = useChat()

const inputText = ref('')
const messagesRef = ref<HTMLElement>()
const showSessionDialog = ref(false)
const sessionLoading = ref(false)

const sessionNo = computed(() => {
  return sessionId.value ? (sessionId.value.substring(0, 4)) : '--'
})

const formatSessionTime = (time: string) => {
  return dayjs(time).format('YYYY-MM-DD HH:mm')
}

const citationRe = /\[\d+(?:\s*[,，]\s*\d+)*\]/

/** 当前消息引用列表里存在的编号，供角标判断是否可点；为空时不渲染角标 */
const citeIndexesOf = (msg: ChatMessage) =>
  (msg.sourceSegments ?? []).map((s) => s.index)

/** 右侧面板展示最近一条有结构化引用的回答 */
watch(
  () => messages.value,
  (list) => {
    const latest = [...list]
      .reverse()
      .find((m) => m.role === 'assistant' && (m.sourceSegments?.length ?? 0) > 0)
    emit('sources-change', {
      sources: latest?.sourceSegments ?? [],
      streaming: !!latest?.streaming,
      uncited: !!latest && !citationRe.test(latest.content)
    })
  },
  { deep: true, immediate: true }
)

const handleSend = async () => {
  if (!scopeKbId.value) {
    ElMessage.warning('请先选择检索的知识库')
    return
  }
  if (!inputText.value.trim()) return

  const question = inputText.value
  inputText.value = ''

  await sendMessage(question)

  await nextTick()
  scrollToBottom()
}

const handleStop = () => {
  stopStreaming()
}

/** 切换检索范围（单库）：仅影响后续提问；会话已有消息时提示是否新建会话 */
const handleScopeChange = async (value: number) => {
  if (value == null || value <= 0) return
  if (value === scopeKbId.value) return

  // 先应用范围，确认框只决定是否同时新建会话，避免下拉显示回跳
  setScopeKbId(value)

  if (messages.value.length > 0 && !isStreaming.value) {
    try {
      await ElMessageBox.confirm(
        '检索范围已切换，仅对后续提问生效。建议新建会话，避免上下文混用。',
        '切换检索范围',
        {
          confirmButtonText: '新建会话',
          cancelButtonText: '继续当前会话',
          type: 'info'
        }
      )
      clearMessages()
    } catch {
      // 取消：保留当前会话
    }
  }
}

const handleNewSession = async () => {
  try {
    await ElMessageBox.confirm('确定要新建会话吗？当前会话记录将保留在历史中。', '新建会话', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'info'
    })
    clearMessages()
  } catch {
    // cancelled
  }
}

const handleOpenSessions = async () => {
  showSessionDialog.value = true
  sessionLoading.value = true
  try {
    await fetchSessions()
  } finally {
    sessionLoading.value = false
  }
}

const handleSwitchSession = async (targetSessionId: string) => {
  await switchSession(targetSessionId)
  showSessionDialog.value = false
  await nextTick()
  scrollToBottom()
}

const handleDeleteSession = async (targetSessionId: string) => {
  try {
    await ElMessageBox.confirm('确定要删除该会话吗？删除后不可恢复。', '删除会话', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    await deleteSession(targetSessionId)
    ElMessage.success('删除成功')
  } catch {
    // cancelled
  }
}

const handleDeleteAllSessions = async () => {
  try {
    await ElMessageBox.confirm('确定要清空所有历史会话吗？此操作不可恢复！', '清空全部会话', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    await deleteAllSessions()
    ElMessage.success('已清空全部会话')
  } catch {
    // cancelled
  }
}

const scrollToBottom = () => {
  if (messagesRef.value) {
    messagesRef.value.scrollTop = messagesRef.value.scrollHeight
  }
}

watch(messages, () => {
  nextTick(() => scrollToBottom())
}, { deep: true })

onMounted(async () => {
  await loadKbOptions()
  restoreSession()
})
</script>

<style scoped lang="scss">
.chat-container {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #ffffff;
}

.chat-topbar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;
  padding: 10px 20px;
  border-bottom: 1px solid #e2e8f0;
  background: #ffffff;
  flex-shrink: 0;
  flex-wrap: wrap;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 4px;
}

.degraded-sources {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 0 16px 12px;
}

.degraded-label {
  font-size: 12px;
  color: #94a3b8;
}

.chat-main-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.chat-title-bar {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid #f1f5f9;
  flex-shrink: 0;
}

.chat-title-left {
  h3 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    color: #1e293b;
  }

  p {
    margin: 4px 0 0;
    font-size: 12px;
    color: #94a3b8;
  }
}

.scope-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  color: #64748b;
}

.scope-label {
  font-size: 12px;
  color: #94a3b8;
}

.scope-select {
  width: 200px;

  :deep(.el-select__wrapper) {
    font-size: 12px;
  }
}

.chat-session-no {
  font-size: 12px;
  color: #64748b;
  background: #f1f5f9;
  padding: 2px 10px;
  border-radius: 10px;
  white-space: nowrap;
  margin-top: 2px;
}

.chat-messages {
  flex: 1;
  overflow-y: auto;
  padding: 20px;
}

.welcome-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
}

.welcome-avatar {
  width: 88px;
  height: 88px;
  border-radius: 50%;
  background: #eff6ff;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #3b82f6;
  margin-bottom: 20px;
}

.welcome-title {
  font-size: 20px;
  font-weight: 600;
  color: #1e293b;
  margin: 0 0 8px;
}

.welcome-desc {
  font-size: 14px;
  color: #94a3b8;
  margin: 0;
}

.messages-wrapper {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.message-bubble {
  display: flex;
  gap: 10px;
  align-items: flex-start;

  &.user {
    justify-content: flex-end;

    .bubble-content {
      align-items: flex-end;
    }

    .bubble-text {
      background: #3b82f6;
      color: #ffffff;
      border-radius: 12px 12px 4px 12px;

      :deep(p) {
        margin: 0;
      }
    }
  }

  &.assistant {
    .bubble-text {
      background: #f1f5f9;
      color: #334155;
      border-radius: 12px 12px 12px 4px;
    }
  }
}

.bubble-avatar {
  flex-shrink: 0;
}

.bubble-content {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-width: 72%;
}

.bubble-header {
  display: flex;
  gap: 8px;
  font-size: 12px;
  color: #94a3b8;
}

.bubble-name {
  font-weight: 500;
}

.bubble-time {
  color: #cbd5e1;
}

.bubble-text {
  padding: 12px 16px;
  font-size: 14px;
  line-height: 1.7;
  word-wrap: break-word;

  :deep(.cite-badge) {
    display: inline-block;
    margin: 0 1px;
    padding: 0 4px;
    font-size: 11px;
    line-height: 16px;
    color: #2563eb;
    background: #dbeafe;
    border-radius: 4px;
    cursor: pointer;
    vertical-align: super;
    transition: background 0.15s;

    &:hover {
      background: #bfdbfe;
    }

    &.is-disabled {
      color: #94a3b8;
      background: #f1f5f9;
      cursor: default;
    }
  }

  :deep(code) {
    font-family: 'Fira Code', monospace;
    font-size: 13px;
  }

  :deep(pre) {
    margin: 8px 0;
    padding: 10px 12px;
    border-radius: 6px;
    overflow-x: auto;
    font-size: 13px;
  }
}

.typing-cursor {
  display: inline;
  font-weight: 700;
  font-size: 16px;
  color: #3b82f6;
  animation: blink 1s step-end infinite;
  margin-left: 2px;
}

@keyframes blink {
  50% {
    opacity: 0;
  }
}

.typing-wait {
  padding: 4px 0;
}

.typing-dots {
  display: flex;
  gap: 4px;

  span {
    width: 8px;
    height: 8px;
    background: #cbd5e1;
    border-radius: 50%;
    animation: typingDot 1.4s infinite ease-in-out;

    &:nth-child(1) {
      animation-delay: 0s;
    }

    &:nth-child(2) {
      animation-delay: 0.2s;
    }

    &:nth-child(3) {
      animation-delay: 0.4s;
    }
  }
}

@keyframes typingDot {
  0%, 60%, 100% {
    transform: translateY(0);
  }
  30% {
    transform: translateY(-8px);
  }
}

.chat-input-area {
  padding: 16px 20px;
  border-top: 1px solid #e2e8f0;
  background: #ffffff;
  flex-shrink: 0;
}

.input-wrapper {
  :deep(.el-textarea__inner) {
    padding: 12px;
    font-size: 14px;
    line-height: 1.5;
    border-radius: 8px;
  }
}

.input-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 10px;
}

.input-tip {
  font-size: 12px;
  color: #94a3b8;
}

.session-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 40px 0;
  color: var(--el-text-color-secondary);
}

.session-empty {
  text-align: center;
  padding: 40px 0;
  color: var(--el-text-color-secondary);
  font-size: 14px;
}

.session-list-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.session-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 400px;
  overflow-y: auto;
}

.session-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.2s;

  &:hover {
    background: var(--el-fill-color-light);
  }

  &.active {
    background: var(--el-color-primary-light-9);
    border: 1px solid var(--el-color-primary-light-7);
  }

  .session-info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;

    .session-preview {
      font-size: 14px;
      color: var(--el-text-color-primary);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .session-time {
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }
  }
}
</style>