<template>
  <el-dialog
    :model-value="visible"
    width="80%"
    top="6vh"
    :close-on-click-modal="false"
    destroy-on-close
    @update:model-value="$emit('update:visible', $event)"
    @open="handleOpen"
  >
    <template #header>
      <div class="edit-header">
        <span class="edit-title">{{ readonly ? '预览文档' : '编辑文档' }}: {{ fileName || '' }}</span>
        <div v-if="!readonly" class="view-switch">
          <el-tooltip content="源码编辑" placement="bottom">
            <span
              class="switch-btn"
              :class="{ 'is-active': mode === 'code' }"
              @click="mode = 'code'"
            >
              <el-icon :size="14"><Document /></el-icon>
            </span>
          </el-tooltip>
          <el-tooltip content="Markdown 预览" placement="bottom">
            <span
              class="switch-btn"
              :class="{ 'is-active': mode === 'preview' }"
              @click="mode = 'preview'"
            >
              <el-icon :size="14"><View /></el-icon>
            </span>
          </el-tooltip>
        </div>
      </div>
    </template>

    <div v-loading="loading" class="document-edit">
      <div v-if="error" class="edit-error">
        <el-icon :size="40" color="var(--el-color-danger)"><WarningFilled /></el-icon>
        <p>{{ error }}</p>
        <el-button type="primary" @click="loadContent">重新加载</el-button>
      </div>

      <el-input
        v-else-if="mode === 'code'"
        v-model="content"
        type="textarea"
        :rows="24"
        class="edit-textarea"
        placeholder="请输入 Markdown 内容"
      />

      <div v-else class="preview-pane">
        <div v-if="!loading && !content" class="preview-empty">
          <el-empty description="暂无文档内容" :image-size="80" />
        </div>
        <div v-else class="markdown-body" v-html="renderedContent"></div>
      </div>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <el-button @click="$emit('update:visible', false)">{{ readonly ? '关闭' : '取消' }}</el-button>
        <el-button
          v-if="!readonly"
          type="primary"
          :loading="saving"
          :disabled="loading || !!error"
          @click="handleSave"
        >
          保存
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { WarningFilled, Document, View } from '@element-plus/icons-vue'
import { knowledgeManagementApi } from '@/api/knowledge-management'
import { renderMarkdown } from '@/utils/markdown'

const props = defineProps<{
  visible: boolean
  documentId: number
  chunkCount: number
  /** 只读预览模式：默认进入 Markdown 预览，隐藏视图切换与保存 */
  readonly?: boolean
}>()

const emit = defineEmits<{
  'update:visible': [value: boolean]
  'saved': []
}>()

const loading = ref(false)
const saving = ref(false)
const error = ref('')
const fileName = ref('')
const content = ref('')
const mode = ref<'code' | 'preview'>('code')

const renderedContent = computed(() => {
  if (!content.value) return ''
  return renderMarkdown(content.value)
})

const handleOpen = () => {
  mode.value = props.readonly ? 'preview' : 'code'
  loadContent()
}

const loadContent = async () => {
  if (!props.documentId) return

  loading.value = true
  error.value = ''
  content.value = ''
  fileName.value = ''

  try {
    const data = await knowledgeManagementApi.getContent(props.documentId)
    fileName.value = data.fileName || ''
    content.value = data.content || ''
  } catch (err: any) {
    error.value = err?.message || '加载文档内容失败'
  } finally {
    loading.value = false
  }
}

const handleSave = async () => {
  const value = content.value
  if (!value || !value.trim()) {
    ElMessage.warning('内容不能为空')
    return
  }

  if (props.chunkCount > 0) {
    try {
      await ElMessageBox.confirm(
        '文档已有切片，保存后将清空切片并需重新向量化，确定继续吗？',
        '保存确认',
        {
          type: 'warning',
          confirmButtonText: '确定保存',
          cancelButtonText: '取消'
        }
      )
    } catch {
      return
    }
  }

  saving.value = true
  try {
    await knowledgeManagementApi.saveContent(props.documentId, {
      content: value,
      confirm: props.chunkCount > 0
    })
    ElMessage.success('保存成功')
    emit('update:visible', false)
    emit('saved')
  } catch {
    // 错误提示已由拦截器统一处理
  } finally {
    saving.value = false
  }
}
</script>

<style scoped lang="scss">
.edit-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-right: 24px;
}

.edit-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  line-height: 1.5;
}

.view-switch {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: 6px;
  background: var(--el-fill-color-light);
}

.switch-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 24px;
  border-radius: 4px;
  cursor: pointer;
  color: var(--el-text-color-secondary);
  transition: all 0.2s;

  &:hover {
    color: var(--el-color-primary);
  }

  &.is-active {
    color: var(--el-color-primary);
    background: var(--el-bg-color);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
  }
}

.document-edit {
  min-height: 400px;
}

.edit-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 360px;
  gap: 12px;
  color: var(--el-text-color-secondary);
  font-size: 14px;

  p {
    margin: 0;
    color: var(--el-color-danger);
  }
}

.edit-textarea {
  :deep(.el-textarea__inner) {
    min-height: 500px;
    font-family: 'Fira Code', 'Consolas', 'Courier New', monospace;
    font-size: 14px;
    line-height: 1.7;
    color: var(--el-text-color-primary);
  }
}

.preview-pane {
  min-height: 500px;
  max-height: 62vh;
  overflow-y: auto;
  padding: 4px 12px;
}

.preview-empty {
  display: flex;
  justify-content: center;
  padding: 40px 0;
}

.markdown-body {
  font-size: 15px;
  line-height: 1.8;
  color: var(--el-text-color-primary);

  :deep(h1) {
    font-size: 28px;
    font-weight: 600;
    margin: 24px 0 16px;
    padding-bottom: 8px;
    border-bottom: 1px solid var(--el-border-color-light);
  }

  :deep(h2) {
    font-size: 22px;
    font-weight: 600;
    margin: 20px 0 12px;
  }

  :deep(h3) {
    font-size: 18px;
    font-weight: 600;
    margin: 16px 0 10px;
  }

  :deep(h4) {
    font-size: 16px;
    font-weight: 600;
    margin: 14px 0 8px;
  }

  :deep(h5),
  :deep(h6) {
    font-size: 15px;
    font-weight: 600;
    margin: 12px 0 8px;
  }

  :deep(p) {
    margin: 8px 0;
  }

  :deep(ul),
  :deep(ol) {
    padding-left: 24px;
    margin: 8px 0;
  }

  :deep(li) {
    margin: 4px 0;
  }

  :deep(blockquote) {
    margin: 12px 0;
    padding: 8px 16px;
    border-left: 4px solid var(--el-color-primary);
    background: var(--el-color-primary-light-9);
    color: var(--el-text-color-regular);
  }

  :deep(code) {
    font-family: 'Fira Code', 'Consolas', monospace;
    font-size: 13px;
    background: var(--el-color-primary-light-9);
    padding: 2px 6px;
    border-radius: 4px;
    color: var(--el-color-danger);
  }

  :deep(pre) {
    margin: 12px 0;
    padding: 16px;
    background: #1e1e1e;
    border-radius: 8px;
    overflow-x: auto;

    code {
      background: transparent;
      color: #d4d4d4;
      padding: 0;
      font-size: 13px;
      line-height: 1.6;
    }
  }

  :deep(table) {
    width: 100%;
    border-collapse: collapse;
    margin: 12px 0;
    font-size: 14px;
  }

  :deep(th),
  :deep(td) {
    border: 1px solid var(--el-border-color);
    padding: 8px 12px;
    text-align: left;
  }

  :deep(th) {
    background: var(--el-fill-color-light);
    font-weight: 600;
  }

  :deep(a) {
    color: var(--el-color-primary);
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }

  :deep(hr) {
    border: none;
    border-top: 1px solid var(--el-border-color-light);
    margin: 20px 0;
  }

  :deep(img) {
    max-width: 100%;
    border-radius: 4px;
  }
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>
