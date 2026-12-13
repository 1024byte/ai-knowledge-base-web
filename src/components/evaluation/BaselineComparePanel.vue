<template>
  <section class="compare-panel">
    <div class="compare-head">
      <div class="compare-title-block">
        <h3 class="section-title">基线对比</h3>
        <span class="section-note">当前运行与基线版本的指标差异、异常项与优化优先级</span>
      </div>
      <div class="compare-actions">
        <el-select
          v-if="baselines.length"
          v-model="selectedBaselineId"
          size="small"
          placeholder="选择基线"
          class="baseline-select"
          @change="loadComparison"
        >
          <el-option
            v-for="baseline in baselines"
            :key="baseline.id"
            :label="baselineLabel(baseline)"
            :value="baseline.id"
          />
        </el-select>
        <el-button size="small" @click="manageVisible = true">管理基线</el-button>
        <el-button
          size="small"
          type="primary"
          plain
          :disabled="state !== 'SUCCESS' || currentIsBaseline"
          @click="openCreate"
        >
          {{ currentIsBaseline ? '已设为基线' : '设为基线' }}
        </el-button>
      </div>
    </div>

    <div v-if="state !== 'SUCCESS'" class="compare-placeholder">
      运行成功结束后生成基线对比报告
    </div>

    <div v-else v-loading="loading" class="compare-body">
      <el-skeleton v-if="loading && !comparison" :rows="4" animated />

      <template v-else-if="comparison">
        <el-empty v-if="!comparison.comparable" :description="noBaselineText">
          <el-button type="primary" plain @click="openCreate">将当前运行设为基线</el-button>
        </el-empty>

        <template v-else>
          <el-alert
            v-if="isSelfBaseline"
            title="当前运行已被设为基线，后续运行会自动与本次结果对比"
            type="info"
            :closable="false"
            show-icon
            class="compare-warning"
          />

          <template v-if="!isSelfBaseline">
          <div class="verdict-bar" :class="verdictClass">
            <div class="verdict-main">
              <span class="verdict-text">{{ comparison.verdictText }}</span>
              <el-tag v-if="comparison.hasCriticalRegression" type="danger" effect="dark" size="small">
                存在显著回归
              </el-tag>
            </div>
            <div class="verdict-meta">
              加权得分 {{ comparison.score }}
              <span class="dot">·</span>
              样本 {{ comparison.sampleSize ?? '-' }}
              <span class="dot">·</span>
              置信度 {{ confidenceLabel }}
              <span class="dot">·</span>
              口径
              <el-tag
                :type="levelTagType"
                size="small"
                effect="plain"
                class="level-tag"
              >{{ metricLevelLabel }}</el-tag>
              <template v-if="comparison.metricLevel !== 'DOCUMENT'">
                <span class="dot">·</span>
                切片标注覆盖 {{ formatCoverage(comparison.chunkCoverage) }}
              </template>
              <template v-if="comparison.baselineName">
                <span class="dot">·</span>
                基线 {{ comparison.baselineName }}
              </template>
            </div>
          </div>

          <el-alert
            v-for="warning in warnings"
            :key="warning"
            :title="warning"
            type="warning"
            :closable="false"
            show-icon
            class="compare-warning"
          />

          <el-table :data="metrics" size="small" stripe class="compare-table" :row-class-name="rowClass">
            <el-table-column prop="label" label="指标" min-width="130" />
            <el-table-column label="当前" width="110" align="right">
              <template #default="{ row }">{{ formatMetric(row, row.current) }}</template>
            </el-table-column>
            <el-table-column label="基线" width="110" align="right">
              <template #default="{ row }">{{ formatMetric(row, row.baseline) }}</template>
            </el-table-column>
            <el-table-column label="差值" width="110" align="right">
              <template #default="{ row }">{{ formatDiff(row) }}</template>
            </el-table-column>
            <el-table-column label="变化率" width="100" align="right">
              <template #default="{ row }">{{ formatChange(row) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="90" align="center">
              <template #default="{ row }">
                <el-tag :type="metricStatus(row).type" size="small" effect="light">
                  {{ metricStatus(row).label }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>

          <div v-if="documentMetrics.length" class="doc-compare">
            <el-collapse>
              <el-collapse-item :title="`${diagnosticLevelLabel}对照（${documentMetrics.length} 项，仅用于归因，不参与结论）`">
                <el-table :data="documentMetrics" size="small" stripe>
                  <el-table-column prop="label" label="指标" min-width="130" />
                  <el-table-column label="当前" width="110" align="right">
                    <template #default="{ row }">{{ formatMetric(row, row.current) }}</template>
                  </el-table-column>
                  <el-table-column label="基线" width="110" align="right">
                    <template #default="{ row }">{{ formatMetric(row, row.baseline) }}</template>
                  </el-table-column>
                  <el-table-column label="差值" width="110" align="right">
                    <template #default="{ row }">{{ formatDiff(row) }}</template>
                  </el-table-column>
                  <el-table-column label="状态" width="90" align="center">
                    <template #default="{ row }">
                      <el-tag :type="metricStatus(row).type" size="small" effect="light">
                        {{ metricStatus(row).label }}
                      </el-tag>
                    </template>
                  </el-table-column>
                </el-table>
                <p class="doc-compare-hint">{{ diagnosticHint }}</p>
              </el-collapse-item>
            </el-collapse>
          </div>

          <div v-if="stageMetrics.length" class="doc-compare">
            <el-collapse>
              <el-collapse-item :title="`阶段耗时对比（${stageMetrics.length} 项，定位变慢发生在哪个环节）`">
                <el-table :data="stageMetrics" size="small" stripe>
                  <el-table-column prop="label" label="阶段" min-width="130" />
                  <el-table-column label="当前" width="110" align="right">
                    <template #default="{ row }">{{ formatMetric(row, row.current) }}</template>
                  </el-table-column>
                  <el-table-column label="基线" width="110" align="right">
                    <template #default="{ row }">{{ formatMetric(row, row.baseline) }}</template>
                  </el-table-column>
                  <el-table-column label="差值" width="110" align="right">
                    <template #default="{ row }">{{ formatDiff(row) }}</template>
                  </el-table-column>
                  <el-table-column label="状态" width="90" align="center">
                    <template #default="{ row }">
                      <el-tag :type="metricStatus(row).type" size="small" effect="light">
                        {{ metricStatus(row).label }}
                      </el-tag>
                    </template>
                  </el-table-column>
                </el-table>
                <p class="doc-compare-hint">未启用的阶段不展示；阶段耗时上升不一定代表退化，需结合配置差异判断。</p>
              </el-collapse-item>
            </el-collapse>
          </div>

          <div v-if="priorities.length" class="priority-block">
            <h4 class="block-title">待优化项</h4>
            <div v-for="item in priorities" :key="item.metric" class="priority-row">
              <el-tag :type="priorityTagType(item.priority)" size="small" effect="dark">
                {{ item.priority }}
              </el-tag>
              <strong class="priority-label">{{ item.label }}</strong>
              <span class="priority-reason">{{ item.reason }}</span>
              <span class="priority-action">{{ item.action }}</span>
            </div>
          </div>

          <div v-if="caseDiff" class="case-diff">
            <h4 class="block-title">Case 级差异</h4>
            <div class="case-diff-counts">
              <span class="diff-chip diff-improved">改善 {{ caseDiff.improved }}</span>
              <span class="diff-chip diff-regressed">回归 {{ caseDiff.regressed }}</span>
              <span class="diff-chip">持平 {{ caseDiff.unchanged }}</span>
              <span class="diff-chip">新增 {{ caseDiff.added }}</span>
              <span class="diff-chip">缺失 {{ caseDiff.missing }}</span>
            </div>
            <el-collapse v-if="caseDiff.regressedCases.length" class="regressed-collapse">
              <el-collapse-item :title="`查看回归 Case 样例（${caseDiff.regressedCases.length}）`">
                <el-table :data="caseDiff.regressedCases" size="small" stripe>
                  <el-table-column prop="query" label="问题" min-width="260" />
                  <el-table-column label="基线排名" width="100" align="center">
                    <template #default="{ row }">{{ row.baselineRank ?? '-' }}</template>
                  </el-table-column>
                  <el-table-column label="当前排名" width="100" align="center">
                    <template #default="{ row }">
                      <span class="miss-text">{{ row.currentRank ?? '未命中' }}</span>
                    </template>
                  </el-table-column>
                </el-table>
              </el-collapse-item>
            </el-collapse>
          </div>
          </template>
        </template>
      </template>

      <el-empty v-else description="暂无对比数据">
        <el-button type="primary" plain @click="openCreate">将当前运行设为基线</el-button>
      </el-empty>
    </div>

    <BaselineManageDialog
      v-model="manageVisible"
      :dataset-id="datasetId"
      @changed="refresh"
    />

    <el-dialog v-model="createVisible" title="设为基线" width="520px" append-to-body>
      <el-form :model="createForm" label-width="80px">
        <el-form-item label="名称">
          <el-input v-model="createForm.name" maxlength="128" placeholder="默认使用运行名称 + 基线" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input
            v-model="createForm.remark"
            type="textarea"
            :rows="3"
            maxlength="512"
            placeholder="例如：v1.2.0 发布前稳定版本"
          />
        </el-form-item>
        <el-form-item label="标签">
          <el-select
            v-model="createForm.tags"
            multiple
            filterable
            allow-create
            default-first-option
            placeholder="输入后回车创建标签"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="默认">
          <el-switch v-model="createForm.isDefault" />
          <span class="form-hint">设为默认后，后续对比将自动使用该基线</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="submitCreate">确定</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { evalApi } from '@/api/evaluation'
import type {
  EvalBaselineVO,
  EvalCaseDiffVO,
  EvalComparisonVO,
  EvalMetricDiffVO,
  EvalPriorityVO,
  EvalRunState
} from '@/types/evaluation'
import BaselineManageDialog from './BaselineManageDialog.vue'

const props = defineProps<{
  runId: number
  datasetId: number
  state: EvalRunState
  runName: string
}>()

const baselines = ref<EvalBaselineVO[]>([])
const selectedBaselineId = ref<number | null>(null)
const comparison = ref<EvalComparisonVO | null>(null)
const loading = ref(false)
const manageVisible = ref(false)
const createVisible = ref(false)
const creating = ref(false)

const createForm = reactive({
  name: '',
  remark: '',
  tags: [] as string[],
  isDefault: true
})

const metrics = computed<EvalMetricDiffVO[]>(() => comparison.value?.metrics ?? [])
const documentMetrics = computed<EvalMetricDiffVO[]>(() => comparison.value?.documentMetrics ?? [])
const stageMetrics = computed<EvalMetricDiffVO[]>(() => comparison.value?.stageMetrics ?? [])
const priorities = computed<EvalPriorityVO[]>(() => comparison.value?.priorities ?? [])
const warnings = computed<string[]>(() => comparison.value?.warnings ?? [])
const caseDiff = computed<EvalCaseDiffVO | null>(() => comparison.value?.caseDiff ?? null)
const metricLevelLabel = computed(() => levelLabel(comparison.value?.metricLevel))
const levelTagType = computed(() => {
  if (comparison.value?.metricLevel === 'CONTENT') return 'warning'
  return comparison.value?.metricLevel === 'CHUNK' ? 'success' : 'info'
})
/** 对照区展示的口径：内容级对比看切片级，切片级对比看文档级 */
const diagnosticLevelLabel = computed(() =>
  levelLabel(comparison.value?.diagnosticLevel ?? 'DOCUMENT')
)
const diagnosticHint = computed(() => {
  if (comparison.value?.diagnosticLevel === 'CHUNK') {
    return '切片级要求标注证据切片精确出现在结果中。若内容级下降而切片级持平，'
      + '说明命中主要来自重叠副本，应优先排查切片重叠与切分粒度。'
  }
  return '文档级下任一相关切片命中即算命中。若切片级下降而文档级持平，'
    + '说明文档能被召回，但证据段落没排进前列，应优先排查精排参数与切片粒度。'
})
function levelLabel(level?: 'DOCUMENT' | 'CHUNK' | 'CONTENT' | null) {
  if (level === 'CONTENT') return '内容级'
  return level === 'CHUNK' ? '切片级' : '文档级'
}
const confidenceLabel = computed(() => {
  switch (comparison.value?.confidence) {
    case 'HIGH':
      return '高'
    case 'MEDIUM':
      return '中'
    case 'LOW':
      return '低'
    default:
      return '-'
  }
})
const verdictClass = computed(() => {
  switch (comparison.value?.verdict) {
    case 'IMPROVED':
      return 'verdict-improved'
    case 'DEGRADED':
      return 'verdict-degraded'
    case 'STABLE':
      return 'verdict-stable'
    default:
      return 'verdict-unknown'
  }
})
const noBaselineText = computed(
  () => comparison.value?.warnings?.[0] ?? '当前评测集尚未设置默认基线'
)
const currentIsBaseline = computed(() =>
  baselines.value.some((baseline) => baseline.runId === props.runId)
)
const isSelfBaseline = computed(
  () => comparison.value?.baselineRunId === props.runId
)

onMounted(() => {
  if (props.state === 'SUCCESS') refresh()
})

watch(
  () => props.state,
  (state) => {
    if (state === 'SUCCESS') {
      refresh()
    } else {
      comparison.value = null
    }
  }
)

watch(
  () => props.runId,
  () => {
    if (props.state === 'SUCCESS') refresh()
  }
)

async function refresh() {
  if (!props.datasetId || props.state !== 'SUCCESS') return
  loading.value = true
  try {
    await loadBaselines()
    await loadComparison()
  } finally {
    loading.value = false
  }
}

async function loadBaselines() {
  baselines.value = await evalApi.getBaselines(props.datasetId)
  if (
    selectedBaselineId.value == null ||
    !baselines.value.some((baseline) => baseline.id === selectedBaselineId.value)
  ) {
    const activeBaselines = baselines.value.filter((baseline) => baseline.status === 'ACTIVE')
    const defaultBaseline = activeBaselines.find((baseline) => baseline.isDefault)
    selectedBaselineId.value =
      defaultBaseline?.id ?? activeBaselines[0]?.id ?? baselines.value[0]?.id ?? null
  }
}

function baselineLabel(baseline: EvalBaselineVO) {
  if (baseline.status === 'ARCHIVED') {
    return `${baseline.name}（已归档）`
  }
  return baseline.isDefault ? `${baseline.name}（默认）` : baseline.name
}

async function loadComparison() {
  comparison.value = await evalApi.compareRun(
    props.runId,
    selectedBaselineId.value ?? undefined
  )
}

function openCreate() {
  createForm.name = `${props.runName} 基线`
  createForm.remark = ''
  createForm.tags = []
  createForm.isDefault = !baselines.value.some(
    (baseline) => baseline.isDefault && baseline.status === 'ACTIVE'
  )
  createVisible.value = true
}

async function submitCreate() {
  if (!createForm.name.trim()) {
    ElMessage.warning('基线名称不能为空')
    return
  }
  creating.value = true
  try {
    await evalApi.createBaseline(props.runId, {
      name: createForm.name.trim(),
      remark: createForm.remark,
      tags: createForm.tags,
      isDefault: createForm.isDefault
    })
    ElMessage.success('已设为基线')
    createVisible.value = false
    await refresh()
  } finally {
    creating.value = false
  }
}

function formatMetric(row: EvalMetricDiffVO, value: number | null) {
  if (value == null) return '-'
  return row.unit === 'MS' ? `${Math.round(value)} ms` : `${(value * 100).toFixed(2)}%`
}

function formatDiff(row: EvalMetricDiffVO) {
  if (row.diff == null) return '-'
  const sign = row.diff > 0 ? '+' : ''
  return row.unit === 'MS'
    ? `${sign}${Math.round(row.diff)} ms`
    : `${sign}${(row.diff * 100).toFixed(2)} pp`
}

function formatChange(row: EvalMetricDiffVO) {
  if (row.changeRate == null) return 'N/A'
  const sign = row.changeRate > 0 ? '+' : ''
  return `${sign}${(row.changeRate * 100).toFixed(2)}%`
}

function formatCoverage(value: number | null | undefined) {
  if (value == null) return '-'
  return `${(value * 100).toFixed(0)}%`
}

function metricStatus(row: EvalMetricDiffVO): { type: 'success' | 'danger' | 'warning' | 'info'; label: string } {
  if (row.direction === 'FLAT' || row.direction === 'UNKNOWN') {
    return { type: 'info', label: '持平' }
  }
  if (row.betterWhen === 'NEUTRAL') {
    return { type: 'warning', label: '变化' }
  }
  const better =
    row.betterWhen === 'HIGHER' ? row.direction === 'UP' : row.direction === 'DOWN'
  if (row.anomaly) {
    return better
      ? { type: 'success', label: '显著改善' }
      : { type: 'danger', label: '异常下降' }
  }
  return better
    ? { type: 'success', label: '改善' }
    : { type: 'danger', label: '下降' }
}

function priorityTagType(priority: EvalPriorityVO['priority']) {
  if (priority === 'P0') return 'danger'
  if (priority === 'P1') return 'warning'
  return 'info'
}

function rowClass({ row }: { row: EvalMetricDiffVO }) {
  if (!row.anomaly) return ''
  const better =
    row.betterWhen === 'HIGHER' ? row.direction === 'UP' : row.direction === 'DOWN'
  return better ? 'anomaly-improved-row' : 'anomaly-row'
}
</script>

<style scoped lang="scss">
.compare-panel {
  background: #fff;
  border-radius: 8px;
  padding: 16px 20px;
  margin-bottom: 12px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}

.compare-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.compare-title-block {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.section-title {
  margin: 0;
  font-size: 16px;
  color: #0f172a;
}

.section-note {
  color: #94a3b8;
  font-size: 12px;
}

.compare-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.baseline-select {
  width: 220px;
}

.compare-placeholder {
  padding: 24px 0;
  color: #94a3b8;
  text-align: center;
}

.compare-body {
  margin-top: 14px;
  min-height: 80px;
}

.verdict-bar {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 16px;
  border-radius: 6px;
  margin-bottom: 12px;
}

.verdict-main {
  display: flex;
  align-items: center;
  gap: 10px;
}

.verdict-text {
  font-size: 18px;
  font-weight: 600;
}

.verdict-meta {
  color: #475569;
  font-size: 13px;
}

.verdict-improved {
  background: #ecfdf5;
  color: #047857;
}

.verdict-degraded {
  background: #fef2f2;
  color: #b91c1c;
}

.verdict-stable {
  background: #f8fafc;
  color: #475569;
}

.verdict-unknown {
  background: #f1f5f9;
  color: #64748b;
}

.compare-warning {
  margin-bottom: 8px;
}

.compare-table {
  margin-top: 8px;
}

.level-tag {
  margin-left: 4px;
}

.doc-compare {
  margin-top: 8px;
}

.doc-compare-hint {
  margin: 8px 0 0;
  color: #94a3b8;
  font-size: 12px;
  line-height: 1.6;
}

.priority-block,
.case-diff {
  margin-top: 16px;
}

.block-title {
  margin: 0 0 8px;
  font-size: 14px;
  color: #0f172a;
}

.priority-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 6px;
  background: #f8fafc;
  margin-bottom: 6px;
  flex-wrap: wrap;
}

.priority-label {
  color: #0f172a;
}

.priority-reason {
  color: #b91c1c;
  font-size: 13px;
}

.priority-action {
  color: #475569;
  font-size: 13px;
}

.case-diff-counts {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.diff-chip {
  padding: 2px 10px;
  border-radius: 999px;
  background: #f1f5f9;
  color: #475569;
  font-size: 12px;
}

.diff-improved {
  background: #ecfdf5;
  color: #047857;
}

.diff-regressed {
  background: #fef2f2;
  color: #b91c1c;
}

.miss-text {
  color: #b91c1c;
}

.regressed-collapse {
  margin-top: 10px;
}

.form-hint {
  margin-left: 10px;
  color: #94a3b8;
  font-size: 12px;
}

.dot {
  margin: 0 6px;
  color: #cbd5e1;
}

:deep(.anomaly-row) {
  background: #fff1f2 !important;
}

:deep(.anomaly-improved-row) {
  background: #f0fdf4 !important;
}
</style>
