<template>
  <el-dialog
    v-model="visible"
    :title="dialogTitle"
    width="920px"
    top="5vh"
    :close-on-click-modal="false"
    destroy-on-close
    @open="initForm"
  >
    <div class="split-hint">
      内容已预填原片段，把光标放到要断开的位置按 <kbd>Enter</kbd> 即可拆分（<kbd>Shift</kbd> +
      <kbd>Enter</kbd> 换行）；拆错了点「合并」还原。
    </div>

    <div class="split-toolbar">
      <el-button-group size="small">
        <el-button
          :type="viewMode === 'code' ? 'primary' : 'default'"
          @click="viewMode = 'code'"
        >
          代码
        </el-button>
        <el-button
          :type="viewMode === 'preview' ? 'primary' : 'default'"
          @click="viewMode = 'preview'"
        >
          预览
        </el-button>
      </el-button-group>
    </div>

    <div class="split-segments">
      <template v-for="(segment, i) in segments" :key="segment.key">
        <div class="split-segment">
          <div class="split-segment-head">
            <span class="split-segment-index">第 {{ i + 1 }} 段</span>
            <span class="split-segment-meta">{{ segment.text.length }} 字符</span>
          </div>
          <el-input
            v-if="viewMode === 'code'"
            :ref="(el: any) => setSegmentRef(el, i)"
            v-model="segment.text"
            type="textarea"
            :autosize="{ minRows: segmentMinRows, maxRows: 26 }"
            placeholder="片段内容"
            @keydown="(event: KeyboardEvent) => handleKeydown(event, i)"
          />
          <div v-else class="chunk-md split-preview">
            <div v-if="segment.text.trim()" v-html="renderMarkdown(segment.text)" />
            <span v-else class="split-preview-empty">空白片段</span>
          </div>
        </div>

        <div v-if="i < segments.length - 1" class="split-divider">
          <span class="split-divider-line" />
          <span class="split-divider-text">拆分线</span>
          <el-button link type="danger" size="small" @click="mergeSegments(i)">合并</el-button>
          <span class="split-divider-line" />
        </div>
      </template>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <span class="split-count">当前 {{ segments.length }} 段</span>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">拆分</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { chunkApi } from '@/api/knowledge-chunk'
import { renderMarkdown } from '@/utils/markdown'
import type { SavedChunkItem } from '@/types/knowledge-chunk'

const visible = defineModel<boolean>({ required: true })

const props = defineProps<{
  documentId: number
  chunk: SavedChunkItem | null
}>()

const emit = defineEmits<{
  saved: []
}>()

interface SplitSegment {
  key: number
  text: string
}

const saving = ref(false)
const segments = ref<SplitSegment[]>([])
const segmentRefs = ref<any[]>([])
let nextKey = 1
/** 内容展示方式：代码模式可编辑并按 Enter 拆分，预览模式渲染 Markdown 只读 */
const viewMode = ref<'code' | 'preview'>('code')

/** 标题带上原片段序号，避免与拆分后的段序号混淆 */
const dialogTitle = computed(() =>
  props.chunk ? `拆分片段 #${props.chunk.index}` : '拆分片段'
)

/** 文本区最小行数：单段时铺开近半屏，拆得越多每段越矮，整体仍保持可编辑高度 */
const segmentMinRows = computed(() => {
  const count = segments.value.length
  if (count <= 1) return 15
  if (count === 2) return 9
  return 6
})

/** 统一换行符：textarea 会把 CRLF 归一成 LF，模型里留着 \r 会让光标偏移对不上 */
const normalizeNewlines = (text: string) => text.replace(/\r\n?/g, '\n')

const initForm = () => {
  nextKey = 2
  // 直接以原片段内容作为唯一一段，用户只需按 Enter 断句，无需手工复制
  segments.value = [{ key: 1, text: normalizeNewlines(props.chunk?.text ?? '') }]
  segmentRefs.value = []
  // 每次打开默认回到可编辑的代码模式
  viewMode.value = 'code'
}

const setSegmentRef = (el: any, index: number) => {
  segmentRefs.value[index] = el
}

/** 拆分后把光标移到新段落开头，方便继续拆分或修改 */
const focusSegmentStart = async (index: number) => {
  await nextTick()
  const instance = segmentRefs.value[index]
  const textarea = instance?.textarea as HTMLTextAreaElement | undefined
  if (textarea) {
    textarea.focus()
    textarea.setSelectionRange(0, 0)
  } else {
    instance?.focus?.()
  }
}

const splitAtCaret = async (event: KeyboardEvent, index: number) => {
  const target = event.target as HTMLTextAreaElement
  const caret = target.selectionStart ?? 0
  // 以 textarea 里的真实文本为准：selectionStart 是 DOM 坐标，
  // 若直接用模型字符串切片，遇 CRLF 会被 textarea 归一而错位
  const text = target.value
  const before = text.slice(0, caret)
  const after = text.slice(caret)
  if (!before.trim() || !after.trim()) {
    ElMessage.warning('请把光标放在两段文字的中间位置再拆分')
    return
  }
  segments.value[index].text = before
  segments.value.splice(index + 1, 0, { key: nextKey++, text: after })
  await focusSegmentStart(index + 1)
}

const handleKeydown = (event: KeyboardEvent, index: number) => {
  if (event.key !== 'Enter' || event.shiftKey) return
  // 中文输入法下回车用于候选词上屏，不能当作拆分
  if (event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  void splitAtCaret(event, index)
}

const mergeSegments = (index: number) => {
  const current = segments.value[index]
  const next = segments.value[index + 1]
  if (!current || !next) return
  current.text += next.text
  segments.value.splice(index + 1, 1)
}

const handleSave = async () => {
  if (!props.chunk) return

  if (segments.value.length < 2) {
    ElMessage.warning('请至少拆成 2 段（把光标放到断开位置按 Enter）')
    return
  }
  if (segments.value.some((segment) => !segment.text.trim())) {
    ElMessage.warning('存在空白片段，请调整拆分位置或合并该段')
    return
  }

  saving.value = true
  try {
    await chunkApi.split({
      documentId: props.documentId,
      chunkId: props.chunk.id,
      texts: segments.value.map((segment) => segment.text.trim())
    })
    ElMessage.success('拆分成功，向量化状态稍后可点右上角「刷新」查看')
    visible.value = false
    emit('saved')
  } catch {
    // 错误提示已由请求拦截器统一处理
  } finally {
    saving.value = false
  }
}
</script>

<style scoped lang="scss">
.split-hint {
  margin-bottom: 12px;
  padding: 10px 12px;
  background: #f0f5ff;
  border: 1px solid #d6e4ff;
  border-radius: 8px;
  font-size: 12px;
  line-height: 1.7;
  color: #475569;

  kbd {
    padding: 1px 5px;
    border: 1px solid #cbd5e1;
    border-bottom-width: 2px;
    border-radius: 4px;
    background: #ffffff;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11px;
    color: #334155;
  }
}

.split-toolbar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 8px;
}

.split-segments {
  max-height: 62vh;
  overflow-y: auto;
  padding-right: 8px;
}

.split-segment-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 6px;
}

.split-segment-index {
  font-weight: 700;
  font-size: 13px;
  color: #6366f1;
}

.split-segment-meta {
  font-size: 12px;
  color: #94a3b8;
}

.split-segment :deep(.el-textarea__inner) {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  line-height: 1.7;
}

.split-preview {
  min-height: 320px;
  max-height: 46vh;
  overflow-y: auto;
  padding: 8px 12px;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  background: #fafbfc;
}

.split-preview-empty {
  color: #94a3b8;
  font-size: 13px;
}

/* 预览内容由 v-html 生成，无 scoped 属性，需用 :deep 命中子元素 */
.chunk-md {
  font-size: 13px;
  line-height: 1.7;
  color: #334155;
  word-break: break-word;

  :deep(p) { margin: 0 0 6px; }
  :deep(ul), :deep(ol) { margin: 2px 0 6px; padding-left: 20px; }
  :deep(li) { margin: 2px 0; }
  :deep(h1), :deep(h2), :deep(h3), :deep(h4), :deep(h5), :deep(h6) {
    margin: 8px 0 6px;
    font-size: 14px;
    color: #1e293b;
  }
  :deep(blockquote) {
    margin: 6px 0;
    padding: 4px 10px;
    border-left: 3px solid #cbd5e1;
    background: #f8fafc;
    color: #64748b;
  }
  :deep(pre) {
    margin: 6px 0;
    padding: 8px 10px;
    background: #0f172a;
    color: #e2e8f0;
    border-radius: 4px;
    overflow-x: auto;
  }
  :deep(pre code) {
    padding: 0;
    background: transparent;
    color: inherit;
    font-size: 12px;
  }
  :deep(code) {
    padding: 1px 4px;
    background: #f1f5f9;
    border-radius: 3px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12px;
  }
  :deep(table) { border-collapse: collapse; margin: 6px 0; }
  :deep(th), :deep(td) { border: 1px solid #e2e8f0; padding: 3px 8px; }
  :deep(a) { color: #2563eb; }
  :deep(hr) { border: none; border-top: 1px solid #e2e8f0; margin: 8px 0; }
}

.split-divider {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 4px 0 12px;
}

.split-divider-line {
  flex: 1;
  border-top: 1px dashed #cbd5e1;
}

.split-divider-text {
  font-size: 12px;
  color: #94a3b8;
  white-space: nowrap;
}

.dialog-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}

.split-count {
  margin-right: auto;
  font-size: 12px;
  color: #94a3b8;
}
</style>
