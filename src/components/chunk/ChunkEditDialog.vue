<template>
  <el-dialog
    v-model="visible"
    :title="dialogTitle"
    width="960px"
    top="6vh"
    :close-on-click-modal="false"
    destroy-on-close
    @open="initForm"
  >
    <el-form label-width="110px" class="chunk-edit-form">
      <el-form-item label="切片文本">
        <div class="chunk-text-block">
          <div class="chunk-text-toolbar">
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

          <el-input
            v-if="viewMode === 'code'"
            v-model="form.text"
            class="chunk-text-edit"
            type="textarea"
            :rows="16"
            resize="vertical"
            placeholder="请输入片段文本"
          />

          <div v-else class="chunk-md chunk-text-preview">
            <div v-if="renderedText" v-html="renderedText" />
            <span v-else class="chunk-text-empty">暂无内容</span>
          </div>
        </div>
      </el-form-item>

      <el-form-item label="上下文路径">
        <el-input v-model="form.contextPrefix" placeholder="如：第一章 > 1.1 概述" />
      </el-form-item>

      <el-form-item label="内容类型">
        <el-select v-model="form.contentType" placeholder="请选择内容类型" clearable style="width: 240px">
          <el-option label="文本" value="text" />
          <el-option label="代码" value="code" />
          <el-option label="表格" value="table" />
        </el-select>
      </el-form-item>
    </el-form>

    <template #footer>
      <div class="dialog-footer">
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { chunkApi } from '@/api/knowledge-chunk'
import { renderMarkdown } from '@/utils/markdown'
import type { EditChunkRequest, SavedChunkItem } from '@/types/knowledge-chunk'

const visible = defineModel<boolean>({ required: true })

const props = defineProps<{
  chunk: SavedChunkItem | null
}>()

const emit = defineEmits<{
  saved: [{ chunkId: number; textChanged: boolean }]
}>()

interface ChunkEditForm {
  text: string
  contextPrefix: string
  contentType: string
}

const saving = ref(false)
/** 文本区域展示方式：代码模式可编辑，预览模式按 Markdown 渲染 */
const viewMode = ref<'code' | 'preview'>('code')

/** 标题带上片段序号，便于对照列表确认正在编辑哪一条 */
const dialogTitle = computed(() =>
  props.chunk ? `编辑片段 #${props.chunk.index}` : '编辑片段'
)

const renderedText = computed(() => renderMarkdown(form.text ?? ''))

const original: ChunkEditForm = {
  text: '',
  contextPrefix: '',
  contentType: ''
}

const form = reactive<ChunkEditForm>({
  text: '',
  contextPrefix: '',
  contentType: ''
})

const initForm = () => {
  const metadata = props.chunk?.metadata || {}
  const base: ChunkEditForm = {
    text: props.chunk?.text ?? '',
    contextPrefix: props.chunk?.contextPrefix ?? '',
    contentType: metadata.content_type ?? ''
  }
  Object.assign(original, base)
  Object.assign(form, base)
  // 每次打开弹窗默认回到可编辑的代码模式
  viewMode.value = 'code'
}

const buildPayload = (): EditChunkRequest => {
  const payload: EditChunkRequest = {}
  if (form.text !== original.text) payload.text = form.text
  if (form.contextPrefix !== original.contextPrefix) payload.contextPrefix = form.contextPrefix
  if (form.contentType !== original.contentType) payload.contentType = form.contentType || null
  return payload
}

const handleSave = async () => {
  if (!props.chunk) return

  const payload = buildPayload()
  if (Object.keys(payload).length === 0) {
    ElMessage.warning('没有检测到任何修改')
    return
  }
  if (payload.text != null && !payload.text.trim()) {
    ElMessage.warning('片段文本不能为空')
    return
  }

  saving.value = true
  try {
    await chunkApi.update(props.chunk.id, payload)
    ElMessage.success('片段保存成功')
    visible.value = false
    // 仅文本变化才会触发后端自动重算向量，用于决定是否启动状态轮询
    emit('saved', { chunkId: props.chunk.id, textChanged: payload.text !== undefined })
  } catch {
    // 错误提示已由请求拦截器统一处理
  } finally {
    saving.value = false
  }
}
</script>

<style scoped lang="scss">
.chunk-edit-form {
  max-height: 72vh;
  overflow-y: auto;
  padding-right: 8px;
}

.chunk-text-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
}

.chunk-text-toolbar {
  display: flex;
  justify-content: flex-end;
}

.chunk-text-edit :deep(.el-textarea__inner) {
  min-height: 320px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  line-height: 1.7;
}

.chunk-text-preview {
  min-height: 320px;
  max-height: 46vh;
  overflow-y: auto;
  padding: 8px 12px;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  background: #fafbfc;
}

.chunk-text-empty {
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

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>