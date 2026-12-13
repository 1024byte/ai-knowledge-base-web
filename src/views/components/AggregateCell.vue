<template>
  <div class="aggregate-cell">
    <div class="aggregate-name">
      {{ row.paramName }}
      <el-tooltip placement="top" :show-after="300">
        <template #content>
          <div class="aggregate-tip">{{ row.__desc }}</div>
        </template>
        <el-icon class="aggregate-tip-icon"><InfoFilled /></el-icon>
      </el-tooltip>
    </div>
    <div class="aggregate-key">聚合项 · 点击右侧「展开明细」查看各指标分项</div>
  </div>
</template>

<script setup lang="ts">
import { InfoFilled } from '@element-plus/icons-vue'

defineProps<{
  row: {
    paramName: string
    __desc?: string
  }
}>()
</script>

<style scoped lang="scss">
.aggregate-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;

  .aggregate-name {
    display: flex;
    align-items: center;
    gap: 4px;
    font-weight: 600;
    color: #7c3aed;

    .aggregate-tip-icon {
      font-size: 13px;
      color: #c4b5fd;
      cursor: help;
    }
  }

  .aggregate-key {
    font-size: 12px;
    color: #a78bfa;
  }
}

.aggregate-tip {
  max-width: 280px;
  line-height: 1.6;
}
</style>
