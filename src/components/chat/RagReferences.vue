<template>
  <div class="rag-references">
    <div class="rag-header">
      <div class="rag-title">
        <h4>参考来源</h4>
        <p>仅展示回答真正引用的知识片段</p>
      </div>
      <span class="rag-count">{{ sources.length }} 条</span>
    </div>

    <div v-if="sources.length && streaming" class="rag-hint pending">
      来源匹配中，回答结束后自动更新
    </div>
    <div v-else-if="sources.length && uncited" class="rag-hint">
      回答未标注具体出处，以下为全部候选片段
    </div>

    <div ref="listRef" class="rag-list">
      <div v-if="sources.length === 0" class="rag-empty">
        <el-icon :size="40"><DocumentCopy /></el-icon>
        <p>{{ streaming ? '正在匹配参考来源…' : '暂无引用来源' }}</p>
        <span>{{ streaming ? '回答生成后会自动更新' : '提问后将在此处展示回答引用的知识片段' }}</span>
      </div>

      <div
        v-for="item in sources"
        :key="item.index"
        :data-cite-index="item.index"
        :class="['rag-card', { 'is-highlight': highlightedIndexes.has(item.index) }]"
      >
        <div class="rag-card-header">
          <span class="cite-no">[{{ item.index }}]</span>
          <span class="rag-card-title" :title="item.source">{{ item.source || '未知来源' }}</span>
          <el-tag v-if="item.category" size="small" type="info" effect="plain" class="category-tag">
            {{ item.category }}
          </el-tag>
        </div>

        <div
          v-if="item.content"
          :ref="(el) => setContentRef(item.index, el)"
          class="rag-card-content"
          :class="{ 'is-expanded': expandedIndexes.has(item.index) }"
          v-html="renderContent(item)"
        ></div>

        <div class="rag-card-footer">
          <el-button
            v-if="overflowIndexes.has(item.index)"
            text
            size="small"
            type="primary"
            class="footer-btn"
            @click="toggleExpand(item.index)"
          >
            {{ expandedIndexes.has(item.index) ? '收起' : '展开全文' }}
          </el-button>
          <el-button
            v-if="item.docId != null"
            text
            size="small"
            type="primary"
            class="footer-btn"
            @click="openOriginal(item)"
          >
            <el-icon :size="14"><FullScreen /></el-icon>
            <span>查看原文</span>
          </el-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { DocumentCopy, FullScreen } from '@element-plus/icons-vue'
import type { SourceSegment } from '@/types/chat'
import { knowledgeManagementApi } from '@/api/knowledge-management'
import { renderMarkdown } from '@/utils/markdown'

const props = defineProps<{
  sources: SourceSegment[]
  /** 回答仍在生成中 */
  streaming?: boolean
  /** sources 非空但正文没有任何 [n] 标注 */
  uncited?: boolean
}>()

const listRef = ref<HTMLElement>()
const expandedIndexes = ref<Set<number>>(new Set())
const highlightedIndexes = ref<Set<number>>(new Set())
/** 正文被 CSS 高度裁剪、实际发生溢出的片段 */
const overflowIndexes = ref<Set<number>>(new Set())
const contentEls = new Map<number, HTMLElement>()
let highlightTimer: ReturnType<typeof setTimeout> | null = null

const setContentRef = (index: number, el: unknown) => {
  if (el instanceof HTMLElement) contentEls.set(index, el)
  else contentEls.delete(index)
}

/**
 * 折叠由 CSS max-height 实现，是否显示「展开全文」必须按真实渲染高度判断：
 * 按字符数判断会漏掉带标题、列表等行高较大的片段。
 */
const measureOverflow = () => {
  const next = new Set<number>()
  contentEls.forEach((el, index) => {
    // 已展开的片段仍保留按钮，避免展开后测量为无溢出导致按钮消失
    if (expandedIndexes.value.has(index) || el.scrollHeight > el.clientHeight + 1) {
      next.add(index)
    }
  })
  overflowIndexes.value = next
}

watch(
  () => props.sources,
  async () => {
    expandedIndexes.value = new Set()
    await nextTick()
    measureOverflow()
  }
)

onMounted(async () => {
  await nextTick()
  measureOverflow()
  window.addEventListener('resize', measureOverflow)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', measureOverflow)
})

/** 片段正文按 Markdown 渲染：文档切片本身含标题、代码围栏等语法 */
const renderContent = (item: SourceSegment) => renderMarkdown(item.content ?? '')

const toggleExpand = (index: number) => {
  const next = new Set(expandedIndexes.value)
  if (next.has(index)) next.delete(index)
  else next.add(index)
  expandedIndexes.value = next
}

/** 供父组件调用：滚动到指定引用卡片并短暂高亮 */
const focusCitation = (indexes: number[]) => {
  if (!indexes.length) return
  highlightedIndexes.value = new Set(indexes)

  const first = listRef.value?.querySelector<HTMLElement>(`[data-cite-index="${indexes[0]}"]`)
  first?.scrollIntoView({ behavior: 'smooth', block: 'center' })

  if (highlightTimer) clearTimeout(highlightTimer)
  highlightTimer = setTimeout(() => {
    highlightedIndexes.value = new Set()
    highlightTimer = null
  }, 1200)
}

/**
 * 原文预览必须带鉴权：走 JSON 接口取文本再转 Blob 打开，
 * 不再直接 window.open 匿名可访问的 /api/documents/{id}/content。
 */
const openOriginal = async (item: SourceSegment) => {
  if (!item.docId) return
  try {
    const res = await knowledgeManagementApi.getContent(item.docId)
    const blob = new Blob([res.content ?? ''], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    window.open(url, '_blank')
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch {
    // 错误提示由 apiClient 响应拦截器统一弹出
  }
}

defineExpose({ focusCitation })
</script>

<style scoped lang="scss">
.rag-references {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #ffffff;
}

.rag-header {
  padding: 16px 20px;
  border-bottom: 1px solid #e2e8f0;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-shrink: 0;
}

.rag-title {
  h4 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    color: #1e293b;
  }

  p {
    margin: 4px 0 0;
    font-size: 12px;
    color: #94a3b8;
  }
}

.rag-count {
  font-size: 12px;
  color: #64748b;
  background: #f1f5f9;
  padding: 2px 10px;
  border-radius: 10px;
  white-space: nowrap;
}

.rag-hint {
  margin: 10px 16px 0;
  padding: 6px 10px;
  border-radius: 6px;
  font-size: 12px;
  line-height: 1.5;
  color: #b45309;
  background: #fffbeb;

  &.pending {
    color: #2563eb;
    background: #eff6ff;
  }
}

.rag-list {
  flex: 1;
  overflow-y: auto;
  padding: 12px 16px;
}

.rag-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 200px;
  color: #94a3b8;

  p {
    margin: 12px 0 0;
    font-size: 14px;
  }

  span {
    margin-top: 4px;
    font-size: 12px;
  }
}

.rag-card {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 12px 14px;
  margin-bottom: 10px;
  transition: border-color 0.2s, box-shadow 0.2s, background 0.2s;

  &:last-child {
    margin-bottom: 0;
  }

  &.is-highlight {
    background: #eff6ff;
    border-color: #3b82f6;
    box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.18);
  }
}

.rag-card-header {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
}

.cite-no {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 600;
  color: #2563eb;
  background: #eff6ff;
  border-radius: 4px;
  padding: 0 6px;
  line-height: 20px;
}

.rag-card-title {
  font-size: 13px;
  font-weight: 600;
  color: #334155;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}

.category-tag {
  flex-shrink: 0;
  font-size: 11px;
}

.rag-card-content {
  font-size: 12px;
  color: #64748b;
  line-height: 1.6;
  word-wrap: break-word;
  /* 折叠改为高度裁剪：按字符截断会把 Markdown 语法切断，反而更难读 */
  max-height: 7.5em;
  overflow: hidden;

  &.is-expanded {
    max-height: none;
    overflow: visible;
  }

  :deep(p) {
    margin: 0 0 6px;

    &:last-child {
      margin-bottom: 0;
    }
  }

  :deep(h1),
  :deep(h2),
  :deep(h3),
  :deep(h4),
  :deep(h5),
  :deep(h6) {
    margin: 6px 0 4px;
    font-size: 12.5px;
    font-weight: 600;
    color: #334155;
  }

  /* 全局 ul/ol 被重置为 list-style: none，此处恢复列表符号 */
  :deep(ul) {
    list-style: disc;
    margin: 4px 0;
    padding-left: 18px;
  }

  :deep(ol) {
    list-style: decimal;
    margin: 4px 0;
    padding-left: 18px;
  }

  :deep(li) {
    margin: 2px 0;
  }

  :deep(code) {
    font-family: 'Fira Code', 'Consolas', monospace;
    font-size: 11.5px;
    background: #eef2f7;
    padding: 1px 4px;
    border-radius: 3px;
  }

  :deep(pre) {
    margin: 6px 0;
    padding: 8px 10px;
    background: #1e293b;
    border-radius: 6px;
    overflow-x: auto;

    code {
      background: transparent;
      color: #e2e8f0;
      padding: 0;
      white-space: pre;
    }
  }

  :deep(blockquote) {
    margin: 6px 0;
    padding: 4px 10px;
    border-left: 3px solid #cbd5e1;
    background: #f1f5f9;
    color: #64748b;
  }

  :deep(table) {
    width: 100%;
    border-collapse: collapse;
    margin: 6px 0;
    font-size: 11.5px;
  }

  :deep(th),
  :deep(td) {
    border: 1px solid #e2e8f0;
    padding: 4px 6px;
    text-align: left;
  }

  :deep(th) {
    background: #f1f5f9;
    font-weight: 600;
  }

  :deep(hr) {
    border: none;
    border-top: 1px solid #e2e8f0;
    margin: 8px 0;
  }
}

.rag-card-footer {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
  margin-top: 8px;
  padding-top: 6px;
  border-top: 1px solid #e2e8f0;
}

.footer-btn {
  font-size: 12px;
  padding: 2px 6px;
  color: #3b82f6;
}
</style>
