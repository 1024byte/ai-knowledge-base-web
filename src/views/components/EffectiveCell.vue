<template>
  <div class="effective-cell">
    <!-- 数值型：行内数字输入 -->
    <el-input-number
      v-if="row.paramType === 'INT' || row.paramType === 'DOUBLE'"
      :model-value="numValue"
      :min="minVal"
      :max="maxVal"
      :step="row.paramType === 'INT' ? 1 : 0.01"
      :precision="row.paramType === 'DOUBLE' ? 4 : undefined"
      controls-position="right"
      size="small"
      class="inline-editor"
      @change="onNumberChange"
    />

    <!-- 布尔型：行内开关 -->
    <div v-else-if="row.paramType === 'BOOLEAN'" class="boolean-row">
      <el-switch
        :model-value="boolValue"
        active-text="是"
        inactive-text="否"
        inline-prompt
        @change="onBooleanChange"
      />
    </div>

    <!-- 字符串型：行内输入 -->
    <el-input
      v-else
      :model-value="strValue"
      size="small"
      class="inline-editor"
      @change="onStringChange"
    />

    <!-- 状态标签 -->
    <div class="value-state">
      <el-tag v-if="hasDraft" size="small" type="warning" effect="dark">未应用</el-tag>
      <el-tag v-else-if="hasApplied" size="small" type="success" effect="plain">全局配置</el-tag>
      <span v-else class="value-state-default">默认值</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ElMessage } from 'element-plus'
import { paramApi } from '@/api/param'
import type { ParamItemVO } from '@/types/param'

const props = defineProps<{ row: ParamItemVO }>()
const emit = defineEmits<{ saved: [] }>()

const hasApplied = computed(() => props.row.appliedValue != null)
const hasDraft = computed(
  () => props.row.draftValue != null && props.row.draftValue !== props.row.appliedValue
)
/** 当前展示值：有未应用草稿时显示草稿，否则显示生效值 */
const currentValue = computed(() =>
  hasDraft.value ? props.row.draftValue! : props.row.effectiveValue
)

const parseNum = (v: string | null | undefined): number | null => {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isNaN(n) ? null : n
}
const minVal = computed(() => parseNum(props.row.minValue) ?? undefined)
const maxVal = computed(() => parseNum(props.row.maxValue) ?? undefined)

const numValue = computed(() => parseNum(currentValue.value) ?? 0)
const boolValue = computed(() => currentValue.value === 'true')
const strValue = computed(() => currentValue.value ?? '')

const validateRange = (num: number): boolean => {
  if (minVal.value != null && num < minVal.value) {
    ElMessage.warning(`参数值不能小于 ${minVal.value}`)
    return false
  }
  if (maxVal.value != null && num > maxVal.value) {
    ElMessage.warning(`参数值不能大于 ${maxVal.value}`)
    return false
  }
  return true
}

const saveDraft = async (value: string) => {
  if (value === '') {
    ElMessage.warning('请输入参数值')
    return
  }
  try {
    await paramApi.save({ paramKey: props.row.paramKey, paramValue: value })
    ElMessage.success('草稿已保存，点击「应用」生效')
    emit('saved')
  } catch {
    /* 拦截器统一处理 */
  }
}

const onNumberChange = (val: number | undefined) => {
  if (val == null || Number.isNaN(val)) {
    ElMessage.warning('请输入有效的数值')
    return
  }
  if (!validateRange(val)) return
  saveDraft(String(val))
}

const onBooleanChange = (val: boolean) => {
  saveDraft(val ? 'true' : 'false')
}

const onStringChange = (val: string) => {
  saveDraft(val)
}
</script>

<style scoped lang="scss">
.effective-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;

  .inline-editor {
    width: 140px;
  }

  .boolean-row {
    display: flex;
    justify-content: center;
  }

  .value-state {
    .value-state-default {
      font-size: 12px;
      color: #94a3b8;
    }
  }
}
</style>
