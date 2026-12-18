<template>
  <div class="dashboard" v-loading="loading">
    <header class="dash-header">
      <div class="dash-title">
        <h1>系统看板</h1>
        <p>Token 消耗总览 · 数据来源 token_usage_log</p>
      </div>
      <div class="dash-actions">
        <el-radio-group v-model="days" size="small" @change="() => load()">
          <el-radio-button :label="1">今日</el-radio-button>
          <el-radio-button :label="7">近 7 天</el-radio-button>
          <el-radio-button :label="30">近 30 天</el-radio-button>
          <el-radio-button :label="90">近 90 天</el-radio-button>
        </el-radio-group>
        <el-button size="small" :loading="loading" @click="load">
          <el-icon><RefreshRight /></el-icon>
          <span>刷新</span>
        </el-button>
      </div>
    </header>

    <!-- 统计口径提示：常驻占位，避免切换区间时出现/消失导致下方内容上下跳 -->
    <div class="dash-banner" :class="{ 'is-warn': showWarning }">
      <el-icon class="banner-icon">
        <WarningFilled v-if="showWarning" />
        <InfoFilled v-else />
      </el-icon>
      <span class="banner-text">
        <template v-if="showWarning">
          当前有 {{ percent(summary.estimatedRatio) }} 的调用未拿到模型返回的真实 usage，这些记录按字符数估算，与账单可能存在偏差，请检查供应商是否回传 usage。
        </template>
        <template v-else>
          统计口径：「云端计费」仅统计外部供应商（如 DashScope），本地 Ollama / ONNX 推理不计入成本。
        </template>
      </span>
    </div>

    <!-- 指标卡 -->
    <section class="stat-grid">
      <div class="stat-card">
        <div class="stat-label">云端计费 Token</div>
        <div class="stat-value">{{ formatTokens(summary.cloudTokens) }}</div>
        <div class="stat-foot">对账口径 · 不含本地推理</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">全部 Token</div>
        <div class="stat-value">{{ formatTokens(summary.allTokens) }}</div>
        <div class="stat-foot">含本地 Ollama / ONNX 推理</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">调用次数</div>
        <div class="stat-value">{{ summary.calls.toLocaleString() }}</div>
        <div class="stat-foot">问答 / 精排 / 改写合计</div>
      </div>
      <div class="stat-card" :class="{ 'is-warn': summary.estimatedRatio > 0.2 }">
        <div class="stat-label">估算占比</div>
        <div class="stat-value">{{ percent(summary.estimatedRatio) }}</div>
        <div class="stat-foot">越低说明统计越可信</div>
      </div>
    </section>

    <!-- 首次加载占位：stats 未就绪时不渲染内容块，避免挂载瞬间闪出图表 -->
    <el-skeleton v-if="!stats" class="dash-skeleton" :rows="6" animated />

    <!-- 空态只看数据本身，不看 loading：否则每次切换区间/刷新都会卸载整个内容块再挂回 -->
    <el-empty
      v-else-if="summary.calls === 0"
      description="暂无消耗数据，先执行一次问答或精排后再回来查看"
    />

    <template v-else>
      <!-- 趋势 + 业务占比 -->
      <section class="chart-row">
        <div class="panel trend-panel">
          <div class="panel-head">
            <span class="panel-title">每日消耗趋势</span>
            <span class="panel-sub">{{ stats?.startDate }} ~ {{ stats?.endDate }}</span>
          </div>
          <svg class="trend-svg" :viewBox="`0 0 ${CHART_W} ${CHART_H}`" preserveAspectRatio="xMidYMid meet">
            <g class="grid">
              <line
                v-for="tick in yTicks"
                :key="`grid-${tick.value}`"
                :x1="PAD_L"
                :x2="CHART_W - PAD_R"
                :y1="tick.y"
                :y2="tick.y"
              />
            </g>
            <g class="axis-label">
              <text
                v-for="tick in yTicks"
                :key="`y-${tick.value}`"
                :x="PAD_L - 10"
                :y="tick.y + 4"
                text-anchor="end"
              >
                {{ formatShort(tick.value) }}
              </text>
            </g>
            <g class="bars">
              <rect
                v-for="bar in bars"
                :key="`bar-${bar.statDate}`"
                :x="bar.x"
                :y="bar.y"
                :width="bar.w"
                :height="bar.h"
                rx="2"
              >
                <title>{{ bar.statDate }}：{{ formatTokens(bar.totalTokens) }} tokens · {{ bar.calls }} 次</title>
              </rect>
            </g>
            <g class="axis-label">
              <text
                v-for="label in xLabels"
                :key="`x-${label.text}`"
                :x="label.x"
                :y="CHART_H - 10"
                text-anchor="middle"
              >
                {{ label.text }}
              </text>
            </g>
          </svg>
        </div>

        <div class="panel biz-panel">
          <div class="panel-head">
            <span class="panel-title">业务占比</span>
            <span class="panel-sub">{{ rangeLabel }}</span>
          </div>
          <div v-if="bizTotal === 0" class="panel-empty">暂无数据</div>
          <template v-else>
            <div class="donut-wrap">
              <svg class="donut-svg" viewBox="0 0 160 160">
                <circle class="donut-track" cx="80" cy="80" :r="DONUT_R" />
                <g transform="rotate(-90 80 80)">
                  <circle
                    v-for="seg in donutSegments"
                    :key="seg.bizType"
                    class="donut-seg"
                    cx="80"
                    cy="80"
                    :r="DONUT_R"
                    :stroke="seg.color"
                    :stroke-dasharray="`${seg.len} ${DONUT_C - seg.len}`"
                    :stroke-dashoffset="seg.offset"
                  >
                    <title>{{ seg.label }}：{{ formatTokens(seg.value) }} tokens · {{ seg.percent }}%</title>
                  </circle>
                </g>
              </svg>
              <div class="donut-center">
                <div class="donut-center-value">{{ formatTokens(bizTotal) }}</div>
                <div class="donut-center-label">Token 总计</div>
              </div>
            </div>
            <div class="donut-legend">
              <div v-for="seg in donutSegments" :key="seg.bizType" class="legend-item">
                <i class="legend-dot" :style="{ background: seg.color }"></i>
                <div class="legend-main">
                  <span class="legend-name">{{ seg.label }}</span>
                  <span class="legend-sub">{{ seg.calls.toLocaleString() }} 次</span>
                </div>
                <span class="legend-value">{{ formatTokens(seg.value) }}</span>
                <span class="legend-percent">{{ seg.percent }}%</span>
              </div>
            </div>
          </template>
        </div>
      </section>

      <!-- 供应商 -->
      <section class="panel provider-panel">
        <div class="panel-head">
          <span class="panel-title">按供应商</span>
        </div>
        <div v-if="stats?.byProvider.length === 0" class="panel-empty">暂无数据</div>
        <div v-for="row in stats?.byProvider ?? []" :key="row.provider" class="provider-item">
          <span class="provider-name">{{ providerLabel(row.provider) }}</span>
          <div class="provider-track">
            <div class="provider-fill" :style="{ width: share(row.totalTokens) }"></div>
          </div>
          <span class="provider-value">{{ formatTokens(row.totalTokens) }}</span>
          <span class="provider-calls">{{ row.calls.toLocaleString() }} 次</span>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import dayjs from 'dayjs'
import { RefreshRight, WarningFilled, InfoFilled } from '@element-plus/icons-vue'
import { dashboardApi } from '@/api/dashboard'
import type { TokenUsageStats } from '@/types/dashboard'

const loading = ref(false)
const days = ref(7)
const stats = ref<TokenUsageStats | null>(null)

const summary = computed(() => stats.value?.summary ?? {
  cloudTokens: 0,
  allTokens: 0,
  calls: 0,
  estimatedCalls: 0,
  estimatedRatio: 0
})

/** 估算占比超阈值时提示条切换为告警样式；常驻占位，不引发重排 */
const showWarning = computed(() => !!stats.value && stats.value.summary.estimatedRatio > 0.2)

/** 当前统计区间文案：今日 / 近 N 天，避免把区间合计误读为当日用量 */
const rangeLabel = computed(() => (days.value === 1 ? '今日' : `近 ${days.value} 天`))

const daily = computed(() => stats.value?.daily ?? [])

// ---------- 业务占比环形图（纯 SVG，不引入图表库） ----------
const DONUT_R = 58
const DONUT_C = 2 * Math.PI * DONUT_R

const bizTotal = computed(() =>
  (stats.value?.byBiz ?? []).reduce((sum, row) => sum + row.totalTokens, 0)
)

const donutSegments = computed(() => {
  const total = bizTotal.value
  if (total <= 0) {
    return []
  }
  let acc = 0
  return [...(stats.value?.byBiz ?? [])]
    .sort((a, b) => b.totalTokens - a.totalTokens)
    .map((row) => {
      const ratio = row.totalTokens / total
      const len = ratio * DONUT_C
      const seg = {
        bizType: row.bizType,
        label: bizLabel(row.bizType),
        color: bizColor(row.bizType),
        value: row.totalTokens,
        calls: row.calls,
        percent: (ratio * 100).toFixed(1),
        len,
        offset: -acc
      }
      acc += len
      return seg
    })
})

// ---------- 折线/柱状图几何（纯 SVG，不引入图表库） ----------
const CHART_W = 1000
const CHART_H = 260
const PAD_L = 64
const PAD_R = 16
const PAD_T = 16
const PAD_B = 34
const plotW = CHART_W - PAD_L - PAD_R
const plotH = CHART_H - PAD_T - PAD_B

const maxValue = computed(() => Math.max(1, ...daily.value.map((d) => d.totalTokens)))
const barW = computed(() => plotW / Math.max(1, daily.value.length))

const bars = computed(() => {
  const gap = Math.max(1, Math.min(6, barW.value * 0.25))
  const width = Math.max(1, barW.value - gap)
  return daily.value.map((d, i) => {
    const h = (d.totalTokens / maxValue.value) * plotH
    return {
      statDate: d.statDate,
      totalTokens: d.totalTokens,
      calls: d.calls,
      x: PAD_L + i * barW.value + gap / 2,
      y: PAD_T + plotH - h,
      w: width,
      h: Math.max(d.totalTokens > 0 ? 2 : 0, h)
    }
  })
})

const yTicks = computed(() => {
  const max = maxValue.value
  return [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    y: PAD_T + plotH * (1 - ratio),
    value: Math.round(max * ratio)
  }))
})

const xLabels = computed(() => {
  const total = daily.value.length
  if (total === 0) {
    return []
  }
  const step = Math.max(1, Math.ceil(total / 8))
  return daily.value
    .map((d, i) => ({
      text: dayjs(d.statDate).format('MM-DD'),
      x: PAD_L + i * barW.value + barW.value / 2,
      show: i % step === 0 || i === total - 1
    }))
    .filter((item) => item.show)
})

// ---------- 格式化 ----------
const formatTokens = (value: number): string => {
  if (value >= 100000000) {
    return `${(value / 100000000).toFixed(2)} 亿`
  }
  if (value >= 10000) {
    return `${(value / 10000).toFixed(1)} 万`
  }
  return value.toLocaleString()
}

/** 坐标轴上的紧凑刻度：不带单位后缀，避免拥挤 */
const formatShort = (value: number): string => {
  if (value >= 100000000) {
    return `${(value / 100000000).toFixed(1)}亿`
  }
  if (value >= 10000) {
    return `${(value / 10000).toFixed(0)}万`
  }
  return `${value}`
}

const percent = (ratio: number): string => `${(ratio * 100).toFixed(1)}%`

/** 占最大项的比例，用于条形宽度（保证视觉可读） */
const share = (value: number): string => {
  const max = Math.max(
    summary.value.allTokens,
    ...(stats.value?.byBiz ?? []).map((r) => r.totalTokens),
    ...(stats.value?.byProvider ?? []).map((r) => r.totalTokens),
    1
  )
  return `${Math.max(2, (value / max) * 100)}%`
}

const BIZ_LABELS: Record<string, string> = {
  CHAT: '智能问答',
  RERANK: '精排',
  REWRITE: '查询改写',
  EVAL_GEN: '评测生成'
}

const BIZ_COLORS: Record<string, string> = {
  CHAT: '#409eff',
  RERANK: '#e6a23c',
  REWRITE: '#67c23a',
  EVAL_GEN: '#9254de'
}

const bizLabel = (bizType: string): string => BIZ_LABELS[bizType] ?? bizType
const bizColor = (bizType: string): string => BIZ_COLORS[bizType] ?? '#909399'

const PROVIDER_LABELS: Record<string, string> = {
  DASHSCOPE: 'DashScope（阿里云）',
  OPENAI_COMPAT: 'OpenAI 兼容',
  OLLAMA: 'Ollama（本地）',
  ONNX: 'ONNX（本地）',
  BOOTSTRAP: 'yml 兜底配置'
}

const providerLabel = (provider: string): string => PROVIDER_LABELS[provider] ?? provider

// ---------- 数据加载 ----------
const load = async () => {
  loading.value = true
  try {
    stats.value = await dashboardApi.getTokenUsage(days.value)
  } catch {
    // 拦截器已提示错误，这里保持上次数据
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<style scoped lang="scss">
.dashboard {
  /* 外层 SidebarLayout .main-content 已提供 20px/24px 内边距与页面底色 */
  display: flex;
  flex-direction: column;
}

.dash-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 18px;

  .dash-title {
    h1 {
      margin: 0;
      font-size: 20px;
      font-weight: 600;
      color: #1e293b;
    }
    p {
      margin: 4px 0 0;
      font-size: 13px;
      color: #94a3b8;
    }
  }

  .dash-actions {
    display: flex;
    align-items: center;
    gap: 12px;
  }
}

.dash-skeleton {
  padding: 18px 20px;
  border-radius: 10px;
  background: #fff;
  border: 1px solid #e8edf3;
}

.dash-banner {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 16px;
  padding: 10px 14px;
  /* 预留固定高度：告警态与常态文案行数可能不同，用最小高度防止内容上下跳 */
  min-height: 42px;
  border-radius: 8px;
  border: 1px solid #e8edf3;
  background: #f8fafc;
  color: #64748b;
  font-size: 13px;
  line-height: 1.6;
  transition: background 0.25s ease, border-color 0.25s ease, color 0.25s ease;

  &.is-warn {
    border-color: #fde2b3;
    background: #fdf6ec;
    color: #b88230;
  }

  .banner-icon {
    margin-top: 3px;
    font-size: 15px;
    flex: none;
  }
  .banner-text {
    flex: 1;
  }
}

.stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 14px;
  margin-bottom: 16px;
}

.stat-card {
  padding: 18px 20px;
  border-radius: 10px;
  background: #fff;
  border: 1px solid #e8edf3;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);

  &.is-warn .stat-value {
    color: #e6a23c;
  }

  .stat-label {
    font-size: 13px;
    color: #64748b;
    margin-bottom: 8px;
  }
  .stat-value {
    font-size: 26px;
    font-weight: 600;
    color: #1e293b;
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
  }
  .stat-foot {
    margin-top: 6px;
    font-size: 12px;
    color: #94a3b8;
  }
}

.chart-row {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);
  gap: 14px;
  margin-bottom: 16px;

  @media (max-width: 1100px) {
    grid-template-columns: minmax(0, 1fr);
  }
}

.panel {
  padding: 18px 20px;
  border-radius: 10px;
  background: #fff;
  border: 1px solid #e8edf3;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}

.panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 12px;

  .panel-title {
    font-size: 14px;
    font-weight: 600;
    color: #1e293b;
  }
  .panel-sub {
    font-size: 12px;
    color: #94a3b8;
  }
}

.panel-empty {
  padding: 24px 0;
  text-align: center;
  font-size: 13px;
  color: #94a3b8;
}

.trend-svg {
  width: 100%;
  height: 260px;
  display: block;

  .grid line {
    stroke: #eef2f7;
    stroke-width: 1;
  }
  .axis-label text {
    font-size: 11px;
    fill: #94a3b8;
  }
  .bars rect {
    fill: #409eff;
    opacity: 0.85;

    &:hover {
      opacity: 1;
    }
  }
}

.donut-wrap {
  position: relative;
  width: 160px;
  height: 160px;
  margin: 4px auto 14px;
}

.donut-svg {
  width: 100%;
  height: 100%;
  display: block;
}

.donut-track {
  fill: none;
  stroke: #f1f5f9;
  stroke-width: 22;
}

.donut-seg {
  fill: none;
  stroke-width: 22;
  stroke-linecap: butt;
  transition:
    stroke-dasharray 0.4s ease,
    stroke-dashoffset 0.4s ease,
    opacity 0.2s ease;

  &:hover {
    opacity: 0.8;
  }
}

.donut-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;

  .donut-center-value {
    font-size: 18px;
    font-weight: 600;
    color: #1e293b;
    font-variant-numeric: tabular-nums;
  }
  .donut-center-label {
    margin-top: 2px;
    font-size: 11px;
    color: #94a3b8;
  }
}

.donut-legend {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.legend-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex: none;
}

.legend-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  line-height: 1.3;

  .legend-name {
    color: #475569;
  }
  .legend-sub {
    font-size: 11px;
    color: #94a3b8;
  }
}

.legend-value {
  color: #1e293b;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.legend-percent {
  width: 44px;
  text-align: right;
  color: #64748b;
  font-variant-numeric: tabular-nums;
}

.provider-panel {
  .provider-item {
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 13px;

    & + .provider-item {
      margin-top: 12px;
    }
  }
  .provider-name {
    width: 150px;
    flex: none;
    color: #475569;
  }
  .provider-track {
    flex: 1;
    height: 8px;
    border-radius: 4px;
    background: #f1f5f9;
    overflow: hidden;
  }
  .provider-fill {
    height: 100%;
    border-radius: 4px;
    background: #94a3b8;
    transition: width 0.3s ease;
  }
  .provider-value {
    width: 86px;
    text-align: right;
    color: #1e293b;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .provider-calls {
    width: 76px;
    text-align: right;
    color: #94a3b8;
    font-size: 12px;
  }
}
</style>
