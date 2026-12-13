<template>
  <div class="action-btns">
    <el-button
      v-if="isAdmin"
      size="small"
      type="primary"
      :disabled="!hasDraft"
      @click="$emit('apply', row)"
    >
      应用
    </el-button>
    <el-button
      v-if="isAdmin"
      size="small"
      type="danger"
      plain
      :disabled="row.appliedValue == null && row.draftValue == null"
      @click="$emit('rollback', row)"
    >
      回退
    </el-button>
    <span v-if="!isAdmin" class="readonly-hint">只读</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ParamItemVO } from '@/types/param'

const props = defineProps<{ row: ParamItemVO; isAdmin: boolean }>()
defineEmits<{ apply: [row: ParamItemVO]; rollback: [row: ParamItemVO] }>()

const hasDraft = computed(
  () => props.row.draftValue != null && props.row.draftValue !== props.row.appliedValue
)
</script>

<style scoped lang="scss">
.action-btns {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;

  .readonly-hint {
    font-size: 12px;
    color: #cbd5e1;
  }
}
</style>
