<template>
  <el-dialog
    :model-value="modelValue"
    :title="`基线管理${datasetName ? ' · ' + datasetName : ''}`"
    width="900px"
    @update:model-value="emit('update:modelValue', $event)"
    @open="load"
  >
    <div v-loading="loading" class="baseline-manage">
      <el-empty v-if="!baselines.length" description="当前评测集暂无基线" />

      <el-table v-else :data="baselines" stripe size="small">
        <el-table-column label="基线名称" min-width="180">
          <template #default="{ row }">
            <div class="name-cell">
              <span>{{ row.name }}</span>
              <el-tag v-if="row.isDefault" size="small" type="success" effect="light">默认</el-tag>
              <el-tag v-if="row.status === 'ARCHIVED'" size="small" type="info" effect="plain">已归档</el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="运行 / 版本" min-width="170">
          <template #default="{ row }">
            <div>{{ row.runName ?? '-' }}</div>
            <div v-if="row.versionLabel" class="muted-text">{{ row.versionLabel }}</div>
          </template>
        </el-table-column>
        <el-table-column label="Hit@5" width="90" align="center">
          <template #default="{ row }">{{ formatPercent(row.hitRateAt5) }}</template>
        </el-table-column>
        <el-table-column label="MRR" width="80" align="center">
          <template #default="{ row }">{{ formatNumber(row.mrr) }}</template>
        </el-table-column>
        <el-table-column label="NDCG@10" width="95" align="center">
          <template #default="{ row }">{{ formatNumber(row.ndcgAt10) }}</template>
        </el-table-column>
        <el-table-column label="来源" width="90" align="center">
          <template #default="{ row }">{{ row.source === 'AUTO_RELEASE' ? '发布自动' : '手动' }}</template>
        </el-table-column>
        <el-table-column label="备注" min-width="150">
          <template #default="{ row }">
            <span class="remark-text">{{ row.remark || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="230" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="row.status === 'ACTIVE' && !row.isDefault"
              link
              type="primary"
              size="small"
              @click="setDefault(row)"
            >设为默认</el-button>
            <el-button link type="primary" size="small" @click="openEdit(row)">编辑</el-button>
            <el-button
              v-if="row.status === 'ACTIVE'"
              link
              type="warning"
              size="small"
              @click="archive(row)"
            >归档</el-button>
            <el-button
              v-else
              link
              type="success"
              size="small"
              @click="restore(row)"
            >恢复</el-button>
            <el-button
              v-if="row.status === 'ARCHIVED'"
              link
              type="danger"
              size="small"
              @click="remove(row)"
            >删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <el-dialog v-model="editVisible" title="编辑基线" width="520px" append-to-body>
      <el-form :model="form" label-width="80px">
        <el-form-item label="名称">
          <el-input v-model="form.name" maxlength="128" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="3" maxlength="512" />
        </el-form-item>
        <el-form-item label="标签">
          <el-select
            v-model="form.tags"
            multiple
            filterable
            allow-create
            default-first-option
            placeholder="输入后回车创建标签"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="默认">
          <el-switch v-model="form.isDefault" :disabled="form.status === 'ARCHIVED'" />
          <span class="form-hint">设为默认后，同评测集原默认基线会自动取消</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveEdit">保存</el-button>
      </template>
    </el-dialog>
  </el-dialog>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { evalApi } from '@/api/evaluation'
import type { EvalBaselineVO } from '@/types/evaluation'

const props = defineProps<{
  modelValue: boolean
  datasetId: number | null
  datasetName?: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'changed'): void
}>()

const baselines = ref<EvalBaselineVO[]>([])
const loading = ref(false)
const editVisible = ref(false)
const saving = ref(false)
const editingId = ref<number | null>(null)

const form = reactive<{
  name: string
  remark: string
  tags: string[]
  isDefault: boolean
  status: 'ACTIVE' | 'ARCHIVED'
}>({
  name: '',
  remark: '',
  tags: [],
  isDefault: false,
  status: 'ACTIVE'
})

watch(
  () => props.modelValue,
  (visible) => {
    if (visible) load()
  }
)

watch(
  () => props.datasetId,
  () => {
    if (props.modelValue) load()
  }
)

async function load() {
  if (!props.datasetId) {
    baselines.value = []
    return
  }
  loading.value = true
  try {
    baselines.value = await evalApi.getBaselines(props.datasetId)
  } finally {
    loading.value = false
  }
}

function openEdit(row: EvalBaselineVO) {
  editingId.value = row.id
  form.name = row.name
  form.remark = row.remark ?? ''
  form.tags = [...(row.tags ?? [])]
  form.isDefault = row.isDefault
  form.status = row.status
  editVisible.value = true
}

async function saveEdit() {
  if (!editingId.value) return
  if (!form.name.trim()) {
    ElMessage.warning('基线名称不能为空')
    return
  }
  saving.value = true
  try {
    await evalApi.updateBaseline(editingId.value, {
      name: form.name.trim(),
      remark: form.remark,
      tags: form.tags,
      isDefault: form.isDefault
    })
    ElMessage.success('已保存')
    editVisible.value = false
    await load()
    emit('changed')
  } finally {
    saving.value = false
  }
}

async function setDefault(row: EvalBaselineVO) {
  await evalApi.updateBaseline(row.id, { isDefault: true })
  ElMessage.success('已设为默认基线')
  await load()
  emit('changed')
}

async function archive(row: EvalBaselineVO) {
  try {
    await ElMessageBox.confirm(`确认归档基线「${row.name}」？归档后不再作为默认基线候选。`, '归档确认', {
      type: 'warning'
    })
  } catch {
    return
  }
  await evalApi.archiveBaseline(row.id)
  ElMessage.success('已归档')
  await load()
  emit('changed')
}

async function restore(row: EvalBaselineVO) {
  await evalApi.restoreBaseline(row.id)
  ElMessage.success('已恢复')
  await load()
  emit('changed')
}

async function remove(row: EvalBaselineVO) {
  try {
    await ElMessageBox.confirm(`确认删除基线「${row.name}」？删除后不可恢复。`, '删除确认', {
      type: 'warning'
    })
  } catch {
    return
  }
  await evalApi.deleteBaseline(row.id)
  ElMessage.success('已删除')
  await load()
  emit('changed')
}

const formatPercent = (value: number | null | undefined) =>
  value == null ? '-' : `${(value * 100).toFixed(2)}%`

const formatNumber = (value: number | null | undefined) =>
  value == null ? '-' : value.toFixed(2)
</script>

<style scoped lang="scss">
.baseline-manage {
  min-height: 120px;
}

.name-cell {
  display: flex;
  align-items: center;
  gap: 6px;
}

.muted-text {
  color: #94a3b8;
  font-size: 12px;
}

.remark-text {
  display: inline-block;
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: middle;
}

.form-hint {
  margin-left: 10px;
  color: #94a3b8;
  font-size: 12px;
}
</style>
