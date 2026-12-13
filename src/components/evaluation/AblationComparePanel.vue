<template>
  <section v-loading="loading" class="ablation-panel">
    <div class="report-head">
      <div>
        <h3 class="report-title">消融对比报告</h3>
        <p class="report-subtitle">
          {{ report?.datasetName || `已选 ${runIds.length} 个运行` }} · 按 Run ID 顺序分析相邻配置变化
        </p>
      </div>
      <div v-if="report" class="report-actions">
        <span class="baseline-label">基线 Run</span>
        <el-select v-model="baselineRunId" class="baseline-select" @change="loadReport">
          <el-option
            v-for="run in report.runs"
            :key="run.runId"
            :label="`#${run.runId} ${run.name}`"
            :value="run.runId"
          />
        </el-select>
        <el-button :loading="loading" @click="loadReport">刷新</el-button>
      </div>
    </div>

    <el-skeleton v-if="loading && !report" :rows="8" animated />
    <el-empty v-else-if="!report" description="暂无消融报告" />

    <template v-else-if="report">
      <div class="summary-strip">
        <div class="summary-item">
          <span class="summary-label">运行数</span>
          <strong>{{ report.runs.length }}</strong>
        </div>
        <div class="summary-item">
          <span class="summary-label">最少有效样本</span>
          <strong :class="{ 'warning-text': report.sampleSize < report.minSampleSize }">
            {{ report.sampleSize }}
          </strong>
        </div>
        <div class="summary-item">
          <span class="summary-label">最小样本量</span>
          <strong>{{ report.minSampleSize }}</strong>
        </div>
        <div class="summary-item">
          <span class="summary-label">噪声阈值</span>
          <strong>&lt; {{ (report.noiseThreshold * 100).toFixed(0) }} pp</strong>
        </div>
      </div>

      <el-alert
        v-for="warning in report.warnings"
        :key="warning"
        :title="warning"
        type="warning"
        :closable="false"
        show-icon
        class="report-warning"
      />

      <div class="section-block">
        <div class="section-heading">
          <h4>指标对比</h4>
          <span>单元格第二行为较基线差值；绿色改善、红色回归，pp 表示百分点</span>
        </div>
        <el-table :data="report.runs" border stripe class="metrics-table" max-height="520">
          <el-table-column label="运行" fixed="left" min-width="180">
            <template #default="{ row }">
              <div class="run-name">
                #{{ row.runId }} {{ row.name }}
                <el-tag v-if="row.runId === report.baselineRunId" size="small" type="success">基线</el-tag>
              </div>
              <div class="cell-note">样本 {{ row.sampleSize }} · {{ formatTime(row.createdAt) }}</div>
            </template>
          </el-table-column>
          <el-table-column label="策略 / 关键参数" fixed="left" min-width="210">
            <template #default="{ row }">
              <div class="config-tags">
                <el-tag size="small" effect="plain">{{ strategyLabel(row.configSnapshot.strategy) }}</el-tag>
                <el-tag size="small" :type="row.configSnapshot.enableRerank ? 'success' : 'info'" effect="plain">
                  {{ row.configSnapshot.enableRerank ? 'Rerank' : '无 Rerank' }}
                </el-tag>
              </div>
              <div v-if="row.rerankModel" class="model-name">{{ row.rerankModel }}</div>
              <div class="cell-note">
                TopK {{ row.configSnapshot.topK }} / TopN {{ row.configSnapshot.topN ?? '-' }} /
                精排候选 {{ row.configSnapshot.rerankMaxDocs ?? '-' }} /
                向量阈值 {{ row.configSnapshot.threshold ?? '-' }} /
                BM25 阈值 {{ row.configSnapshot.bm25Threshold ?? '-' }}
              </div>
            </template>
          </el-table-column>

          <el-table-column v-for="group in metricGroups" :key="group.label" :label="group.label">
            <el-table-column
              v-for="column in group.columns"
              :key="column.key"
              :label="column.label"
              min-width="122"
              align="center"
            >
              <template #default="{ row }">
                <div class="metric-current">{{ formatCurrent(metricOf(row, column.key)) }}</div>
                <div v-if="row.runId !== report.baselineRunId" class="metric-delta-row">
                  <span :class="deltaClass(metricOf(row, column.key))">
                    {{ formatDelta(metricOf(row, column.key)?.delta, metricOf(row, column.key)?.unit) }}
                  </span>
                  <el-tag v-if="metricOf(row, column.key)?.noisy" size="small" type="info" effect="plain">
                    {{ noiseLabel(metricOf(row, column.key)) }}
                  </el-tag>
                </div>
                <div v-else class="baseline-cell">基线值</div>
              </template>
            </el-table-column>
          </el-table-column>
        </el-table>
      </div>

      <div class="section-block">
        <div class="section-heading">
          <h4>边际贡献分析</h4>
          <span>只有单变量变化才允许关联归因；多变量或模型同时变化会明确标为不干净</span>
        </div>
        <el-table :data="report.transitions" border stripe>
          <el-table-column label="相邻运行" min-width="180">
            <template #default="{ row }">
              <div class="transition-runs">#{{ row.fromRunId }} → #{{ row.toRunId }}</div>
              <div class="cell-note">{{ row.fromRunName }} → {{ row.toRunName }}</div>
            </template>
          </el-table-column>
          <el-table-column label="配置变化" min-width="250">
            <template #default="{ row }">
              <div class="transition-description">{{ row.description }}</div>
              <div v-for="change in row.configChanges" :key="change.key" class="config-change">
                {{ change.label }}：{{ change.fromValue }} → {{ change.toValue }}
              </div>
              <div class="cell-note">指标口径：{{ levelLabel(row.metricLevel) }}</div>
            </template>
          </el-table-column>
          <el-table-column label="Hit@1" width="120" align="center">
            <template #default="{ row }">
              <span :class="deltaClassFor(row.metricDeltas['hitRate@1'], 'RATIO')">
                {{ formatDelta(row.metricDeltas['hitRate@1'], 'RATIO') }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="MRR" width="120" align="center">
            <template #default="{ row }">
              <span :class="deltaClassFor(row.metricDeltas.mrr, 'RATIO')">
                {{ formatDelta(row.metricDeltas.mrr, 'RATIO') }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="平均耗时" width="125" align="center">
            <template #default="{ row }">
              <span :class="deltaClassFor(row.metricDeltas.avgMs, 'MS')">
                {{ formatDelta(row.metricDeltas.avgMs, 'MS') }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="归因判断" min-width="280">
            <template #default="{ row }">
              <el-tag :type="row.clean ? 'success' : 'warning'" size="small" effect="light">
                {{ row.clean ? '单变量' : row.configChanges.length ? '多变量 / 不干净' : '重复运行' }}
              </el-tag>
              <div class="attribution-text">{{ row.attribution }}</div>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <div v-if="caseRun" class="section-block">
        <div class="section-heading case-heading">
          <div>
            <h4>逐 Case 下钻</h4>
            <span>相对基线的命中变化，最多展示改善与回归各 100 条</span>
          </div>
          <el-select v-model="caseRunId" class="case-run-select">
            <el-option
              v-for="run in comparableRuns"
              :key="run.runId"
              :label="`#${run.runId} ${run.name}`"
              :value="run.runId"
            />
          </el-select>
        </div>
        <template v-if="caseRun.caseDiff">
          <div class="case-diff-meta">
            <span class="diff-chip improved">改善 {{ caseRun.caseDiff.improved }}</span>
            <span class="diff-chip regressed">回归 {{ caseRun.caseDiff.regressed }}</span>
            <span class="diff-chip">持平 {{ caseRun.caseDiff.unchanged }}</span>
            <span class="diff-chip">新增 {{ caseRun.caseDiff.added }}</span>
            <span class="diff-chip">缺失 {{ caseRun.caseDiff.missing }}</span>
            <span class="cell-note">口径：{{ levelLabel(caseRun.caseDiff.metricLevel) }}</span>
          </div>
          <el-tabs v-model="caseTab" class="case-tabs">
            <el-tab-pane :label="`改善 Case (${caseRun.caseDiff.improved})`" name="improved">
              <el-table :data="caseRun.caseDiff.improvedCases" size="small" stripe max-height="360">
                <el-table-column prop="query" label="问题" min-width="300" />
                <el-table-column label="基线排名" width="120" align="center">
                  <template #default="{ row }">{{ row.baselineRank ?? '未命中' }}</template>
                </el-table-column>
                <el-table-column label="当前排名" width="120" align="center">
                  <template #default="{ row }"><span class="improved-text">{{ row.currentRank ?? '未命中' }}</span></template>
                </el-table-column>
              </el-table>
            </el-tab-pane>
            <el-tab-pane :label="`回归 Case (${caseRun.caseDiff.regressed})`" name="regressed">
              <el-table :data="caseRun.caseDiff.regressedCases" size="small" stripe max-height="360">
                <el-table-column prop="query" label="问题" min-width="300" />
                <el-table-column label="基线排名" width="120" align="center">
                  <template #default="{ row }">{{ row.baselineRank ?? '未命中' }}</template>
                </el-table-column>
                <el-table-column label="当前排名" width="120" align="center">
                  <template #default="{ row }"><span class="regressed-text">{{ row.currentRank ?? '未命中' }}</span></template>
                </el-table-column>
              </el-table>
            </el-tab-pane>
          </el-tabs>
        </template>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { evalApi } from '@/api/evaluation'
import type {
  EvalAblationMetricValue,
  EvalAblationRunVO,
  EvalAblationVO
} from '@/types/evaluation'

const props = defineProps<{ runIds: number[] }>()

const report = ref<EvalAblationVO | null>(null)
const loading = ref(false)
const baselineRunId = ref<number | null>(null)
const caseRunId = ref<number | null>(null)
const caseTab = ref<'improved' | 'regressed'>('regressed')

const metricGroups = [
  {
    label: '切片级',
    columns: [
      { key: 'chunkHitRate@1', label: 'Hit@1' },
      { key: 'chunkHitRate@3', label: 'Hit@3' },
      { key: 'chunkHitRate@5', label: 'Hit@5' },
      { key: 'chunkMrr', label: 'MRR' },
      { key: 'chunkNdcg@10', label: 'NDCG@10' }
    ]
  },
  {
    label: '内容级',
    columns: [
      { key: 'contentHitRate@1', label: 'Hit@1' },
      { key: 'contentHitRate@3', label: 'Hit@3' },
      { key: 'contentHitRate@5', label: 'Hit@5' },
      { key: 'contentMrr', label: 'MRR' },
      { key: 'contentNdcg@10', label: 'NDCG@10' }
    ]
  },
  {
    label: '耗时',
    columns: [
      { key: 'avgMs', label: '平均' },
      { key: 'p50Ms', label: 'P50' },
      { key: 'p95Ms', label: 'P95' }
    ]
  }
]

const comparableRuns = computed(() =>
  report.value?.runs.filter((run) => run.runId !== report.value?.baselineRunId) ?? []
)
const caseRun = computed(() =>
  report.value?.runs.find((run) => run.runId === caseRunId.value) ?? null
)

watch(
  () => props.runIds.join(','),
  () => {
    baselineRunId.value = [...props.runIds].sort((a, b) => a - b)[0] ?? null
    void loadReport()
  },
  { immediate: true }
)

async function loadReport() {
  if (!baselineRunId.value || props.runIds.length < 2) return
  loading.value = true
  try {
    report.value = await evalApi.compareAblation(props.runIds, baselineRunId.value)
    caseRunId.value = comparableRuns.value[0]?.runId ?? null
    caseTab.value = 'regressed'
  } finally {
    loading.value = false
  }
}

function metricOf(run: EvalAblationRunVO, key: string): EvalAblationMetricValue | undefined {
  return run.metrics[key]
}

function formatCurrent(metric?: EvalAblationMetricValue) {
  if (metric?.current == null) return '-'
  return metric.unit === 'MS' ? `${Math.round(metric.current)} ms` : `${(metric.current * 100).toFixed(2)}%`
}

function formatDelta(delta?: number | null, unit: 'RATIO' | 'MS' = 'RATIO') {
  if (delta == null) return '-'
  const sign = delta > 0 ? '+' : ''
  return unit === 'MS' ? `${sign}${Math.round(delta)} ms` : `${sign}${(delta * 100).toFixed(2)} pp`
}

function deltaClass(metric?: EvalAblationMetricValue) {
  return deltaClassFor(metric?.delta, metric?.unit ?? 'RATIO')
}

function deltaClassFor(delta?: number | null, unit: 'RATIO' | 'MS' = 'RATIO') {
  if (delta == null || delta === 0) return ''
  const improved = unit === 'MS' ? delta < 0 : delta > 0
  return improved ? 'improved-text' : 'regressed-text'
}

function noiseLabel(metric?: EvalAblationMetricValue) {
  if (!metric?.noisy) return ''
  if (metric.unit === 'RATIO' && metric.delta != null && report.value
    && Math.abs(metric.delta) < report.value.noiseThreshold) {
    return '持平/噪声'
  }
  return '可能噪声'
}

function strategyLabel(strategy: string) {
  if (strategy === 'vector') return '向量'
  if (strategy === 'bm25') return 'BM25'
  return strategy === 'hybrid' ? '混合' : strategy
}

function levelLabel(level: string) {
  if (level === 'CONTENT') return '内容级'
  return level === 'CHUNK' ? '切片级' : '文档级'
}

function formatTime(value: string) {
  return value ? value.replace('T', ' ').slice(0, 16) : '-'
}
</script>

<style scoped lang="scss">
.ablation-panel {
  min-height: 240px;
  color: #334155;
}

.report-head,
.section-heading,
.case-heading,
.report-actions,
.config-tags,
.case-diff-meta {
  display: flex;
  align-items: center;
}

.report-head {
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.report-title {
  margin: 0 0 4px;
  font-size: 18px;
  color: #0f172a;
}

.report-subtitle,
.section-heading span {
  margin: 0;
  color: #94a3b8;
  font-size: 12px;
}

.report-actions {
  gap: 8px;
}

.baseline-label {
  color: #64748b;
  font-size: 13px;
}

.baseline-select {
  width: 280px;
}

.summary-strip {
  display: flex;
  gap: 12px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}

.summary-item {
  min-width: 130px;
  padding: 10px 14px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: #f8fafc;
}

.summary-label {
  display: block;
  margin-bottom: 4px;
  color: #64748b;
  font-size: 12px;
}

.report-warning {
  margin-bottom: 8px;
}

.section-block {
  margin-top: 20px;
}

.section-heading {
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}

.section-heading h4 {
  margin: 0;
  color: #0f172a;
  font-size: 15px;
}

.metrics-table {
  width: 100%;
}

.run-name,
.transition-runs,
.transition-description {
  color: #0f172a;
  font-weight: 600;
}

.run-name {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.config-tags {
  gap: 6px;
  margin-bottom: 4px;
}

.model-name {
  margin-bottom: 4px;
  color: #7c3aed;
  font-size: 12px;
  word-break: break-all;
}

.cell-note {
  margin-top: 4px;
  color: #94a3b8;
  font-size: 11px;
  line-height: 1.5;
}

.metric-current {
  color: #0f172a;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
}

.metric-delta-row {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 4px;
  margin-top: 4px;
  font-size: 11px;
  flex-wrap: wrap;
}

.baseline-cell {
  margin-top: 4px;
  color: #94a3b8;
  font-size: 11px;
}

.improved-text {
  color: #16a34a;
}

.regressed-text {
  color: #dc2626;
}

.warning-text {
  color: #d97706;
}

.config-change,
.attribution-text {
  margin-top: 4px;
  color: #64748b;
  font-size: 12px;
  line-height: 1.5;
}

.case-run-select {
  width: 280px;
}

.case-diff-meta {
  gap: 8px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}

.diff-chip {
  padding: 2px 10px;
  border-radius: 999px;
  background: #f1f5f9;
  color: #475569;
  font-size: 12px;
}

.diff-chip.improved {
  background: #ecfdf5;
  color: #047857;
}

.diff-chip.regressed {
  background: #fef2f2;
  color: #b91c1c;
}

.case-tabs {
  margin-top: 4px;
}
</style>
