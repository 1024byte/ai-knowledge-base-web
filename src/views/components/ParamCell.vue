<template>
  <div class="param-cell">
    <div class="param-name">
      {{ row.paramName }}
      <el-tooltip placement="top" :show-after="300">
        <template #content>
          <div class="param-tip-content">
            <div>{{ row.description }}</div>
            <div class="param-tip-meta">默认值：{{ formatValue(row, row.defaultValue) }}</div>
            <div v-if="rangeText(row) !== '—'" class="param-tip-meta">
              取值范围：{{ rangeText(row) }}
            </div>
          </div>
        </template>
        <el-icon class="param-tip"><InfoFilled /></el-icon>
      </el-tooltip>
    </div>
    <div class="param-key">{{ row.paramKey }}</div>
  </div>
</template>

<script setup lang="ts">
import { InfoFilled } from '@element-plus/icons-vue'
import type { ParamItemVO } from '@/types/param'

const props = defineProps<{ row: ParamItemVO }>()

const formatValue = (row: ParamItemVO, value: string | null): string => {
  if (value == null) return '—'
  if (row.paramType === 'BOOLEAN') return value === 'true' ? '是' : '否'
  return value
}

const rangeText = (row: ParamItemVO): string => {
  if (row.paramType !== 'INT' && row.paramType !== 'DOUBLE') return '—'
  const min = row.minValue ?? ''
  const max = row.maxValue ?? ''
  if (!min && !max) return '—'
  return `${min} ~ ${max}`
}
</script>

<style scoped lang="scss">
.param-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;

  .param-name {
    display: flex;
    align-items: center;
    gap: 4px;
    font-weight: 600;
    color: #1e293b;

    .param-tip {
      font-size: 13px;
      color: #94a3b8;
      cursor: help;
    }
  }

  .param-key {
    font-size: 12px;
    color: #94a3b8;
    font-family: monospace;
  }
}

.param-tip-content {
  max-width: 280px;
  line-height: 1.6;

  .param-tip-meta {
    margin-top: 4px;
    color: #c7d2fe;
  }
}
</style>
