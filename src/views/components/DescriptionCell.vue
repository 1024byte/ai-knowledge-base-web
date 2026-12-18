<template>
  <div class="desc-cell">
    <span class="desc-text">{{ row.description || '—' }}</span>
    <el-tooltip v-if="isAdmin" content="编辑描述" placement="top">
      <el-icon class="desc-edit" @click="onEdit"><Edit /></el-icon>
    </el-tooltip>
  </div>
</template>

<script setup lang="ts">
import { Edit } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { paramApi } from '@/api/param'
import type { ParamItemVO } from '@/types/param'

const props = defineProps<{ row: ParamItemVO; isAdmin: boolean }>()
const emit = defineEmits<{ (e: 'saved'): void }>()

const onEdit = async () => {
  try {
    const { value } = await ElMessageBox.prompt('编辑参数描述', props.row.paramName, {
      inputValue: props.row.description,
      inputType: 'textarea',
      inputPlaceholder: '输入参数说明（1~500 字）',
      confirmButtonText: '保存',
      cancelButtonText: '取消',
      inputValidator: (v: string) => {
        const t = (v || '').trim()
        if (!t) return '描述不能为空'
        if (t.length > 500) return '描述最多 500 字'
        return true
      }
    })
    await paramApi.updateDescription({ paramKey: props.row.paramKey, description: value.trim() })
    ElMessage.success('描述已保存')
    emit('saved')
  } catch {
    // 取消编辑或保存失败（失败提示由请求拦截器统一处理）
  }
}
</script>

<style scoped lang="scss">
.desc-cell {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  min-width: 0;

  .desc-text {
    flex: 1;
    min-width: 0;
    font-size: 12px;
    color: #64748b;
    line-height: 1.6;
    white-space: normal;
    overflow-wrap: break-word;
  }

  .desc-edit {
    flex-shrink: 0;
    margin-top: 2px;
    font-size: 14px;
    color: #94a3b8;
    cursor: pointer;

    &:hover {
      color: #6366f1;
    }
  }
}
</style>
