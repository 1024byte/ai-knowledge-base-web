<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Search } from '@element-plus/icons-vue'
import { renderMarkdown } from '@/utils/markdown'
import type { SavedChunkItem } from '@/types/knowledge-chunk'

interface ChunkGroup {
  documentId: number
  fileName: string
  chunks: SavedChunkItem[]
}

const props = defineProps<{
  modelValue: boolean
  /** 已选的相关文档（含未加载文档），用于左侧列表 */
  documents: Array<{ documentId: number; fileName: string }>
  /** 已加载的切片分组，未加载文档不在其中 */
  groups: ChunkGroup[]
  /** 正在加载切片的文档 ID */
  loadingDocIds: number[]
  selected: number[]
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'confirm', ids: number[]): void
  (e: 'load-document', documentId: number): void
  (e: 'load-all'): void
}>()

const keyword = ref('')
const onlySelected = ref(false)
const activeDoc = ref<number | 'all'>('all')
const page = ref(1)
const pageSize = ref(20)
const expanded = ref(new Set<number>())
/** 草稿选择：确定后才回写父组件，取消不污染原选择 */
const draft = ref<number[]>([])

watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) return
    draft.value = [...props.selected]
    keyword.value = ''
    onlySelected.value = false
    page.value = 1
    expanded.value = new Set()
    // 默认只看第一篇文档，避免一次加载全部文档的切片
    const first = docRows.value[0]
    if (first && !allLoaded.value) {
      activeDoc.value = first.documentId
      if (!first.loaded && !first.loading) emit('load-document', first.documentId)
    } else {
      activeDoc.value = 'all'
    }
  }
)

const draftSet = computed(() => new Set(draft.value))

const chunkDocMap = computed(() => {
  const map = new Map<number, number>()
  props.groups.forEach((group) => {
    group.chunks.forEach((chunk) => map.set(chunk.id, group.documentId))
  })
  return map
})

const totalChunks = computed(() =>
  props.groups.reduce((sum, group) => sum + group.chunks.length, 0)
)

const selectedDocCount = computed(() => {
  const docIds = new Set<number>()
  draft.value.forEach((id) => {
    const docId = chunkDocMap.value.get(id)
    if (docId !== undefined) docIds.add(docId)
  })
  return docIds.size
})

const docRows = computed(() =>
  props.documents.map((doc) => {
    const group = props.groups.find((item) => item.documentId === doc.documentId)
    return {
      documentId: doc.documentId,
      fileName: group?.fileName ?? doc.fileName,
      loaded: Boolean(group),
      loading: props.loadingDocIds.includes(doc.documentId),
      total: group?.chunks.length ?? 0,
      selected: group
        ? group.chunks.filter((chunk) => draftSet.value.has(chunk.id)).length
        : 0
    }
  })
)

const loadedDocCount = computed(() => docRows.value.filter((doc) => doc.loaded).length)
const allLoaded = computed(() => docRows.value.every((doc) => doc.loaded))

const activeLoading = computed(() => {
  if (activeDoc.value === 'all') return props.loadingDocIds.length > 0
  return props.loadingDocIds.includes(activeDoc.value)
})

function matchKeyword(chunk: SavedChunkItem, keywordValue: string) {
  return (
    (chunk.text ?? '').toLowerCase().includes(keywordValue) ||
    (chunk.contextPrefix ?? '').toLowerCase().includes(keywordValue) ||
    `#${chunk.index + 1}`.includes(keywordValue)
  )
}

const filteredChunks = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  const result: Array<{ chunk: SavedChunkItem; fileName: string }> = []
  props.groups
    .filter((group) => activeDoc.value === 'all' || group.documentId === activeDoc.value)
    .forEach((group) => {
      group.chunks.forEach((chunk) => {
        if (kw && !matchKeyword(chunk, kw)) return
        if (onlySelected.value && !draftSet.value.has(chunk.id)) return
        result.push({ chunk, fileName: group.fileName })
      })
    })
  return result
})

const pageCount = computed(() => Math.max(1, Math.ceil(filteredChunks.value.length / pageSize.value)))

const pagedChunks = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredChunks.value.slice(start, start + pageSize.value)
})

const pageSelectedCount = computed(
  () => pagedChunks.value.filter((row) => draftSet.value.has(row.chunk.id)).length
)

const pageAllSelected = computed(
  () => pagedChunks.value.length > 0 && pageSelectedCount.value === pagedChunks.value.length
)

const pageIndeterminate = computed(
  () => pageSelectedCount.value > 0 && pageSelectedCount.value < pagedChunks.value.length
)

watch([keyword, onlySelected, activeDoc, pageSize], () => {
  page.value = 1
})

watch(pageCount, (count) => {
  if (page.value > count) page.value = count
})

function toggleChunk(chunkId: number) {
  const next = new Set(draft.value)
  if (next.has(chunkId)) next.delete(chunkId)
  else next.add(chunkId)
  draft.value = [...next]
}

function toggleExpand(chunkId: number) {
  const next = new Set(expanded.value)
  if (next.has(chunkId)) next.delete(chunkId)
  else next.add(chunkId)
  expanded.value = next
}

function togglePage() {
  const next = new Set(draft.value)
  const shouldSelect = !pageAllSelected.value
  pagedChunks.value.forEach((row) => {
    if (shouldSelect) next.add(row.chunk.id)
    else next.delete(row.chunk.id)
  })
  draft.value = [...next]
}

function selectDoc(documentId: number | 'all') {
  activeDoc.value = documentId
  if (documentId === 'all') {
    if (!allLoaded.value) emit('load-all')
    return
  }
  const row = docRows.value.find((item) => item.documentId === documentId)
  if (row && !row.loaded && !row.loading) emit('load-document', documentId)
}

function close() {
  emit('update:modelValue', false)
}

function confirm() {
  emit('confirm', [...draft.value])
  emit('update:modelValue', false)
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    title="选择证据切片"
    width="980px"
    top="6vh"
    append-to-body
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="picker-body">
      <aside class="picker-side">
        <div class="picker-side-title">相关文档</div>
        <div
          class="picker-doc"
          :class="{ active: activeDoc === 'all' }"
          @click="selectDoc('all')"
        >
          <span class="picker-doc-name">全部文档</span>
          <span class="picker-doc-count">
            {{ allLoaded ? `${draft.length}/${totalChunks}` : `已选 ${draft.length} 条 · 加载全部` }}
          </span>
        </div>
        <div
          v-for="doc in docRows"
          :key="doc.documentId"
          class="picker-doc"
          :class="{ active: activeDoc === doc.documentId }"
          :title="doc.fileName"
          @click="selectDoc(doc.documentId)"
        >
          <span class="picker-doc-name">{{ doc.fileName }}</span>
          <span class="picker-doc-count">
            {{ doc.loading ? '加载中…' : doc.loaded ? `${doc.selected}/${doc.total}` : '未加载' }}
          </span>
        </div>
      </aside>

      <section class="picker-main">
        <div class="picker-toolbar">
          <el-input
            v-model="keyword"
            size="small"
            clearable
            placeholder="搜索切片正文 / 上下文 / #序号"
            class="picker-search"
          >
            <template #prefix>
              <el-icon><Search /></el-icon>
            </template>
          </el-input>
          <el-checkbox v-model="onlySelected" size="small">仅看已选</el-checkbox>
          <el-select v-model="pageSize" size="small" class="picker-size">
            <el-option
              v-for="size in [10, 20, 50]"
              :key="size"
              :label="`${size} 条/页`"
              :value="size"
            />
          </el-select>
        </div>

        <div v-if="!allLoaded && activeDoc === 'all'" class="picker-tip">
          当前仅展示已加载的 {{ loadedDocCount }} 篇文档切片，点击左侧「全部文档」可加载剩余文档。
        </div>

        <div v-loading="activeLoading" class="picker-list">
          <div
            v-for="row in pagedChunks"
            :key="row.chunk.id"
            class="picker-chunk"
            :class="{ selected: draftSet.has(row.chunk.id) }"
          >
            <el-checkbox
              :model-value="draftSet.has(row.chunk.id)"
              class="picker-check"
              @change="toggleChunk(row.chunk.id)"
            />
            <div class="picker-chunk-main">
              <div class="picker-chunk-head" @click="toggleChunk(row.chunk.id)">
                <span class="picker-chunk-index">#{{ row.chunk.index + 1 }}</span>
                <span class="picker-chunk-file">{{ row.fileName }}</span>
                <span class="picker-chunk-meta">{{ row.chunk.text.length }} 字</span>
                <el-button
                  link
                  size="small"
                  class="picker-expand"
                  @click.stop="toggleExpand(row.chunk.id)"
                >
                  {{ expanded.has(row.chunk.id) ? '收起' : '展开全文' }}
                </el-button>
              </div>
              <div
                class="picker-chunk-text"
                :class="{ expanded: expanded.has(row.chunk.id) }"
                v-html="renderMarkdown(row.chunk.text)"
              ></div>
            </div>
          </div>
          <el-empty
            v-if="!pagedChunks.length"
            :image-size="60"
            :description="activeLoading ? '正在加载切片…' : '没有匹配的切片'"
          />
        </div>

        <div class="picker-pagebar">
          <el-checkbox
            :model-value="pageAllSelected"
            :indeterminate="pageIndeterminate"
            :disabled="!pagedChunks.length"
            @change="togglePage"
          >
            本页全选
          </el-checkbox>
          <span class="picker-page-info">
            本页已选 {{ pageSelectedCount }}/{{ pagedChunks.length }}
          </span>
          <el-pagination
            v-model:current-page="page"
            :page-size="pageSize"
            :total="filteredChunks.length"
            layout="prev, pager, next"
            background
            small
          />
        </div>
      </section>
    </div>

    <template #footer>
      <span class="picker-summary">
        已选 {{ draft.length }} 条（{{ selectedDocCount }} 篇文档）
      </span>
      <el-button @click="close">取消</el-button>
      <el-button type="primary" @click="confirm">确定</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.picker-body {
  display: flex;
  gap: 12px;
  height: 62vh;
  min-height: 360px;
}

.picker-side {
  width: 220px;
  flex-shrink: 0;
  overflow-y: auto;
  padding: 8px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: #f8fafc;
}

.picker-side-title {
  margin-bottom: 6px;
  padding: 0 6px;
  font-size: 12px;
  font-weight: 600;
  color: #64748b;
}

.picker-doc {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 13px;
  color: #334155;
}

.picker-doc:hover {
  background: #eef2f7;
}

.picker-doc.active {
  background: #e0edff;
  color: #1d4ed8;
  font-weight: 600;
}

.picker-doc-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.picker-doc-count {
  font-size: 12px;
  color: #94a3b8;
  flex-shrink: 0;
}

.picker-doc.active .picker-doc-count {
  color: #2563eb;
}

.picker-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.picker-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
}

.picker-search {
  flex: 1;
}

.picker-size {
  width: 104px;
}

.picker-tip {
  padding: 4px 8px;
  border-radius: 4px;
  background: #fffbeb;
  color: #92400e;
  font-size: 12px;
}

.picker-list {
  flex: 1;
  overflow-y: auto;
  padding: 4px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
}

.picker-chunk {
  display: flex;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px solid transparent;
}

.picker-chunk + .picker-chunk {
  border-top: 1px solid #f1f5f9;
}

.picker-chunk:hover {
  background: #f8fafc;
}

.picker-chunk.selected {
  border-color: #bfdbfe;
  background: #f0f7ff;
}

.picker-check {
  margin-top: 2px;
  height: auto;
  flex-shrink: 0;
}

.picker-chunk-main {
  flex: 1;
  min-width: 0;
}

.picker-chunk-head {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

.picker-chunk-index {
  font-weight: 600;
  color: #2563eb;
  font-size: 13px;
}

.picker-chunk-file {
  font-size: 12px;
  color: #64748b;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.picker-chunk-meta {
  font-size: 12px;
  color: #94a3b8;
}

.picker-expand {
  margin-left: auto;
  font-size: 12px;
}

.picker-chunk-text {
  max-height: 84px;
  overflow: hidden;
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.6;
  color: #334155;
  word-break: break-word;
}

.picker-chunk-text.expanded {
  max-height: none;
}

/* 切片正文按 Markdown 渲染，v-html 内容需穿透 scoped */
.picker-chunk-text :deep(p) {
  margin: 0 0 4px;
}

.picker-chunk-text :deep(ul),
.picker-chunk-text :deep(ol) {
  margin: 2px 0 4px;
  padding-left: 18px;
}

.picker-chunk-text :deep(li) {
  margin: 1px 0;
}

.picker-chunk-text :deep(h1),
.picker-chunk-text :deep(h2),
.picker-chunk-text :deep(h3),
.picker-chunk-text :deep(h4),
.picker-chunk-text :deep(h5),
.picker-chunk-text :deep(h6) {
  margin: 4px 0;
  font-size: 13px;
  color: #1e293b;
}

.picker-chunk-text :deep(blockquote) {
  margin: 4px 0;
  padding: 2px 8px;
  border-left: 3px solid #cbd5e1;
  background: #f1f5f9;
  color: #64748b;
}

.picker-chunk-text :deep(pre) {
  margin: 4px 0;
  padding: 6px 8px;
  background: #0f172a;
  color: #e2e8f0;
  border-radius: 4px;
  overflow-x: auto;
}

.picker-chunk-text :deep(pre code) {
  padding: 0;
  background: transparent;
  color: inherit;
  font-size: 11px;
}

.picker-chunk-text :deep(code) {
  padding: 1px 4px;
  background: #f1f5f9;
  border-radius: 3px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
}

.picker-chunk-text :deep(table) {
  border-collapse: collapse;
  margin: 4px 0;
}

.picker-chunk-text :deep(th),
.picker-chunk-text :deep(td) {
  border: 1px solid #e2e8f0;
  padding: 2px 6px;
}

.picker-chunk-text :deep(a) {
  color: #2563eb;
}

.picker-pagebar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 2px 0;
}

.picker-page-info {
  flex: 1;
  font-size: 12px;
  color: #64748b;
}

.picker-summary {
  margin-right: auto;
  font-size: 12px;
  color: #475569;
}
</style>
