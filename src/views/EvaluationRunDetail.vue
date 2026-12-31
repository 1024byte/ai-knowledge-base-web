<template>
  <div class="eval-run-detail">
    <!-- 顶部 -->
    <div class="run-header">
      <div class="run-header-left">
        <el-button text @click="$router.back()" class="back-btn">
          <el-icon><ArrowLeft /></el-icon>
          <span>返回</span>
        </el-button>
        <div class="run-title-block">
          <div class="run-title-row">
            <el-tag :type="stateTagType(run.state)" effect="light" size="large">
              {{ stateLabel(run.state) }}
            </el-tag>
            <h2 class="run-title">{{ run.name }}</h2>
          </div>
          <div class="run-meta">
            <span>评测集：{{ run.datasetName }}</span>
            <span class="dot">·</span>
            <span>知识库：{{ run.kbName }}</span>
            <span class="dot">·</span>
            <span>创建人：{{ run.createdBy ?? '-' }}</span>
            <span class="dot">·</span>
            <span>开始：{{ formatTime(run.startedAt ?? run.createdAt) }}</span>
            <span v-if="run.finishedAt" class="dot">·</span>
            <span v-if="run.finishedAt">结束：{{ formatTime(run.finishedAt) }}</span>
          </div>
        </div>
      </div>
      <div class="run-header-right">
        <el-button @click="metricHelpVisible = true">
          <el-icon><QuestionFilled /></el-icon>
          <span>指标说明</span>
        </el-button>
        <el-button @click="caseDialogVisible = true">
          <el-icon><Tickets /></el-icon>
          <span>Case 明细</span>
        </el-button>
        <el-dropdown @command="handleExport">
          <el-button>
            <el-icon><Download /></el-icon>
            <span>导出报告</span>
          </el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="json">导出 JSON</el-dropdown-item>
              <el-dropdown-item command="csv">导出 CSV</el-dropdown-item>
              <el-dropdown-item command="review" divided>导出评分底稿（Top5）</el-dropdown-item>
              <el-dropdown-item command="review10">导出评分底稿（Top10 · 多跳/对比）</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <el-button @click="showSnapshot = !showSnapshot">
          <el-icon><InfoFilled /></el-icon>
          <span>{{ showSnapshot ? '隐藏' : '查看' }}配置快照</span>
        </el-button>
        <el-button
          v-if="run.state === 'RUNNING'"
          type="warning"
          plain
          @click="cancelRun"
        >
          <el-icon><VideoPause /></el-icon>
          <span>取消运行</span>
        </el-button>
      </div>
    </div>

    <!-- 指标说明：口径与后端 EvalMetricsCalculator 保持一致 -->
    <el-dialog v-model="metricHelpVisible" title="指标计算方式" width="760px" append-to-body>
      <div class="metric-help">
        <div v-for="group in METRIC_HELP_GROUPS" :key="group.title" class="metric-help-group">
          <div class="metric-help-group-head">
            <span class="metric-help-group-title">{{ group.title }}</span>
            <span v-if="group.desc" class="metric-help-group-desc">{{ group.desc }}</span>
          </div>
          <div v-for="item in group.items" :key="item.name" class="metric-help-item">
            <div class="metric-help-name">
              <span class="metric-help-name-text">{{ item.name }}</span>
              <span v-if="item.en" class="metric-help-en">{{ item.en }}</span>
            </div>
            <div class="metric-help-calc">{{ item.calc }}</div>
            <div v-if="item.note" class="metric-help-note">{{ item.note }}</div>
          </div>
        </div>
      </div>
    </el-dialog>

    <!-- 运行中进度条 -->
    <el-progress
      v-if="run.state === 'RUNNING'"
      :percentage="progressPercent"
      :stroke-width="4"
      :show-text="false"
      class="progress-bar"
    />

    <!-- 配置快照 -->
    <el-collapse v-if="showSnapshot" class="snapshot-collapse">
      <el-collapse-item title="配置与参数快照（不可修改，用于保证可复现）" :name="'main'">
        <div class="snapshot-block">
          <h4>config_snapshot（检索配置）</h4>
          <pre>{{ pretty(run.configSnapshot) }}</pre>
        </div>
        <div class="snapshot-block">
          <h4>param_snapshot（运行时生效参数）</h4>
          <pre>{{ pretty(run.paramSnapshot) }}</pre>
        </div>
      </el-collapse-item>
    </el-collapse>

    <!-- 汇总指标卡片 -->
    <template v-if="run.metricsSummary">
      <div v-if="metricLevel !== 'DOCUMENT'" class="granularity-note">
        <el-tag :type="metricLevel === 'CONTENT' ? 'warning' : 'success'" effect="plain" size="small">
          {{ metricLevelLabel }}主口径
        </el-tag>
        <span v-if="metricLevel === 'CONTENT'">
          多标签 + 子串匹配（允许命中重叠副本）：已标注证据切片
          {{ run.metricsSummary.chunkAnnotatedCount }} 个 Case，其余
          {{ run.metricsSummary.documentLevelCount ?? 0 }} 个按文档级统计；
          切片级精确匹配与文档级结果见下方「口径诊断」。
        </span>
        <span v-else>
          已标注证据切片 {{ run.metricsSummary.chunkAnnotatedCount }} 个 Case，
          其余 {{ run.metricsSummary.documentLevelCount ?? 0 }} 个按文档级统计；
          文档级对照见下方「口径诊断」。
        </span>
      </div>
      <el-row :gutter="16" class="metrics-grid">
        <el-col :xs="12" :sm="6">
          <div class="metric-card metric-card--primary">
            <el-tooltip :content="metricTip('hitRateAt5')" placement="top">
              <div class="metric-label is-tip">Hit Rate@5</div>
            </el-tooltip>
            <div class="metric-value-big">{{ formatPercent(primaryHitRate['5']) }}</div>
            <div class="metric-sub">
              {{ metricLevelLabel }} · Top-5 命中占比
              <template v-if="metricLevel !== 'DOCUMENT'">
                （文档级 {{ formatPercent(run.metricsSummary.hitRate['5']) }}）
              </template>
            </div>
          </div>
        </el-col>
        <el-col :xs="12" :sm="6">
          <div class="metric-card">
            <el-tooltip :content="metricTip('mrr')" placement="top">
              <div class="metric-label is-tip">MRR</div>
            </el-tooltip>
            <div class="metric-value-big">{{ primaryMrr.toFixed(2) }}</div>
            <div class="metric-sub">{{ metricLevelLabel }} · 平均倒数排名</div>
          </div>
        </el-col>
        <el-col :xs="12" :sm="6">
          <div class="metric-card">
            <el-tooltip :content="metricTip('ndcgAt10')" placement="top">
              <div class="metric-label is-tip">NDCG@10</div>
            </el-tooltip>
            <div class="metric-value-big">{{ (primaryNdcg['10'] ?? 0).toFixed(2) }}</div>
            <div class="metric-sub">{{ metricLevelLabel }} · 归一化折损累计增益</div>
          </div>
        </el-col>
        <el-col :xs="12" :sm="6">
          <div class="metric-card">
            <el-tooltip :content="metricTip('hitRateAt10')" placement="top">
              <div class="metric-label is-tip">Hit Rate@10</div>
            </el-tooltip>
            <div class="metric-value-big">{{ formatPercent(primaryHitRate['10']) }}</div>
            <div class="metric-sub">
              {{ metricLevelLabel }} · Top-10 命中占比
              <template v-if="metricLevel !== 'DOCUMENT'">
                （文档级 {{ formatPercent(run.metricsSummary.hitRate['10']) }}）
              </template>
            </div>
          </div>
        </el-col>

        <el-col :xs="12" :sm="4">
          <div class="metric-card metric-card--stats">
            <el-tooltip :content="metricTip('avgMs')" placement="top">
              <div class="metric-label is-tip">平均耗时</div>
            </el-tooltip>
            <div class="metric-value-median">{{ run.metricsSummary.avgMs }} ms</div>
          </div>
        </el-col>
        <el-col :xs="12" :sm="4">
          <div class="metric-card metric-card--stats">
            <el-tooltip :content="metricTip('p50Ms')" placement="top">
              <div class="metric-label is-tip">P50 耗时</div>
            </el-tooltip>
            <div class="metric-value-median">{{ run.metricsSummary.p50Ms }} ms</div>
          </div>
        </el-col>
        <el-col :xs="12" :sm="4">
          <div class="metric-card metric-card--stats">
            <el-tooltip :content="metricTip('p95Ms')" placement="top">
              <div class="metric-label is-tip">P95 耗时</div>
            </el-tooltip>
            <div class="metric-value-median">{{ run.metricsSummary.p95Ms }} ms</div>
          </div>
        </el-col>
        <el-col :xs="12" :sm="4">
          <div class="metric-card metric-card--stats">
            <div class="metric-label">成功 Case</div>
            <div class="metric-value-median good">{{ run.metricsSummary.successCount }}</div>
          </div>
        </el-col>
        <el-col :xs="12" :sm="4">
          <div class="metric-card metric-card--stats">
            <div class="metric-label">失败 Case</div>
            <div class="metric-value-median" :class="run.metricsSummary.failedCount > 0 ? 'bad' : ''">
              {{ run.metricsSummary.failedCount }}
            </div>
          </div>
        </el-col>
        <el-col v-if="run.metricsSummary.refusalAccuracy != null" :xs="12" :sm="4">
          <div class="metric-card metric-card--stats">
            <el-tooltip :content="metricTip('refusalAccuracy')" placement="top">
              <div class="metric-label is-tip">拒答准确率</div>
            </el-tooltip>
            <div class="metric-value-median">{{ formatPercent(run.metricsSummary.refusalAccuracy) }}</div>
            <div class="metric-sub">
              {{ run.metricsSummary.negativeRefusedCount ?? 0 }}/{{ run.metricsSummary.negativeCaseCount ?? 0 }} 负样本
            </div>
          </div>
        </el-col>
        <el-col v-if="run.metricsSummary.falseRefusalRate != null" :xs="12" :sm="4">
          <div class="metric-card metric-card--stats">
            <el-tooltip :content="metricTip('falseRefusalRate')" placement="top">
              <div class="metric-label is-tip">误拒率</div>
            </el-tooltip>
            <div class="metric-value-median" :class="(run.metricsSummary.falseRefusalCount ?? 0) > 0 ? 'bad' : ''">
              {{ formatPercent(run.metricsSummary.falseRefusalRate) }}
            </div>
            <div class="metric-sub">{{ run.metricsSummary.falseRefusalCount ?? 0 }} 个正样本被拒答</div>
          </div>
        </el-col>
      </el-row>

      <!-- 题型分项：同一运行内按题型拆分文档级指标 -->
      <section v-if="caseTypeRows.length" class="section-card">
        <h3 class="section-title">题型分项</h3>
        <p class="section-note">
          按题型分别统计文档级指标；未设置题型的 Case 归入「未分类」。负样本只计入拒答统计，不出现在此表。
        </p>
        <el-table :data="caseTypeRows" stripe size="default" class="k-table">
          <el-table-column prop="label" label="题型" min-width="160" />
          <el-table-column prop="count" label="Case 数" width="100" align="center" />
          <el-table-column label="Hit@5" width="100" align="center">
            <template #default="{ row }">{{ formatPercent(row.hit5) }}</template>
          </el-table-column>
          <el-table-column label="Recall@5" width="110" align="center">
            <template #default="{ row }">{{ formatPercent(row.recall5) }}</template>
          </el-table-column>
          <el-table-column label="MRR" width="90" align="center">
            <template #default="{ row }">{{ row.mrr == null ? '-' : row.mrr.toFixed(2) }}</template>
          </el-table-column>
          <el-table-column label="NDCG@10" width="110" align="center">
            <template #default="{ row }">{{ row.ndcg10 == null ? '-' : row.ndcg10.toFixed(2) }}</template>
          </el-table-column>
          <el-table-column label="平均耗时" width="120" align="center">
            <template #default="{ row }">{{ row.avgMs == null ? '-' : row.avgMs + ' ms' }}</template>
          </el-table-column>
        </el-table>
      </section>

      <!-- 语义评分（RAGAS）：独立观察指标，不参与加权总分 -->
      <section class="section-card semantic-section">
        <div class="semantic-heading">
          <div class="rewrite-analysis-heading">
            <h3 class="section-title">语义评分（RAGAS）</h3>
            <span class="section-note">独立观察指标，不参与整体结论；判官版本变化后分数不可比</span>
          </div>
          <div class="semantic-actions">
            <el-tag v-if="semantic.state !== 'NONE'" size="small" :type="semanticTagType">
              {{ semanticStateLabel }}
            </el-tag>
            <el-button
              v-if="canRunSemantic"
              type="primary"
              size="small"
              :loading="semanticSubmitting"
              @click="startSemantic"
            >
              {{ semantic.state === 'NONE' ? '运行语义评分' : '重新评分' }}
            </el-button>
            <el-button v-if="isSemanticRunning" size="small" @click="cancelSemantic">取消</el-button>
          </div>
        </div>

        <el-alert
          v-if="!semantic.enabled"
          type="info"
          :closable="false"
          show-icon
          title="语义评分未开启"
          description="需在参数管理中开启 eval.semantic.enabled，并启动 eval-semantic 侧车（默认 http://127.0.0.1:8100）"
        />

        <template v-else-if="semantic.state === 'PENDING' || semantic.state === 'RUNNING'">
          <el-progress :percentage="semanticProgress" :stroke-width="10" />
          <div class="semantic-meta">
            已处理 {{ semantic.processedCases ?? 0 }} / {{ semantic.totalCases ?? 0 }}，
            成功 {{ semantic.scoredCases ?? 0 }}，失败 {{ semantic.failedCases ?? 0 }}
          </div>
        </template>

        <el-alert
          v-else-if="semantic.state === 'FAILED' || semantic.state === 'CANCELED'"
          :type="semantic.state === 'FAILED' ? 'error' : 'warning'"
          :closable="false"
          show-icon
          :title="semantic.errorMessage || (semantic.state === 'CANCELED' ? '语义评分已取消' : '语义评分失败')"
          description="已落库的分数保留；排查判官配置后可重新评分"
        />

        <template v-else-if="semantic.state === 'SUCCESS'">
          <div class="semantic-metrics">
            <div v-for="m in semantic.metrics" :key="m.key" class="semantic-metric">
              <el-tooltip :content="metricTip(m.key)" placement="top">
                <div class="metric-label semantic-metric-label is-tip">
                  <span>{{ m.label }}</span>
                  <span class="semantic-metric-en">{{ metricEn(m.key) }}</span>
                </div>
              </el-tooltip>
              <div class="semantic-value">{{ formatNumber(m.avg, 3) }}</div>
              <div class="metric-sub">{{ m.count }} 条 Case</div>
            </div>
          </div>
          <div class="semantic-meta">
            覆盖率 {{ formatPercent(semantic.coverage) }}
            （{{ semantic.scoredCases ?? 0 }}/{{ semantic.totalCases ?? 0 }}）
            <span v-if="semantic.missingReferenceCases">
              · 已排除 {{ semantic.missingReferenceCases }} 条无标准答案 Case（未计入均值）
            </span>
            <span v-if="semantic.judgeVersion"> · 判官 {{ semantic.judgeVersion }}</span>
            <span v-if="semantic.ragasVersion"> · RAGAS {{ semantic.ragasVersion }}</span>
            <el-tooltip
              v-if="semantic.promptFingerprint"
              :content="`指纹 ${semantic.promptFingerprint}（口径 ${semantic.fingerprintVersion || '-'}），与基线一致才可对比`"
              placement="top"
            >
              <span class="semantic-fingerprint"> · 指纹 {{ semantic.promptFingerprint.slice(0, 12) }}</span>
            </el-tooltip>
            <span v-else-if="semantic.promptHash"> · 提示词 {{ semantic.promptHash }}</span>
          </div>
          <div v-if="semantic.baselineMetrics.length" class="semantic-baseline">
            <span class="semantic-baseline-title">较基线</span>
            <span
              v-for="d in semantic.baselineMetrics"
              :key="d.key"
              class="semantic-diff"
              :class="semanticDiffClass(d.diff)"
            >
              {{ d.label }} {{ (d.diff ?? 0) > 0 ? '+' : '' }}{{ formatNumber(d.diff, 3) }}
            </span>
          </div>
          <div v-else-if="semantic.compareHint" class="semantic-meta">{{ semantic.compareHint }}</div>

          <!-- 逐条明细：弹窗展示，前端分页 -->
          <div v-if="semantic.cases?.length" class="semantic-cases">
            <el-button size="small" @click="openSemanticCases">
              查看逐条分数（{{ semantic.cases.length }} 条）
            </el-button>

            <el-dialog v-model="semanticCasesVisible" title="语义评分逐条明细" width="960px" append-to-body>
              <div class="semantic-case-list">
                <div
                  v-for="c in pagedSemanticCases"
                  :key="c.caseId"
                  class="semantic-case-item"
                  :class="{ 'is-error': !!c.error }"
                >
                  <div class="semantic-case-head">
                    <span class="semantic-case-id">#{{ c.caseId }}</span>
                    <span class="semantic-case-question">{{ c.query || '（无问题文本）' }}</span>
                  </div>
                  <div class="semantic-case-scores">
                    <div v-for="m in semantic.metrics" :key="m.key" class="semantic-case-score">
                      <div class="semantic-case-score-label">
                        <span>{{ m.label }}</span>
                        <span class="semantic-metric-en">{{ metricEn(m.key) }}</span>
                      </div>
                      <div
                        class="semantic-score semantic-case-score-value"
                        :class="semanticScoreClass(c.scores?.[m.key])"
                      >
                        {{ formatNumber(c.scores?.[m.key], 3) }}
                      </div>
                    </div>
                  </div>
                  <div v-if="c.error" class="semantic-case-error-line">{{ c.error }}</div>
                </div>
              </div>
              <div class="semantic-cases-pager">
                <el-pagination
                  v-model:current-page="semanticCasePage"
                  :page-size="SEMANTIC_CASE_PAGE_SIZE"
                  :total="semantic.cases.length"
                  layout="total, prev, pager, next"
                  background
                />
              </div>
            </el-dialog>
          </div>
        </template>

        <div v-else class="semantic-meta">
          尚未执行。语义评分要求：运行成功、开启答案生成、Case 有标准答案，且答案未因证据不足被拒答。
        </div>
      </section>

      <!-- 证据规模分组：区分单证据与多证据 Case，避免跨片段难度被整体均值掩盖 -->
      <section v-if="evidenceGroups.length" class="section-card evidence-section">
        <div class="rewrite-analysis-heading">
          <h3 class="section-title">证据规模分组</h3>
          <span class="section-note">切片级口径，仅统计标注了证据切片的 Case</span>
        </div>
        <table class="evidence-table">
          <thead>
            <tr>
              <th>分组</th>
              <th>Case 数</th>
              <th>Recall@5</th>
              <th>Hit@5</th>
              <th>全证据命中率</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="g in evidenceGroups" :key="g.key" :class="{ 'is-multi': g.key === 'multi' }">
              <td>{{ g.label }}</td>
              <td>{{ g.count }}</td>
              <td>{{ formatPercent(g.recallAt5) }}</td>
              <td>{{ formatPercent(g.hitAt5) }}</td>
              <td>{{ formatPercent(g.fullEvidenceRate) }}</td>
            </tr>
          </tbody>
        </table>
        <div class="evidence-footnote">
          多证据 Case 的 Hit@5 只要命中任一标注块即算命中，天然偏松；判断跨片段能力请以 Recall@5 与全证据命中率为主。
          <template v-if="unannotatedCaseCount > 0">
            另有 {{ unannotatedCaseCount }} 个 Case 未标注证据切片，不计入本表。
          </template>
        </div>
      </section>
    </template>

    <!-- 改写分析：新增字段为空时保留区域并显示未记录，兼容历史运行 -->
    <section v-if="run.metricsSummary" class="section-card rewrite-analysis">
      <div class="rewrite-analysis-heading">
        <h3 class="section-title">改写分析</h3>
        <span class="section-note">仅统计成功 Case，用于观察改写是否生效及为何回退</span>
      </div>
      <div class="rewrite-analysis-grid">
        <div class="rewrite-rate-card">
          <div class="metric-label">
            有效改写率
            <el-tooltip content="主查询发生变化，或改写产生了实际参与召回的子查询" placement="top">
              <el-icon class="metric-help"><InfoFilled /></el-icon>
            </el-tooltip>
          </div>
          <div class="rewrite-rate-value">{{ formatPercent(run.metricsSummary.rewriteEffectiveRate) }}</div>
          <div class="metric-sub">有效改写 Case / 成功 Case</div>
        </div>
        <div
          class="rewrite-rate-card"
          :class="{ 'has-fallback': (run.metricsSummary.rewriteFallbackRate ?? 0) > 0 }"
        >
          <div class="metric-label">
            LLM 回退率
            <el-tooltip content="因模型异常、空响应、回答式输出或保真度不足而回退原查询" placement="top">
              <el-icon class="metric-help"><InfoFilled /></el-icon>
            </el-tooltip>
          </div>
          <div class="rewrite-rate-value">{{ formatPercent(run.metricsSummary.rewriteFallbackRate) }}</div>
          <div class="metric-sub">LLM_FALLBACK Case / 成功 Case</div>
        </div>
        <div class="distribution-panel">
          <div class="distribution-title">改写路径分布</div>
          <template v-if="pathDistributionRows.length">
            <div v-for="item in pathDistributionRows" :key="item.key" class="distribution-row">
              <span class="distribution-label">{{ rewritePathLabel(item.key) }}</span>
              <div class="distribution-track">
                <div class="distribution-fill" :style="{ width: percentWidth(item.value) }" />
              </div>
              <span class="distribution-value">{{ formatPercent(item.value) }}</span>
            </div>
          </template>
          <span v-else class="muted-text">历史运行未记录</span>
        </div>
      </div>
    </section>

    <!-- 失败/未完成占位 -->
    <div v-else-if="run.state !== 'RUNNING' && run.state !== 'PENDING'" class="placeholder-card">
      <el-icon :size="32" color="#f56c6c"><WarningFilled /></el-icon>
      <p>运行未成功结束，无汇总指标。</p>
      <p v-if="run.errorMessage" class="error-detail">{{ run.errorMessage }}</p>
    </div>
    <div v-else class="placeholder-card placeholder-card--loading">
      <el-icon :size="28" class="spin"><Loading /></el-icon>
      <p>运行进行中（{{ run.progress }} / {{ run.totalCases }}），指标将在结束后生成。</p>
    </div>

    <!-- 基线对比 -->
    <BaselineComparePanel
      v-if="run.metricsSummary"
      :run-id="runId"
      :dataset-id="run.datasetId"
      :state="run.state"
      :run-name="run.name"
    />

    <!-- 分 K 指标表 -->
    <template v-if="run.metricsSummary">
      <section class="section-card">
        <h3 class="section-title">
          分 K 指标
          <el-tag
            v-if="metricLevel !== 'DOCUMENT'"
            size="small"
            :type="metricLevel === 'CONTENT' ? 'warning' : 'success'"
            effect="plain"
            class="level-tag"
          >
            {{ metricLevelLabel }}
          </el-tag>
        </h3>
        <p class="section-note">
          当前口径：{{ metricLevelLabel }}；分母为成功 Case 数；Precision 分母固定为 K；NDCG 仅统计 @10；CANCELED 时展示已完成部分的指标。
        </p>
        <el-table :data="kRows" stripe size="default" class="k-table">
          <el-table-column prop="k" label="K" width="80" align="center">
            <template #default="{ row }"><strong>@{{ row.k }}</strong></template>
          </el-table-column>
          <el-table-column width="160" align="center">
            <template #header>
              <el-tooltip :content="metricTip('hitRate')" placement="top">
                <span class="th-hint">Hit Rate</span>
              </el-tooltip>
            </template>
            <template #default="{ row }">{{ formatPercent(row.hitRate) }}</template>
          </el-table-column>
          <el-table-column width="160" align="center">
            <template #header>
              <el-tooltip :content="metricTip('recall')" placement="top">
                <span class="th-hint">Recall</span>
              </el-tooltip>
            </template>
            <template #default="{ row }">{{ formatPercent(row.recall) }}</template>
          </el-table-column>
          <el-table-column width="160" align="center">
            <template #header>
              <el-tooltip :content="metricTip('precision')" placement="top">
                <span class="th-hint">Precision</span>
              </el-tooltip>
            </template>
            <template #default="{ row }">{{ formatPercent(row.precision) }}</template>
          </el-table-column>
          <el-table-column width="160" align="center">
            <template #header>
              <el-tooltip :content="metricTip('ndcg')" placement="top">
                <span class="th-hint">NDCG</span>
              </el-tooltip>
            </template>
            <template #default="{ row }">{{ row.ndcg }}</template>
          </el-table-column>
        </el-table>
      </section>

      <!-- 阶段耗时：定位时间花在检索链路的哪个环节 -->
      <section v-if="stageRows.length" class="section-card">
        <h3 class="section-title">阶段耗时</h3>
        <p class="section-note">
          各阶段分别统计，占比按已知阶段平均值计算；「其它」为总耗时减去各阶段后的剩余开销（融合、组装等）。
          阶段 P50 / P95 只代表该阶段自身，不能用总耗时的 P50 归因到某个阶段。
        </p>
        <el-table :data="stageRows" stripe size="default" class="k-table">
          <el-table-column prop="label" label="阶段" width="140" align="center" />
          <el-table-column label="平均" width="110" align="center">
            <template #default="{ row }">{{ row.avg == null ? '-' : row.avg + ' ms' }}</template>
          </el-table-column>
          <el-table-column label="P50" width="110" align="center">
            <template #default="{ row }">{{ row.p50 == null ? '-' : row.p50 + ' ms' }}</template>
          </el-table-column>
          <el-table-column label="P95" width="110" align="center">
            <template #default="{ row }">{{ row.p95 == null ? '-' : row.p95 + ' ms' }}</template>
          </el-table-column>
          <el-table-column label="占比" min-width="180">
            <template #default="{ row }">
              <div v-if="row.share != null" class="stage-share">
                <el-progress
                  :percentage="Math.round(row.share * 100)"
                  :stroke-width="8"
                  :show-text="false"
                  class="stage-share-bar"
                />
                <span class="stage-share-text">{{ (row.share * 100).toFixed(1) }}%</span>
              </div>
              <span v-else class="muted-text">-</span>
            </template>
          </el-table-column>
        </el-table>
      </section>

      <!-- 口径诊断：多层口径并列对照，主口径之外只用于归因 -->
      <section class="section-card">
        <h3 class="section-title">口径诊断</h3>
        <p class="section-note">
          同一次运行在不同判定口径下的结果对照：文档级最宽松，切片级要求 chunk_id 精确匹配，
          内容级允许命中携带同样文本的重叠副本（散文要求 ≥20~40 字连续公共片段，代码区要求 ≥60 字，
          避免公共 API 前缀被误判为命中）。主指标采用{{ metricLevelLabel }}，其余仅用于归因。
        </p>
        <el-table :data="levelRows" stripe size="default" class="k-table">
          <el-table-column prop="label" label="口径" width="120" align="center" />
          <el-table-column label="Hit@1" width="100" align="center">
            <template #default="{ row }">{{ formatPercent(row.hit1) }}</template>
          </el-table-column>
          <el-table-column label="Hit@3" width="100" align="center">
            <template #default="{ row }">{{ formatPercent(row.hit3) }}</template>
          </el-table-column>
          <el-table-column label="Hit@5" width="100" align="center">
            <template #default="{ row }">{{ formatPercent(row.hit5) }}</template>
          </el-table-column>
          <el-table-column label="Hit@10" width="100" align="center">
            <template #default="{ row }">{{ formatPercent(row.hit10) }}</template>
          </el-table-column>
          <el-table-column label="MRR" width="90" align="center">
            <template #default="{ row }">{{ row.mrr == null ? '-' : row.mrr.toFixed(2) }}</template>
          </el-table-column>
          <el-table-column label="NDCG@10" width="100" align="center">
            <template #default="{ row }">{{ row.ndcg10 == null ? '-' : row.ndcg10.toFixed(2) }}</template>
          </el-table-column>
          <el-table-column prop="sample" label="样本 / 说明" min-width="200" />
        </el-table>
      </section>
    </template>

    <!-- Case 明细：收进弹窗，避免页面上 Case 一多就要长距离滚动 -->
    <el-dialog
      v-model="caseDialogVisible"
      :title="`Case 明细（${filteredCases.length} / ${run.totalCases}）`"
      width="1280px"
      top="5vh"
      append-to-body
    >
      <div class="case-dialog-toolbar">
        <div class="case-filters">
          <el-switch v-model="filterOnlyMissed" active-text="只看未命中" @change="casePage = 1" />
          <el-switch v-model="filterOnlyFailed" active-text="只看失败" @change="casePage = 1" />
          <el-tooltip content="开启后额外显示文档级、切片级等口径的命中结果，用于归因" placement="top">
            <span class="switch-hint">
              <el-switch v-model="showDiagnostic" active-text="诊断视图" />
            </span>
          </el-tooltip>
        </div>
      </div>
      <p class="case-table-note">
        「{{ metricLevelLabel }}命中」与页面顶部主指标一致；展开某条 Case 可看召回片段上的
        <span class="inline-tag inline-tag--strong">证据切片</span>（标注的标准答案片段）与
        <span class="inline-tag">相关文档</span>（所属文档在标注范围内）标记。
      </p>

      <el-table
        :data="pagedCases"
        stripe
        class="cases-table"
        max-height="calc(100vh - 340px)"
        @expand-change="onExpandChange"
      >
        <el-table-column type="expand">
          <template #default="{ row }">
            <div class="case-expand-content">
              <div v-if="caseLoadingIds.has(row.id)" class="expand-loading">
                <el-icon class="spin"><Loading /></el-icon>
                <span>加载召回详情…</span>
              </div>
              <div v-else-if="expandInfo(row)" class="expand-inner">
                <div v-if="expandInfo(row)?.rewriteApplied" class="case-rewrite-info">
                  <div class="case-rewrite-head">
                    <h4>改写诊断</h4>
                    <el-tag size="small" type="info" effect="plain">
                      {{ rewriteStrategyLabel(expandInfo(row)?.rewriteStrategy) }}
                    </el-tag>
                    <el-tag
                      size="small"
                      :type="expandInfo(row)?.rewritePath === 'LLM_FALLBACK' ? 'warning' : 'success'"
                      effect="plain"
                    >
                      {{ rewritePathLabel(expandInfo(row)?.rewritePath) }}
                    </el-tag>
                    <span v-if="expandInfo(row)?.rewriteEffective === true" class="rewrite-effective">
                      有效改写
                    </span>
                    <span v-else-if="expandInfo(row)?.rewriteEffective === false" class="muted-text">
                      未改变检索 Query
                    </span>
                  </div>
                  <div class="rewrite-query-grid">
                    <div>
                      <span class="rewrite-query-label">原始 Query</span>
                      <p>{{ expandInfo(row)?.originalQuery || row.query }}</p>
                    </div>
                    <div>
                      <span class="rewrite-query-label">检索主 Query</span>
                      <p>{{ expandInfo(row)?.rewrittenQuery || '-' }}</p>
                    </div>
                  </div>
                  <div v-if="expandInfo(row)?.fallbackReason" class="rewrite-fallback-reason">
                    回退原因：{{ fallbackReasonLabel(expandInfo(row)?.fallbackReason) }}
                  </div>
                  <div v-if="expandInfo(row)?.subQueries.length" class="rewrite-query-list">
                    <span class="rewrite-query-label">子查询</span>
                    <el-tag
                      v-for="query in expandInfo(row)?.subQueries"
                      :key="query"
                      size="small"
                      type="info"
                      effect="plain"
                    >
                      {{ query }}
                    </el-tag>
                  </div>
                  <div v-if="expandInfo(row)?.retrievalQueries.length" class="rewrite-query-list">
                    <span class="rewrite-query-label">实际检索 Query</span>
                    <span class="retrieval-query-text">
                      {{ expandInfo(row)?.retrievalQueries.join(' / ') }}
                    </span>
                  </div>
                </div>
                <div v-if="caseDetails[row.id]?.generatedAnswer || caseDetails[row.id]?.referenceAnswer" class="answer-quality-section">
                  <div class="expand-head">
                    <h4>答案质量</h4>
                    <span v-if="caseDetails[row.id]?.refused" class="answer-recall-badge">
                      已拒答 · {{ caseDetails[row.id]?.refusalReason }}
                    </span>
                  </div>
                  <div class="answer-compare-grid">
                    <div v-if="caseDetails[row.id]?.referenceAnswer" class="answer-block">
                      <div class="answer-label">标准答案</div>
                      <div class="answer-content" v-html="renderMarkdown(caseDetails[row.id]?.referenceAnswer ?? '')"></div>
                    </div>
                    <div v-if="caseDetails[row.id]?.generatedAnswer" class="answer-block">
                      <div class="answer-label">
                        模型答案
                        <el-tooltip
                          content="角标是送入模型的上下文编号（父块合并、三明治重排后与召回排名不同），点击可查看对应片段"
                          placement="top"
                        >
                          <el-icon class="answer-label-hint"><QuestionFilled /></el-icon>
                        </el-tooltip>
                      </div>
                      <div
                        class="answer-content"
                        v-html="renderMarkdown(caseDetails[row.id]?.generatedAnswer ?? '')"
                        v-citation="{
                          indexes: (caseDetails[row.id]?.answerSources ?? []).map((s) => s.index),
                          onCite: (nums: number[]) => openAnswerCitation(row, nums)
                        }"
                      ></div>
                      <div
                        v-if="activeAnswerCitation && activeAnswerCitation.caseRowId === row.id"
                        class="answer-citation-panel"
                      >
                        <div class="answer-citation-head">
                          <span class="answer-citation-title">引用片段</span>
                          <el-button text size="small" @click="activeAnswerCitation = null">关闭</el-button>
                        </div>
                        <div
                          v-for="item in activeAnswerCitation.items"
                          :key="item.index"
                          class="answer-citation-item"
                        >
                          <div class="answer-citation-meta">
                            <span class="answer-citation-no">[{{ item.index }}]</span>
                            <span class="answer-citation-source">{{ item.source || '未知来源' }}</span>
                            <span class="muted-text">切片 {{ item.chunkId ?? '-' }}</span>
                          </div>
                          <div class="answer-citation-text">
                            {{ item.content || '该切片正文不在召回快照中' }}
                          </div>
                        </div>
                      </div>
                      <p
                        v-if="caseDetails[row.id]?.answerSources?.length"
                        class="answer-citation-note"
                      >
                        [n] 为提示词上下文编号，与下方「召回结果」的 #排名不同：点击角标可核对该编号实际引用的片段。
                      </p>
                      <p
                        v-else-if="hasCitationNumbers(caseDetails[row.id]?.generatedAnswer)"
                        class="answer-citation-note is-warn"
                      >
                        本次运行未保存引用映射（该能力为后续新增），重新运行评测后可点击角标核对引用片段。
                      </p>
                    </div>
                  </div>
                </div>
                <div class="expand-head">
                  <h4>召回结果</h4>
                  <span class="muted-text">
                    策略 {{ expandInfo(row)?.strategy }} · 耗时 {{ expandInfo(row)?.totalMs }}ms
                    <template v-if="expandInfo(row)?.rerankApplied">（含精排）</template>
                  </span>
                </div>
                <div v-if="caseStageItems(row).length" class="case-stage-latency">
                  <span class="case-stage-title">阶段耗时</span>
                  <span v-for="stage in caseStageItems(row)" :key="stage.key" class="case-stage-item">
                    {{ stage.label }} {{ stage.value }}ms
                  </span>
                </div>
                <div class="expand-hint recall-legend">
                  <span class="legend-title">标记说明：</span>
                  <span class="legend-item">
                    <el-tag size="small" type="success" effect="dark" class="hit-tag">证据切片</el-tag>
                    评测集标注的标准答案片段，切片级命中以此为准
                  </span>
                  <span class="legend-item">
                    <el-tag size="small" type="success" class="hit-tag">相关文档</el-tag>
                    片段所属文档在标注范围内，但不是标注的证据片段
                  </span>
                  <span class="legend-item">
                    <el-tag size="small" type="warning" effect="dark" class="hit-tag">内容命中</el-tag>
                    与标注证据正文重叠的片段（编号不同，切片级不计）
                  </span>
                  <span class="legend-item">
                    绿色分数 = 编号精确命中；橙色分数 = 正文重叠命中
                  </span>
                </div>
                <div
                  v-for="(item, idx) in expandInfo(row)?.items"
                  :key="item.chunkId"
                  class="recall-item"
                >
                  <div class="recall-rank">#{{ idx + 1 }}</div>
                  <div class="recall-main">
                    <div class="recall-source">
                      {{ item.source }}
                      <el-tooltip
                        v-if="citedIndexes(row, item.chunkId).length"
                        :content="`模型答案引用了该片段：${citedIndexes(row, item.chunkId).map((n) => `[${n}]`).join('')}`"
                        placement="top"
                      >
                        <el-tag size="small" type="primary" effect="plain" class="hit-tag">
                          被引用 {{ citedIndexes(row, item.chunkId).map((n) => `[${n}]`).join('') }}
                        </el-tag>
                      </el-tooltip>
                      <el-tooltip
                        v-if="row.relevantDocumentIds.includes(item.documentId)"
                        content="该片段所属文档在评测集标注的相关文档内（文档级命中的判定依据）"
                        placement="top"
                      >
                        <el-tag size="small" type="success" effect="plain" class="hit-tag">相关文档</el-tag>
                      </el-tooltip>
                      <el-tooltip
                        v-if="row.hitLevel === 'CHUNK' && row.relevantChunkIds?.includes(item.chunkId)"
                        content="该片段就是评测集标注的标准证据切片（切片级命中的判定依据）"
                        placement="top"
                      >
                        <el-tag size="small" type="success" effect="dark" class="hit-tag">证据切片</el-tag>
                      </el-tooltip>
                      <el-tooltip
                        v-if="isContentHitItem(row, item, idx)"
                        content="内容级命中：该片段与标注证据正文重叠（chunk 编号与标注切片不同），因此切片级不计命中"
                        placement="top"
                      >
                        <el-tag size="small" type="warning" effect="dark" class="hit-tag">内容命中</el-tag>
                      </el-tooltip>
                    </div>
                    <div
                      class="recall-content"
                      :class="{ 'is-clamped': !isRecallExpanded(row, item) }"
                      @click="toggleRecallExpand(row, item)"
                      v-html="renderMarkdown(item.content)"
                    ></div>
                    <button
                      v-if="isLongRecallContent(item.content)"
                      type="button"
                      class="recall-toggle"
                      @click.stop="toggleRecallExpand(row, item)"
                    >
                      {{ isRecallExpanded(row, item) ? '收起' : '展开全文' }}
                    </button>
                  </div>
                  <div
                    class="recall-score"
                    :class="{
                      'is-hit': isItemHit(row, item),
                      'is-content-hit': isContentHitItem(row, item, idx)
                    }"
                  >
                    {{ formatScore(item.score) }}
                  </div>
                </div>
                <div v-if="(expandInfo(row)?.items.length ?? 0) === 0" class="muted-text">无召回结果</div>
              </div>
              <div v-else class="muted-text">该 Case 未保存结果快照</div>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="query" label="问题" min-width="260">
          <template #default="{ row }">
            <div class="query-cell">
              <span>{{ row.query }}</span>
              <div v-if="row.tags?.length || row.negative || row.refused" class="query-tags">
                <el-tag v-if="row.negative" size="small" type="warning" effect="plain">负样本</el-tag>
                <el-tag v-if="row.refused" size="small" type="danger" effect="plain">
                  已拒答{{ row.refusalReason ? ` · ${row.refusalReason}` : '' }}
                </el-tag>
                <el-tag v-for="t in row.tags" :key="t" size="small" effect="plain" type="info">{{ t }}</el-tag>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column
          v-if="showDiagnostic && metricLevel !== 'DOCUMENT'"
          label="文档级命中"
          width="100"
          align="center"
        >
          <template #default="{ row }">
            <el-icon v-if="row.hit" color="#16a34a" :size="18"><Select /></el-icon>
            <el-icon v-else color="#dc2626" :size="18"><Close /></el-icon>
          </template>
        </el-table-column>
        <el-table-column
          v-if="showDiagnostic && chunkMetricsAvailable && metricLevel !== 'CHUNK'"
          label="切片级命中"
          width="100"
          align="center"
        >
          <template #default="{ row }">
            <el-icon v-if="row.chunkHit" color="#16a34a" :size="18"><Select /></el-icon>
            <el-icon v-else-if="row.chunkHit === false" color="#dc2626" :size="18"><Close /></el-icon>
            <span v-else class="muted-text">-</span>
          </template>
        </el-table-column>
        <el-table-column width="110" align="center">
          <template #header>
            <el-tooltip :content="`主口径：${metricLevelLabel}，与页面顶部主指标一致`" placement="top">
              <span class="th-hint">{{ metricLevelLabel }}命中</span>
            </el-tooltip>
          </template>
          <template #default="{ row }">
            <el-icon v-if="casePrimaryHit(row)" color="#16a34a" :size="18"><Select /></el-icon>
            <el-icon v-else color="#dc2626" :size="18"><Close /></el-icon>
          </template>
        </el-table-column>
        <el-table-column
          v-if="showDiagnostic && contentMetricsAvailable && metricLevel !== 'CONTENT'"
          label="内容级命中"
          width="100"
          align="center"
        >
          <template #default="{ row }">
            <el-icon v-if="row.contentHit" color="#16a34a" :size="18"><Select /></el-icon>
            <el-icon v-else-if="row.contentHit === false" color="#dc2626" :size="18"><Close /></el-icon>
            <span v-else class="muted-text">-</span>
          </template>
        </el-table-column>
        <el-table-column width="120" align="center">
          <template #header>
            <el-tooltip :content="`召回结果中首个命中项的排名，按${metricLevelLabel}判定`" placement="top">
              <span class="th-hint">首个命中排名</span>
            </el-tooltip>
          </template>
          <template #default="{ row }">
            <span v-if="casePrimaryFirstHitRank(row)" class="rank-badge">#{{ casePrimaryFirstHitRank(row) }}</span>
            <span v-else class="muted-text">-</span>
          </template>
        </el-table-column>
        <el-table-column width="90" align="center">
          <template #header>
            <el-tooltip :content="`标注证据的召回覆盖比例，按${metricLevelLabel}判定`" placement="top">
              <span class="th-hint">Rec@5</span>
            </el-tooltip>
          </template>
          <template #default="{ row }">{{ formatPercent(casePrimaryRecallAt5(row)) }}</template>
        </el-table-column>
        <el-table-column width="100" align="center">
          <template #header>
            <el-tooltip :content="`归一化折损累计增益，按${metricLevelLabel}判定`" placement="top">
              <span class="th-hint">NDCG@10</span>
            </el-tooltip>
          </template>
          <template #default="{ row }">{{ formatNumber(casePrimaryNdcgAt10(row)) }}</template>
        </el-table-column>
        <el-table-column width="80" align="center">
          <template #header>
            <el-tooltip :content="`平均倒数排名，按${metricLevelLabel}判定`" placement="top">
              <span class="th-hint">MRR</span>
            </el-tooltip>
          </template>
          <template #default="{ row }">{{ formatNumber(casePrimaryMrr(row)) }}</template>
        </el-table-column>
        <el-table-column label="耗时" width="90" align="center">
          <template #default="{ row }">{{ row.totalMs == null ? '-' : `${row.totalMs}ms` }}</template>
        </el-table-column>
        <el-table-column label="改写" width="120" align="center">
          <template #default="{ row }">
            <el-tag
              v-if="row.rewritePath && row.rewritePath !== 'NONE'"
              size="small"
              :type="row.rewritePath === 'LLM_FALLBACK' ? 'warning' : 'success'"
            >
              {{ rewriteShortLabel(row.rewritePath) }}
            </el-tag>
            <span v-else class="muted-text">未改写</span>
          </template>
        </el-table-column>
        <el-table-column label="错误" width="160">
          <template #default="{ row }">
            <span v-if="row.errorMessage" class="error-text">{{ row.errorMessage }}</span>
            <span v-else class="muted-text">-</span>
          </template>
        </el-table-column>
      </el-table>
      <div class="case-pagination">
        <el-pagination
          v-model:current-page="casePage"
          :page-size="CASE_PAGE_SIZE"
          :total="filteredCases.length"
          layout="total, prev, pager, next"
          background
        />
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  ArrowLeft,
  Close,
  Download,
  InfoFilled,
  Loading,
  QuestionFilled,
  Select,
  Tickets,
  VideoPause,
  WarningFilled
} from '@element-plus/icons-vue'
import { evalApi } from '@/api/evaluation'
import BaselineComparePanel from '@/components/evaluation/BaselineComparePanel.vue'
import type {
  EvalAnswerSource,
  EvalRunCaseDetailVO,
  EvalRunCaseVO,
  EvalRunDetailVO,
  EvalRunState,
  EvalSemanticResultVO
} from '@/types/evaluation'
import { renderMarkdown } from '@/utils/markdown'
import { vCitation } from '@/directives/citation'
import { caseTypeLabel } from '@/utils/evalCaseType'

const route = useRoute()

const runId = Number(route.params.id)
const run = ref<EvalRunDetailVO>({
  id: runId,
  datasetId: 0,
  datasetName: '-',
  kbId: 0,
  kbName: '-',
  name: '-',
  state: 'PENDING',
  progress: 0,
  totalCases: 0,
  successCount: 0,
  failedCount: 0,
  configSnapshot: {
    strategy: 'hybrid',
    topK: 10,
    enableRerank: false,
    enableRewrite: false
  },
  paramSnapshot: {},
  metricsSummary: null,
  startedAt: null,
  finishedAt: null,
  createdAt: '-',
  errorMessage: null
})
const cases = ref<EvalRunCaseVO[]>([])
/** caseId -> 详情；null 表示加载失败/无快照 */
const caseDetails = ref<Record<number, EvalRunCaseDetailVO | null>>({})
const caseLoadingIds = ref<Set<number>>(new Set())

/** 当前展开的引用片段：模型答案角标 [n] → 实际送入提示词的子切片 */
const activeAnswerCitation = ref<{
  caseRowId: number
  items: Array<EvalAnswerSource & { content?: string }>
} | null>(null)

/**
 * 打开答案角标对应的引用片段。
 *
 * <p>编号按提示词上下文顺序分配（父块合并 + 三明治重排），与召回结果的 #排名不同，
 * 因此必须按 answerSources 映射再回查召回快照拿正文，不能直接用编号当排名。</p>
 */
function openAnswerCitation(row: EvalRunCaseVO, nums: number[]) {
  const detail = caseDetails.value[row.id]
  const sources = detail?.answerSources ?? []
  const recallItems = detail?.resultSnapshot?.results?.final ?? []
  const items = nums.map((num) => {
    const matched = sources.find((source) => source.index === num)
    if (!matched) {
      return { index: num, chunkId: null, source: '', content: '' } as unknown as EvalAnswerSource
    }
    const recall = recallItems.find((item) => item.chunkId === matched.chunkId)
    return { ...matched, content: recall?.content ?? '' }
  })
  activeAnswerCitation.value = { caseRowId: row.id, items }
}

/** 某个召回片段在模型答案中被引用的编号，用于在召回列表里标出「被引用 [n]」 */
function citedIndexes(row: EvalRunCaseVO, chunkId: number): number[] {
  const sources = caseDetails.value[row.id]?.answerSources ?? []
  return sources.filter((source) => source.chunkId === chunkId).map((source) => source.index)
}

/** 答案里是否出现了 [n] 形式的引用编号 */
function hasCitationNumbers(answer: string | null | undefined): boolean {
  return !!answer && /\[\d+(?:\s*[,，]\s*\d+)*\]/.test(answer)
}

const showSnapshot = ref(false)
/** 指标说明弹窗：集中展示每个指标的计算方式 */
const metricHelpVisible = ref(false)
const filterOnlyMissed = ref(false)
const filterOnlyFailed = ref(false)
/** 诊断视图：展示切片级精确匹配等辅助列 */
const showDiagnostic = ref(false)
/** Case 明细弹窗：默认收起，避免整页被大量 Case 拉长 */
const caseDialogVisible = ref(false)
const casePage = ref(1)
const CASE_PAGE_SIZE = 20

// ---------- 语义评分（RAGAS 侧车） ----------
const semantic = ref<EvalSemanticResultVO>({
  enabled: false,
  state: 'NONE',
  metrics: [],
  cases: [],
  baselineMetrics: []
})
const semanticSubmitting = ref(false)
const semanticCasesVisible = ref(false)
const semanticCasePage = ref(1)
const SEMANTIC_CASE_PAGE_SIZE = 20
const pagedSemanticCases = computed(() => {
  const list = semantic.value.cases ?? []
  const start = (semanticCasePage.value - 1) * SEMANTIC_CASE_PAGE_SIZE
  return list.slice(start, start + SEMANTIC_CASE_PAGE_SIZE)
})
const openSemanticCases = () => {
  semanticCasePage.value = 1
  semanticCasesVisible.value = true
}
let semanticTimer: ReturnType<typeof setInterval> | null = null

const isSemanticRunning = computed(
  () => semantic.value.state === 'PENDING' || semantic.value.state === 'RUNNING'
)
const canRunSemantic = computed(
  () => semantic.value.enabled && run.value.state === 'SUCCESS' && !isSemanticRunning.value
)
const semanticProgress = computed(() => {
  const total = semantic.value.totalCases ?? 0
  if (!total) return 0
  return Math.min(100, Math.round(((semantic.value.processedCases ?? 0) / total) * 100))
})
const semanticTagType = computed(() => {
  switch (semantic.value.state) {
    case 'SUCCESS': return 'success'
    case 'FAILED': return 'danger'
    case 'CANCELED': return 'warning'
    case 'RUNNING': return 'primary'
    default: return 'info'
  }
})
const semanticStateLabel = computed(() => {
  const labels: Record<string, string> = {
    NONE: '未执行',
    PENDING: '排队中',
    RUNNING: '评分中',
    SUCCESS: '已完成',
    FAILED: '失败',
    CANCELED: '已取消'
  }
  return labels[semantic.value.state] ?? semantic.value.state
})
/** 语义分数方向统一为「越高越好」，2 个百分点内视为噪声 */
const semanticDiffClass = (diff: number | null) => {
  if (diff == null || Math.abs(diff) < 0.02) return 'is-flat'
  return diff > 0 ? 'is-better' : 'is-worse'
}

const stopSemanticPolling = () => {
  if (semanticTimer) {
    clearInterval(semanticTimer)
    semanticTimer = null
  }
}
const startSemanticPolling = () => {
  if (semanticTimer) return
  semanticTimer = setInterval(async () => {
    await fetchSemantic()
    if (!isSemanticRunning.value) stopSemanticPolling()
  }, 3000)
}
async function fetchSemantic() {
  try {
    semantic.value = await evalApi.getSemantic(runId)
  } catch {
    return
  }
  if (isSemanticRunning.value) startSemanticPolling()
}
async function startSemantic() {
  semanticSubmitting.value = true
  try {
    await evalApi.startSemantic(runId)
    ElMessage.success('语义评分任务已提交')
    await fetchSemantic()
    startSemanticPolling()
  } catch {
    // 错误提示由 axios 拦截器统一弹出，这里不再重复提示
  } finally {
    semanticSubmitting.value = false
  }
}
async function cancelSemantic() {
  if (!semantic.value.taskId) return
  try {
    await evalApi.cancelSemanticTask(semantic.value.taskId)
    ElMessage.success('已取消语义评分')
    await fetchSemantic()
  } catch {
    // 错误提示由 axios 拦截器统一弹出，这里不再重复提示
  }
}

/** 已展开全文的召回片段，key = runCaseId-chunkId */
const expandedRecallKeys = ref<Set<string>>(new Set())

const recallKey = (row: EvalRunCaseVO, item: { chunkId: number }) => `${row.id}-${item.chunkId}`
const isRecallExpanded = (row: EvalRunCaseVO, item: { chunkId: number }) =>
  expandedRecallKeys.value.has(recallKey(row, item))
const isLongRecallContent = (text?: string) =>
  (text?.length ?? 0) > 120 || (text?.match(/\n/g)?.length ?? 0) >= 2
const toggleRecallExpand = (row: EvalRunCaseVO, item: { chunkId: number }) => {
  const key = recallKey(row, item)
  const next = new Set(expandedRecallKeys.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  expandedRecallKeys.value = next
}

let pollTimer: ReturnType<typeof setInterval> | null = null

async function fetchRun() {
  run.value = await evalApi.getRun(runId)
  if (run.value.state !== 'RUNNING' && pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}
async function fetchCases() {
  const res = await evalApi.getRunCases(runId, { page: 1, size: 200 })
  cases.value = res.list
}

/** 刷新 Case 列表并清空已展开的详情缓存，避免显示旧快照 */
async function refreshCases() {
  caseDetails.value = {}
  caseLoadingIds.value = new Set()
  await fetchCases()
}

async function fetchCaseDetail(row: EvalRunCaseVO) {
  if (row.id in caseDetails.value) return
  caseLoadingIds.value.add(row.id)
  try {
    const detail = await evalApi.getRunCaseDetail(runId, row.caseId)
    caseDetails.value = { ...caseDetails.value, [row.id]: detail }
  } catch {
    caseDetails.value = { ...caseDetails.value, [row.id]: null }
  } finally {
    caseLoadingIds.value.delete(row.id)
  }
}

function onExpandChange(row: EvalRunCaseVO, expandedRows: EvalRunCaseVO[]) {
  if (expandedRows.some((r) => r.id === row.id)) fetchCaseDetail(row)
}

function expandInfo(row: EvalRunCaseVO) {
  const snapshot = caseDetails.value[row.id]?.resultSnapshot
  if (!snapshot) return null
  return {
    strategy: snapshot.strategy,
    totalMs: snapshot.totalMs,
    rerankApplied: snapshot.rerankApplied,
    rewriteApplied: snapshot.rewriteApplied,
    originalQuery: snapshot.originalQuery ?? snapshot.query,
    rewrittenQuery: snapshot.rewrittenQuery,
    rewritePath: snapshot.rewritePath,
    rewriteStrategy: snapshot.rewriteStrategy ?? null,
    rewriteEffective: snapshot.rewriteEffective ?? null,
    fallbackReason: snapshot.fallbackReason ?? null,
    subQueries: snapshot.rewriteSubQueries ?? [],
    retrievalQueries: snapshot.retrievalQueries ?? [],
    items: snapshot.results?.final ?? []
  }
}

async function cancelRun() {
  try {
    await ElMessageBox.confirm(`确认取消运行「${run.value.name}」？`, '取消运行', { type: 'warning' })
  } catch {
    return
  }
  await evalApi.cancelRun(runId)
  ElMessage.success('已请求取消')
  await fetchRun()
  await refreshCases()
}

async function handleExport(command: 'json' | 'csv' | 'review' | 'review10') {
  if (command === 'review10') {
    await evalApi.exportRun(runId, 'review', 10)
    return
  }
  await evalApi.exportRun(runId, command)
}

// ---------- computed ----------
const progressPercent = computed(() => {
  if (!run.value.totalCases) return 0
  return Math.round((run.value.progress / run.value.totalCases) * 100)
})
const chunkMetricsAvailable = computed(
  () => (run.value.metricsSummary?.chunkAnnotatedCount ?? 0) > 0
)
// 内容级口径（多标签 + 子串匹配）：仅新版本运行有值
const contentMetricsAvailable = computed(
  () => Boolean(run.value.metricsSummary?.contentHitRate)
)
/** 主口径优先级：内容级 → 切片级 → 文档级 */
const metricLevel = computed<'CONTENT' | 'CHUNK' | 'DOCUMENT'>(() => {
  if (contentMetricsAvailable.value) return 'CONTENT'
  return chunkMetricsAvailable.value ? 'CHUNK' : 'DOCUMENT'
})
const levelLabel = (level: 'CONTENT' | 'CHUNK' | 'DOCUMENT') => {
  if (level === 'CONTENT') return '内容级'
  return level === 'CHUNK' ? '切片级' : '文档级'
}
const metricLevelLabel = computed(() => levelLabel(metricLevel.value))
const primaryHitRate = computed(() => {
  const m = run.value.metricsSummary
  if (!m) return {}
  if (metricLevel.value === 'CONTENT') return m.contentHitRate ?? m.hitRate
  return metricLevel.value === 'CHUNK' ? (m.chunkHitRate ?? m.hitRate) : m.hitRate
})
const primaryMrr = computed(() => {
  const m = run.value.metricsSummary
  if (!m) return 0
  if (metricLevel.value === 'CONTENT') return m.contentMrr ?? m.mrr
  return metricLevel.value === 'CHUNK' ? (m.chunkMrr ?? m.mrr) : m.mrr
})
const primaryNdcg = computed(() => {
  const m = run.value.metricsSummary
  if (!m) return {}
  if (metricLevel.value === 'CONTENT') return m.contentNdcg ?? m.ndcg
  return metricLevel.value === 'CHUNK' ? (m.chunkNdcg ?? m.ndcg) : m.ndcg
})

interface EvidenceGroup {
  key: string
  label: string
  count: number
  recallAt5: number
  hitAt5: number
  fullEvidenceRate: number
}

/** 标注了证据切片但未产出切片级指标的 Case（如运行失败），按未标注口径一并排除 */
const unannotatedCaseCount = computed(
  () => cases.value.filter((c) => (c.relevantChunkIds?.length ?? 0) === 0).length
)

/**
 * 证据规模分组：按标注证据切片数量拆成单证据 / 多证据两组。
 *
 * <p>切片级 Recall@5 的分母是标注块数，多证据 Case 天然更难拿满分；
 * 混在一起求均值会把这类难度差异抹平。Hit@5 用 recall@5 &gt; 0 推导，
 * 与后端 hitAtK 的「任一命中即命中」语义一致；全证据命中率则要求召回全部标注块。</p>
 */
const evidenceGroups = computed<EvidenceGroup[]>(() => {
  const annotated = cases.value.filter(
    (c) => (c.relevantChunkIds?.length ?? 0) > 0 && c.chunkRecallAt5 != null
  )
  const build = (key: string, label: string, list: EvalRunCaseVO[]): EvidenceGroup | null => {
    if (!list.length) return null
    const recalls = list.map((c) => c.chunkRecallAt5 ?? 0)
    const sum = recalls.reduce((acc, v) => acc + v, 0)
    return {
      key,
      label,
      count: list.length,
      recallAt5: sum / list.length,
      hitAt5: recalls.filter((v) => v > 0).length / list.length,
      fullEvidenceRate: recalls.filter((v) => v >= 0.9999).length / list.length
    }
  }
  return [
    build('single', '单证据（1 个）', annotated.filter((c) => (c.relevantChunkIds?.length ?? 0) === 1)),
    build('multi', '多证据（≥2 个）', annotated.filter((c) => (c.relevantChunkIds?.length ?? 0) >= 2))
  ].filter((g): g is EvidenceGroup => g !== null)
})
const kRows = computed(() => {
  const m = run.value.metricsSummary
  if (!m) return []
  const useContent = metricLevel.value === 'CONTENT' && m.contentHitRate && m.contentRecall && m.contentPrecision
  const useChunk = !useContent && metricLevel.value === 'CHUNK'
    && m.chunkHitRate && m.chunkRecall && m.chunkPrecision
  const hitRate = useContent ? m.contentHitRate! : (useChunk ? m.chunkHitRate! : m.hitRate)
  const recall = useContent ? m.contentRecall! : (useChunk ? m.chunkRecall! : m.recall)
  const precision = useContent ? m.contentPrecision! : (useChunk ? m.chunkPrecision! : m.precision)
  const ndcg = useContent ? (m.contentNdcg ?? {}) : (useChunk ? (m.chunkNdcg ?? {}) : m.ndcg)
  return [1, 3, 5, 10].map((k) => ({
    k,
    hitRate: hitRate[String(k)],
    recall: recall[String(k)],
    precision: precision[String(k)],
    ndcg: k === 10 ? (ndcg['10'] ?? 0).toFixed(2) : '-'
  }))
})
/** 题型分项表：按 Case 数倒序，未分类固定排在最后 */
const caseTypeRows = computed(() => {
  const metrics = run.value.metricsSummary?.caseTypeMetrics
  if (!metrics) return []
  return Object.entries(metrics)
    .map(([type, m]) => ({
      type,
      label: caseTypeLabel(type),
      count: m.caseCount ?? 0,
      hit5: m.hitRate?.['5'] ?? null,
      recall5: m.recall?.['5'] ?? null,
      mrr: m.mrr ?? null,
      ndcg10: m.ndcg?.['10'] ?? null,
      avgMs: m.avgMs ?? null
    }))
    .sort((a, b) =>
      a.type === 'UNCLASSIFIED' ? 1 : b.type === 'UNCLASSIFIED' ? -1 : b.count - a.count
    )
})

/** 口径诊断表：文档级 / 切片级 / 内容级并列对照 */
const levelRows = computed(() => {
  const m = run.value.metricsSummary
  if (!m) return []
  const rows: Array<{
    label: string
    hit1?: number
    hit3?: number
    hit5?: number
    hit10?: number
    mrr?: number | null
    ndcg10?: number | null
    sample: string
  }> = [
    {
      label: '文档级',
      hit1: m.hitRate?.['1'],
      hit3: m.hitRate?.['3'],
      hit5: m.hitRate?.['5'],
      hit10: m.hitRate?.['10'],
      mrr: m.mrr,
      ndcg10: m.ndcg?.['10'],
      sample: `全部成功 Case ${m.successCount ?? 0} 个`
    }
  ]
  if (chunkMetricsAvailable.value) {
    rows.push({
      label: '切片级',
      hit1: m.chunkHitRate?.['1'],
      hit3: m.chunkHitRate?.['3'],
      hit5: m.chunkHitRate?.['5'],
      hit10: m.chunkHitRate?.['10'],
      mrr: m.chunkMrr,
      ndcg10: m.chunkNdcg?.['10'],
      sample: `已标注证据切片 ${m.chunkAnnotatedCount ?? 0} 个 Case（chunk_id 精确匹配）`
    })
  }
  if (contentMetricsAvailable.value) {
    rows.push({
      label: '内容级',
      hit1: m.contentHitRate?.['1'],
      hit3: m.contentHitRate?.['3'],
      hit5: m.contentHitRate?.['5'],
      hit10: m.contentHitRate?.['10'],
      mrr: m.contentMrr,
      ndcg10: m.contentNdcg?.['10'],
      sample: `已标注证据切片 ${m.chunkAnnotatedCount ?? 0} 个 Case（允许命中重叠副本）`
    })
  }
  return rows
})
const toDistributionRows = (distribution: Record<string, number> | null | undefined) =>
  Object.entries(distribution ?? {})
    .map(([key, value]) => ({ key, value }))
    .sort((a, b) => b.value - a.value)
const pathDistributionRows = computed(() =>
  toDistributionRows(run.value.metricsSummary?.rewritePathDistribution)
)
/** 阶段耗时表：各阶段平均 / P50 / P95 + 其它剩余开销 */
const stageRows = computed(() => {
  const m = run.value.metricsSummary
  const stageAvg = m?.stageAvgMs
  if (!stageAvg || !Object.keys(stageAvg).length) return []
  const labels: Record<string, string> = {
    rewrite: '查询改写',
    vector: '向量召回',
    bm25: '关键词召回',
    rerank: '重排'
  }
  const total = Number(m?.avgMs ?? 0)
  const rows = Object.entries(stageAvg).map(([key, value]) => ({
    key,
    label: labels[key] ?? key,
    avg: value,
    p50: m?.stageP50Ms?.[key] ?? null,
    p95: m?.stageP95Ms?.[key] ?? null,
    share: total > 0 ? value / total : null
  }))
  const stageSum = rows.reduce((sum, row) => sum + (row.avg ?? 0), 0)
  const other = total - stageSum
  if (other > 0) {
    rows.push({
      key: 'other',
      label: '其它（融合/组装）',
      avg: other,
      p50: null,
      p95: null,
      share: total > 0 ? other / total : null
    })
  }
  return rows
})

/** 单条 Case 的非空阶段耗时，用于展开详情展示 */
function caseStageItems(row: EvalRunCaseVO) {
  const items: Array<{ key: string, label: string, value: number }> = []
  if (typeof row.rewriteMs === 'number') items.push({ key: 'rewrite', label: '改写', value: row.rewriteMs })
  if (typeof row.vectorMs === 'number') items.push({ key: 'vector', label: '向量召回', value: row.vectorMs })
  if (typeof row.bm25Ms === 'number') items.push({ key: 'bm25', label: '关键词召回', value: row.bm25Ms })
  if (typeof row.rerankMs === 'number') items.push({ key: 'rerank', label: '重排', value: row.rerankMs })
  return items
}

const filteredCases = computed(() => {
  return cases.value.filter((c) => {
    if (filterOnlyMissed.value && casePrimaryHit(c)) return false
    if (filterOnlyFailed.value && !c.errorMessage) return false
    return true
  })
})
/** 弹窗内分页：数据已一次性取回，这里只做前端切片 */
const pagedCases = computed(() => {
  const start = (casePage.value - 1) * CASE_PAGE_SIZE
  return filteredCases.value.slice(start, start + CASE_PAGE_SIZE)
})
// 筛选或刷新导致总数变少时，把页码收回到最后一页，避免停留在空白页
watch(
  () => filteredCases.value.length,
  (len) => {
    const maxPage = Math.max(1, Math.ceil(len / CASE_PAGE_SIZE))
    if (casePage.value > maxPage) casePage.value = maxPage
  }
)

// ---------- helpers ----------
/** 该 Case 是否有内容级数据（老运行无 content_* 字段） */
const hasContentData = (row: EvalRunCaseVO) =>
  row.contentHit !== null && row.contentHit !== undefined
/** 主口径命中：有内容级数据按内容级，否则按 Case 自身标注口径 */
const casePrimaryHit = (row: EvalRunCaseVO) =>
  hasContentData(row) ? Boolean(row.contentHit) : caseHit(row)
const casePrimaryFirstHitRank = (row: EvalRunCaseVO) =>
  hasContentData(row) ? row.contentFirstHitRank : caseFirstHitRank(row)
const casePrimaryRecallAt5 = (row: EvalRunCaseVO) =>
  hasContentData(row) ? row.contentRecallAt5 : caseRecallAt5(row)
const casePrimaryNdcgAt10 = (row: EvalRunCaseVO) =>
  hasContentData(row) ? row.contentNdcgAt10 : caseNdcgAt10(row)
const casePrimaryMrr = (row: EvalRunCaseVO) =>
  hasContentData(row) ? row.contentMrr : caseMrr(row)
const caseHit = (row: EvalRunCaseVO) =>
  row.hitLevel === 'CHUNK' ? Boolean(row.chunkHit) : row.hit
const caseFirstHitRank = (row: EvalRunCaseVO) =>
  row.hitLevel === 'CHUNK' ? row.chunkFirstHitRank : row.firstHitRank
const caseRecallAt5 = (row: EvalRunCaseVO) =>
  row.hitLevel === 'CHUNK' ? row.chunkRecallAt5 : row.recallAt5
const caseNdcgAt10 = (row: EvalRunCaseVO) =>
  row.hitLevel === 'CHUNK' ? row.chunkNdcgAt10 : row.ndcgAt10
const caseMrr = (row: EvalRunCaseVO) =>
  row.hitLevel === 'CHUNK' ? row.chunkMrr : row.mrr
const isItemHit = (row: EvalRunCaseVO, item: { documentId: number; chunkId: number }) =>
  row.hitLevel === 'CHUNK'
    ? (row.relevantChunkIds ?? []).includes(item.chunkId)
    : row.relevantDocumentIds.includes(item.documentId)
/**
 * 内容级首个命中项：编号与标注切片不同，但正文与标注证据重叠。
 * 这类片段不会显示「证据切片」，单独用「内容命中」标记，避免排名与标记对不上。
 */
const isContentHitItem = (
  row: EvalRunCaseVO,
  item: { documentId: number; chunkId: number },
  idx: number
) => row.contentFirstHitRank === idx + 1 && !isItemHit(row, item)
const stateTagType = (s: EvalRunState) => {
  switch (s) {
    case 'RUNNING': return 'primary'
    case 'SUCCESS': return 'success'
    case 'FAILED': return 'danger'
    case 'CANCELED': return 'warning'
    default: return 'info'
  }
}
const stateLabel = (s: EvalRunState) => {
  const map: Record<EvalRunState, string> = {
    PENDING: '待启动',
    RUNNING: '运行中',
    SUCCESS: '成功',
    FAILED: '失败',
    CANCELED: '已取消'
  }
  return map[s] ?? s
}
const formatPercent = (v: number | null | undefined) =>
  v == null ? '-' : `${(v * 100).toFixed(0)}%`
const formatNumber = (v: number | null | undefined, digits = 2) =>
  v == null ? '-' : v.toFixed(digits)
const formatTime = (iso: string | null | undefined) =>
  iso ? iso.replace('T', ' ').slice(0, 16) : '-'
const formatScore = (v: number | null | undefined) =>
  v == null ? '-' : Math.abs(v) >= 1 ? v.toFixed(3) : v.toFixed(4)
const semanticScoreClass = (v: number | null | undefined) => {
  if (v == null) return 'is-empty'
  if (v === 0) return 'is-zero'
  if (v < 0.5) return 'is-low'
  return ''
}
// 指标中文名下方标注对应英文名，便于对照 RAGAS 官方指标
const SEMANTIC_METRIC_EN: Record<string, string> = {
  faithfulness: 'Faithfulness',
  answer_relevancy: 'Answer Relevancy',
  factual_correctness: 'Factual Correctness',
  context_precision: 'Context Precision',
  context_recall: 'Context Recall'
}
const metricEn = (key: string) => SEMANTIC_METRIC_EN[key] ?? ''
// 指标口径说明：鼠标悬停指标名时展示，避免只看数字不知含义
const METRIC_TIPS: Record<string, string> = {
  hitRate: '前 K 条检索结果中包含正确证据的 Case 占比。只衡量「能否捞到」，不关心排在第几位。',
  recall: '前 K 条结果命中的标注证据项，占该 Case 全部标注证据项的比例，衡量该捞回的片段漏掉了多少。',
  precision: '前 K 条结果中命中标注证据的条目数 ÷ K，分母固定为 K；文档级/切片级按 ID 去重计数，内容级按检索条目计数（同一标注块的多个副本会各计一次）。实际返回不足 K 条时仍按 K 作分母。',
  ndcg: '归一化折损累计增益：综合考虑前 K 条中正确证据的位置与数量，越靠前贡献越大，取值 0~1；当前仅统计 @10。',
  hitRateAt5: '前 5 条检索结果中包含正确证据的 Case 占比。只衡量「能否捞到」，不关心排在第几位。',
  hitRateAt10: '前 10 条检索结果中包含正确证据的 Case 占比，用于观察放宽条数后召回是否明显提升。',
  mrr: '平均倒数排名：正确证据排第 1 记 1、第 2 记 0.5、第 3 记 0.33，再取平均。越接近 1 说明正确结果越靠前。',
  ndcgAt10: '归一化折损累计增益：综合考虑前 10 条中正确证据的位置与数量，越靠前贡献越大，取值 0~1。',
  avgMs: '单条 Case 端到端平均耗时（检索 + 精排 + 生成），单位毫秒。',
  p50Ms: '50% 的 Case 耗时低于该值，比平均值更抗极端值干扰。',
  p95Ms: '95% 的 Case 耗时低于该值，用于观察长尾延迟。',
  refusalAccuracy: '负样本（知识库确实没有答案）中被正确拒答的比例，衡量系统「不知道就说不知道」的能力。',
  falseRefusalRate: '正样本（有答案）却被拒答的比例。偏高通常说明拒答阈值过严，或检索没捞到证据。',
  faithfulness: '答案中的陈述是否都能被检索到的上下文支持，衡量有没有编造内容。',
  answer_relevancy: '答案与问题的相关程度，通过反向生成问题再比对得出。偏低常见于答非所问或答案夹杂大量无关信息。',
  factual_correctness: '答案覆盖了多少标准答案的要点（recall 口径），不惩罚答案里额外的正确信息。',
  context_precision: '检索到的上下文里与标准答案相关的占比，衡量是否捞回大量无关内容。',
  context_recall: '标准答案需要的信息是否都被检索到，衡量检索是否漏掉关键片段。'
}
const metricTip = (key: string) => METRIC_TIPS[key] ?? ''
// 指标说明弹窗：按分组列出每个指标的计算方式，口径与后端 EvalMetricsCalculator 一致
interface MetricHelpItem {
  name: string
  en?: string
  calc: string
  note?: string
}
const METRIC_HELP_GROUPS: { title: string; desc?: string; items: MetricHelpItem[] }[] = [
  {
    title: '检索效果',
    desc: '相关性为二值：检索结果命中标注集合即算相关；K 取 1 / 3 / 5 / 10；聚合分母均为成功 Case 数。',
    items: [
      {
        name: 'Hit Rate@K',
        en: 'Hit Rate',
        calc: '前 K 条结果中至少命中 1 条标注证据的 Case 数 ÷ 成功 Case 数。',
        note: '只回答「能不能捞到」，命中排第几不影响得分。'
      },
      {
        name: 'Recall@K',
        en: 'Recall',
        calc: '单条 Case 前 K 条命中的标注证据项数 ÷ 该 Case 全部标注证据项数，再对成功 Case 取平均。',
        note: '衡量该捞回的标注片段漏掉了多少，锚点多于 1 个时才有区分度。'
      },
      {
        name: 'Precision@K',
        en: 'Precision',
        calc: '前 K 条中命中标注的条目数 ÷ K（分母固定为 K，实际返回不足 K 条时不再收缩），再对成功 Case 取平均。',
        note: '文档级/切片级按 ID 去重计数；内容级按检索条目计数，同一标注块的多个副本会各计一次，因此分子可能超过标注块数。'
      },
      {
        name: 'NDCG@K',
        en: 'NDCG',
        calc: 'DCG@K = Σ rel_i / log₂(i+1)；IDCG@K = Σ(i=1..min(标注数, K)) 1 / log₂(i+1)；NDCG = DCG ÷ IDCG。',
        note: 'rel_i 为二值增益，位置越靠前权重越大，取值 0~1；报告页只统计 @10（部分表同时给出 @5）。'
      },
      {
        name: 'MRR',
        en: 'Mean Reciprocal Rank',
        calc: '单条 Case 取 1 ÷ 首个命中排名（1 起），无命中或排名超过 10 记 0，再对成功 Case 取平均。',
        note: '与 Hit@10 / NDCG@10 共用同一个观察窗口。'
      },
      {
        name: '首个命中排名',
        calc: '第一条命中标注证据的结果在召回列表中的位置，按切片位置从 1 开始计数。',
        note: '排名越靠前，生成阶段越容易拿到干净上下文。'
      }
    ]
  },
  {
    title: '耗时',
    desc: '只统计成功 Case，单位毫秒。',
    items: [
      {
        name: '平均耗时',
        en: 'Avg',
        calc: '成功 Case 端到端耗时（改写 + 向量召回 + BM25 + 精排 + 生成）的算术平均。',
        note: '容易被少量超长 Case 拉高，需和 P50 / P95 一起看。'
      },
      {
        name: 'P50 / P95 耗时',
        en: 'Percentile',
        calc: '成功 Case 耗时升序排序后按 nearest-rank 取第 ceil(p × N) 个，p 分别取 0.5、0.95。',
        note: 'P50 是典型体验，P95 反映长尾延迟。'
      },
      {
        name: '阶段耗时',
        en: 'Stage Latency',
        calc: 'rewrite / vector / bm25 / rerank 各阶段分别求平均、P50、P95，占比按各阶段平均值换算。',
        note: '占比中的「其它」为总耗时减去已知阶段后的剩余开销（融合、组装等）。'
      }
    ]
  },
  {
    title: '拒答',
    items: [
      {
        name: '拒答准确率',
        en: 'Refusal Accuracy',
        calc: '负样本中被正确拒答的条数 ÷ 负样本总数。',
        note: '负样本指知识库中确实没有答案的问题，衡量「不知道就说不知道」的能力。'
      },
      {
        name: '误拒率',
        en: 'False Refusal Rate',
        calc: '正样本中被拒答的条数 ÷ 正样本总数。',
        note: '偏高通常说明拒答阈值过严，或检索没捞到证据导致模型误判为空。'
      }
    ]
  },
  {
    title: '语义评分（RAGAS）',
    desc: '由侧车服务调用判官模型打分，仅作观察，不参与整体结论；判官模型或版本变化后分数不可比。',
    items: [
      {
        name: '忠实度',
        en: 'Faithfulness',
        calc: '把答案拆成陈述，逐条判断能否被检索到的上下文支持，取支持条数占比。',
        note: '衡量答案有没有编造上下文之外的内容。'
      },
      {
        name: '答案相关性',
        en: 'Answer Relevancy',
        calc: '由答案反向生成问题，与原问题计算相似度后取平均。',
        note: '偏低常见于答非所问，或答案夹杂大量无关信息。'
      },
      {
        name: '事实正确性',
        en: 'Factual Correctness',
        calc: '答案覆盖标准答案要点的比例（recall 口径）。',
        note: '不惩罚答案里额外的正确信息。'
      },
      {
        name: '上下文精确率',
        en: 'Context Precision',
        calc: '检索到的上下文中与标准答案相关的占比。',
        note: '衡量是否捞回大量无关片段。'
      },
      {
        name: '上下文召回率',
        en: 'Context Recall',
        calc: '标准答案需要的信息被检索到的比例。',
        note: '衡量检索是否漏掉关键片段。'
      }
    ]
  }
]
const rewriteShortLabel = (p: string | null) => {
  if (p === 'LLM_REWRITE') return 'LLM'
  if (p === 'L1_RULE') return 'L1'
  if (p === 'LLM_FALLBACK') return 'LLM 回退'
  if (!p || p === 'NONE') return '未改写'
  return p
}
const rewritePathLabel = (path: string | null | undefined) => {
  const labels: Record<string, string> = {
    NONE: '未改写',
    L1_RULE: 'L1 规则改写',
    LLM_REWRITE: 'LLM 改写',
    LLM_FALLBACK: 'LLM 回退'
  }
  return path ? (labels[path] ?? path) : '未记录'
}
const rewriteStrategyLabel = (strategy: string | null | undefined) => {
  const labels: Record<string, string> = {
    DIRECT: '直接检索',
    RESOLVE_ONLY: '仅指代消解',
    SIMPLE_REWRITE: '完整改写'
  }
  return strategy ? (labels[strategy] ?? strategy) : '未记录'
}
const fallbackReasonLabel = (reason: string | null | undefined) => {
  const labels: Record<string, string> = {
    LLM_TIMEOUT: '改写模型超时',
    LLM_ERROR: '改写模型调用失败',
    LLM_UNAVAILABLE: '改写模型不可用',
    EMPTY_RESPONSE: '模型返回空响应',
    ANSWER_STYLE_OUTPUT: '模型直接回答而非改写',
    LOW_FIDELITY: '改写保真度不足',
    SUBQUERY_LOW_DIVERSITY: '子查询语义重复'
  }
  return reason ? (labels[reason] ?? reason) : '-'
}
const percentWidth = (value: number) => `${Math.min(100, Math.max(0, value * 100))}%`
const pretty = (o: unknown) => JSON.stringify(o, null, 2)

// ---------- lifecycle ----------
onMounted(async () => {
  await fetchRun()
  await fetchCases()
  await fetchSemantic()
  if (run.value.state === 'RUNNING') {
    let tick = 0
    pollTimer = setInterval(async () => {
      const prevState = run.value.state
      await fetchRun()
      tick++
      // 运行中每 3 个周期同步一次 Case 进度
      if (run.value.state === 'RUNNING' && tick % 3 === 0) {
        await refreshCases()
      }
      // 运行结束（成功/失败/取消）时做一次最终刷新
      if (prevState === 'RUNNING' && run.value.state !== 'RUNNING') {
        await refreshCases()
      }
    }, 2000)
  }
})
onBeforeUnmount(() => {
  if (pollTimer) clearInterval(pollTimer)
  stopSemanticPolling()
})
</script>

<style scoped lang="scss">
.eval-run-detail {
  padding: 20px 24px;
  background: #f8fafc;
  min-height: calc(100vh - 60px);
}

.run-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 20px;
  background: #fff;
  border-radius: 8px;
  margin-bottom: 8px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);

  .run-header-left {
    display: flex;
    gap: 12px;
    align-items: flex-start;
  }
  .run-title-block {
    flex: 1;
  }
  .run-title-row {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 6px;
  }
  .run-title {
    font-size: 20px;
    font-weight: 600;
    color: #1e293b;
    margin: 0;
  }
  .run-meta {
    color: #64748b;
    font-size: 13px;
    line-height: 20px;
    span { margin-right: 2px; }
    .dot { color: #cbd5e1; margin: 0 6px; }
  }
  .run-header-right {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .back-btn {
    color: #64748b;
    :deep(.el-icon) { margin-right: 2px; }
  }
}

.progress-bar {
  margin-bottom: 12px;
  border-radius: 2px;
}

.evidence-section {
  margin-top: 16px;

  .evidence-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
    color: #334155;

    th {
      text-align: left;
      font-weight: 600;
      font-size: 12px;
      color: #64748b;
      padding: 8px 12px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      white-space: nowrap;
    }

    td {
      padding: 10px 12px;
      border-bottom: 1px solid #f1f5f9;
    }

    th:not(:first-child),
    td:not(:first-child) {
      text-align: right;
    }

    tbody tr:last-child td {
      border-bottom: none;
    }

    .is-multi {
      background: #f0f9ff;

      td {
        font-weight: 500;
      }
    }
  }

  .evidence-footnote {
    margin-top: 10px;
    font-size: 12px;
    line-height: 1.6;
    color: #64748b;
  }
}

.answer-quality-section {
  margin-bottom: 16px;
  padding: 12px 16px;
  background: #f0f9ff;
  border: 1px solid #bae6fd;
  border-radius: 6px;

  .answer-recall-badge {
    font-size: 13px;
    font-weight: 600;
    color: #0284c7;
    background: #e0f2fe;
    padding: 2px 10px;
    border-radius: 12px;
  }

  .answer-compare-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    margin-top: 8px;

    @media (max-width: 768px) {
      grid-template-columns: 1fr;
    }
  }

  .answer-block {
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 4px;
    padding: 10px 12px;
  }

  .answer-label {
    font-size: 12px;
    font-weight: 600;
    color: #64748b;
    margin-bottom: 6px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .answer-content {
    font-size: 13px;
    line-height: 1.6;
    color: #334155;
    max-height: 300px;
    overflow-y: auto;

    :deep(p) {
      margin: 0 0 8px;
      &:last-child { margin-bottom: 0; }
    }
    :deep(ul), :deep(ol) {
      margin: 0 0 8px;
      padding-left: 20px;
    }
    :deep(pre) {
      background: #f1f5f9;
      padding: 8px;
      border-radius: 4px;
      overflow-x: auto;
      font-size: 12px;
    }
    :deep(code) {
      background: #f1f5f9;
      padding: 1px 4px;
      border-radius: 3px;
      font-size: 12px;
    }
  }

  .answer-label-hint {
    margin-left: 4px;
    font-size: 12px;
    color: #94a3b8;
    vertical-align: -1px;
    cursor: help;
  }

  /* 引用角标：与对话页保持同一视觉，点击查看对应片段 */
  :deep(.cite-badge) {
    display: inline-block;
    margin: 0 1px;
    padding: 0 4px;
    font-size: 11px;
    line-height: 16px;
    color: #2563eb;
    background: #dbeafe;
    border-radius: 4px;
    cursor: pointer;
    vertical-align: super;
    transition: background 0.15s;

    &:hover {
      background: #bfdbfe;
    }
    &.is-disabled {
      color: #94a3b8;
      background: #f1f5f9;
      cursor: default;
    }
  }

  .answer-citation-panel {
    margin-top: 8px;
    padding: 8px 10px;
    background: #f8fafc;
    border: 1px dashed #cbd5e1;
    border-radius: 4px;
  }

  .answer-citation-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 6px;
  }

  .answer-citation-title {
    font-size: 12px;
    font-weight: 600;
    color: #475569;
  }

  .answer-citation-item + .answer-citation-item {
    margin-top: 8px;
  }

  .answer-citation-meta {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
  }

  .answer-citation-no {
    color: #2563eb;
    font-weight: 600;
  }

  .answer-citation-source {
    color: #475569;
  }

  .answer-citation-text {
    margin-top: 4px;
    max-height: 120px;
    overflow-y: auto;
    font-size: 12px;
    line-height: 1.6;
    color: #64748b;
    white-space: pre-wrap;
  }

  .answer-citation-note {
    margin: 8px 0 0;
    font-size: 11px;
    line-height: 1.5;
    color: #94a3b8;

    &.is-warn {
      color: #b88230;
    }
  }
}

.snapshot-collapse {
  background: #fff;
  border-radius: 8px;
  margin-bottom: 12px;
  :deep(.el-collapse-item__header) { font-weight: 600; color: #1e293b; }
  .snapshot-block {
    margin-bottom: 12px;
    h4 { margin: 0 0 6px; font-size: 13px; color: #334155; font-weight: 600; }
    pre {
      margin: 0;
      padding: 12px;
      background: #0f172a;
      color: #e2e8f0;
      border-radius: 4px;
      font-size: 12px;
      line-height: 1.6;
      overflow-x: auto;
    }
  }
}

.granularity-note {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 12px;
  padding: 8px 12px;
  border-radius: 6px;
  background: #f0fdf4;
  color: #166534;
  font-size: 13px;
}

.level-tag {
  margin-left: 8px;
}

.metrics-grid {
  margin-bottom: 16px;
}
.metric-card {
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 14px 16px;
  margin-bottom: 12px;

  &--primary { border-color: #6366f1; background: linear-gradient(135deg, #eef2ff, #fff); }
  &--stats { padding: 10px 12px; }

  .metric-label {
    font-size: 12px;
    color: #64748b;
    margin-bottom: 4px;
  }
  .metric-label.is-tip {
    display: inline-block;
    border-bottom: 1px dashed #cbd5e1;
    cursor: help;
  }
  .metric-value-big {
    font-size: 28px;
    font-weight: 700;
    color: #1e293b;
    font-family: ui-monospace, Menlo, monospace;
    line-height: 1.2;
  }
  .metric-value-median {
    font-size: 20px;
    font-weight: 600;
    color: #1e293b;
    font-family: ui-monospace, Menlo, monospace;
    &.good { color: #16a34a; }
    &.bad  { color: #dc2626; }
  }
  .metric-sub {
    font-size: 11px;
    color: #94a3b8;
    margin-top: 4px;
  }
}

.rewrite-analysis-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 14px;

  .section-title { margin: 0; }
  .section-note { margin: 0; color: #94a3b8; font-size: 12px; }
}
.rewrite-analysis-grid {
  display: grid;
  grid-template-columns: minmax(160px, 0.75fr) minmax(160px, 0.75fr) minmax(250px, 1.25fr) minmax(250px, 1.25fr);
  gap: 12px;
}
.rewrite-rate-card,
.distribution-panel {
  min-width: 0;
  padding: 14px 16px;
  border: 1px solid #e2e8f0;
  border-radius: 7px;
  background: #f8fafc;
}
.rewrite-rate-card {
  &.has-fallback {
    border-color: #fcd34d;
    background: #fffbeb;
    .rewrite-rate-value { color: #b45309; }
  }
  .metric-label { display: flex; align-items: center; gap: 4px; }
  .metric-help { color: #94a3b8; cursor: help; }
}
.rewrite-rate-value {
  margin: 8px 0 4px;
  color: #4f46e5;
  font: 700 26px/1.2 ui-monospace, Menlo, monospace;
  font-variant-numeric: tabular-nums;
}
.distribution-title {
  margin-bottom: 10px;
  color: #475569;
  font-size: 12px;
  font-weight: 600;
}
.distribution-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 25px;
  font-size: 12px;
}
.distribution-label {
  flex: 0 0 78px;
  color: #64748b;
  white-space: nowrap;
}
.distribution-track {
  flex: 1;
  height: 5px;
  overflow: hidden;
  border-radius: 3px;
  background: #e2e8f0;
}
.distribution-fill {
  height: 100%;
  border-radius: inherit;
  background: #6366f1;
}
.distribution-track--strategy .distribution-fill { background: #0ea5e9; }
.distribution-value {
  flex: 0 0 38px;
  color: #334155;
  text-align: right;
  font-family: ui-monospace, Menlo, monospace;
  font-variant-numeric: tabular-nums;
}

.section-card {
  background: #fff;
  border-radius: 8px;
  padding: 16px 20px;
  margin-bottom: 16px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}
.case-dialog-toolbar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  margin-bottom: 12px;
  .case-filters { display: flex; align-items: center; gap: 12px; }
  .switch-hint { display: inline-flex; }
}
.case-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
.case-table-note {
  margin: -4px 0 12px;
  font-size: 12px;
  color: #64748b;
  line-height: 1.7;
}
.inline-tag {
  display: inline-block;
  margin: 0 2px;
  padding: 0 6px;
  border: 1px solid #86efac;
  border-radius: 4px;
  color: #16a34a;
  background: #f0fdf4;
  font-size: 11px;
  line-height: 18px;

  &.inline-tag--strong {
    background: #16a34a;
    border-color: #16a34a;
    color: #fff;
  }
}
.section-title {
  font-size: 16px;
  font-weight: 600;
  color: #1e293b;
  margin: 0 0 12px;
}

.k-table :deep(.el-table__cell) { padding-top: 10px; padding-bottom: 10px; }
.k-table td:nth-child(2) { background: #f8fafc; font-variant-numeric: tabular-nums; }

.placeholder-card {
  background: #fff;
  border-radius: 8px;
  padding: 40px 20px;
  text-align: center;
  color: #64748b;
  margin-bottom: 16px;

  p { margin: 8px 0; }
  .error-detail { color: #dc2626; font-size: 13px; }

  &--loading .spin { color: #6366f1; animation: spin 1.2s linear infinite; }
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to   { transform: rotate(360deg); }
}

.cases-table {
  :deep(.el-table__cell) { vertical-align: middle; }
}
.query-cell {
  font-size: 14px;
  color: #1e293b;
  .query-tags { margin-top: 4px; display: flex; gap: 4px; flex-wrap: wrap; }
}
.muted-text { color: #94a3b8; font-size: 13px; }
.error-text { color: #dc2626; font-size: 13px; }
.metric-help {
  max-height: 62vh;
  overflow-y: auto;
  padding-right: 6px;
}
.metric-help-group + .metric-help-group {
  margin-top: 20px;
}
.metric-help-group-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding-bottom: 8px;
  margin-bottom: 10px;
  border-bottom: 1px solid #e2e8f0;
}
.metric-help-group-title {
  font-size: 14px;
  font-weight: 600;
  color: #1e293b;
  white-space: nowrap;
}
.metric-help-group-desc {
  font-size: 12px;
  line-height: 1.6;
  color: #94a3b8;
}
.metric-help-item + .metric-help-item {
  margin-top: 12px;
}
.metric-help-name {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin-bottom: 2px;
}
.metric-help-name-text {
  font-size: 13px;
  font-weight: 600;
  color: #334155;
}
.metric-help-en {
  font-size: 11px;
  color: #94a3b8;
  letter-spacing: 0.3px;
}
.metric-help-calc {
  font-size: 13px;
  line-height: 1.7;
  color: #475569;
}
.metric-help-note {
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.6;
  color: #94a3b8;
}
.th-hint {
  border-bottom: 1px dashed #cbd5e1;
  cursor: help;
}
.rank-badge {
  display: inline-block;
  padding: 2px 10px;
  border-radius: 10px;
  background: #eef2ff;
  color: #4f46e5;
  font-weight: 600;
  font-size: 12px;
}

.case-expand-content {
  padding: 12px 16px;
  background: #f8fafc;
  border-radius: 6px;

  .expand-hint {
    margin-bottom: 8px;
    font-size: 12px;
    color: #64748b;
  }

  .recall-legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 14px;
    padding: 8px 10px;
    background: #fff;
    border: 1px dashed #e2e8f0;
    border-radius: 6px;
  }
  .recall-legend .legend-title {
    font-weight: 600;
    color: #475569;
  }
  .recall-legend .legend-item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .expand-loading {
    display: flex;
    align-items: center;
    gap: 8px;
    color: #64748b;
    font-size: 13px;
  }
  .stage-share {
  display: flex;
  align-items: center;
  gap: 8px;
}

.stage-share-bar {
  flex: 1;
}

.stage-share-text {
  width: 48px;
  text-align: right;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-regular);
}

.case-stage-latency {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin: 6px 0 10px;
  font-size: 12px;
}

.case-stage-title {
  color: var(--el-text-color-secondary);
}

.case-stage-item {
  padding: 1px 8px;
  border-radius: 10px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
}

.expand-inner h4 {
    margin: 0 0 10px;
    font-size: 13px;
    color: #475569;
  }
}

.case-rewrite-info {
  margin-bottom: 12px;
  padding: 12px 14px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: #fff;
}
.case-rewrite-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  margin-bottom: 10px;

  h4 { margin: 0 4px 0 0; }
}
.rewrite-effective { color: #16a34a; font-size: 12px; }
.rewrite-query-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;

  p {
    margin: 4px 0 0;
    color: #334155;
    font-size: 13px;
    line-height: 1.55;
    overflow-wrap: anywhere;
  }
}
.rewrite-query-label {
  color: #94a3b8;
  font-size: 11px;
  white-space: nowrap;
}
.rewrite-fallback-reason {
  margin-top: 9px;
  color: #b45309;
  font-size: 12px;
}
.rewrite-query-list {
  display: flex;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 9px;
}
.retrieval-query-text {
  color: #475569;
  font-size: 12px;
  line-height: 20px;
  overflow-wrap: anywhere;
}

@media (max-width: 1200px) {
  .rewrite-analysis-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 900px) {
  .rewrite-analysis-heading { align-items: flex-start; flex-direction: column; gap: 4px; }
  .rewrite-analysis-grid,
  .rewrite-query-grid { grid-template-columns: 1fr; }
}

.recall-item {
  display: flex;
  align-items: stretch;
  gap: 10px;
  padding: 10px 12px;
  margin-bottom: 6px;
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 6px;

  .recall-rank {
    flex-shrink: 0;
    width: 36px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 700;
    color: #64748b;
    font-size: 13px;
  }
  .recall-main { flex: 1; min-width: 0; }
  .recall-source {
    font-size: 12px;
    color: #2563eb;
    margin-bottom: 2px;
    font-family: ui-monospace, Menlo, monospace;
  }
  .recall-content {
    margin-top: 6px;
    padding-top: 8px;
    border-top: 1px solid #f1f5f9;
    font-size: 13px;
    color: #334155;
    line-height: 1.65;
    overflow-wrap: anywhere;
    cursor: pointer;

    &.is-clamped {
      max-height: 4.95em;
      overflow: hidden;
    }

    :deep(p) {
      margin: 0 0 8px;

      &:last-child {
        margin-bottom: 0;
      }
    }

    :deep(h1),
    :deep(h2),
    :deep(h3),
    :deep(h4),
    :deep(h5),
    :deep(h6) {
      margin: 12px 0 6px;
      font-size: 14px;
      font-weight: 600;
      line-height: 1.5;
      color: #1e293b;

      &:first-child {
        margin-top: 0;
      }
    }

    :deep(ul) {
      list-style: disc;
    }

    :deep(ol) {
      list-style: decimal;
    }

    :deep(ul),
    :deep(ol) {
      margin: 6px 0;
      padding-left: 22px;
    }

    :deep(li) {
      margin: 3px 0;
    }

    :deep(code) {
      padding: 2px 5px;
      border-radius: 4px;
      background: #f1f5f9;
      color: #334155;
      font-family: 'Fira Code', 'Consolas', monospace;
      font-size: 12px;
    }

    :deep(pre) {
      margin: 8px 0;
      padding: 10px 12px;
      border-radius: 6px;
      background: #1e293b;
      overflow-x: auto;

      code {
        padding: 0;
        background: transparent;
        color: #e2e8f0;
        white-space: pre;
      }
    }

    :deep(blockquote) {
      margin: 8px 0;
      padding: 5px 10px;
      border-left: 3px solid #c7d2fe;
      background: #f8fafc;
      color: #64748b;
    }

    :deep(a) {
      color: #4f46e5;
      text-decoration: none;
    }

    :deep(table) {
      width: 100%;
      margin: 8px 0;
      border-collapse: collapse;
      font-size: 12px;
    }

    :deep(th),
    :deep(td) {
      padding: 5px 7px;
      border: 1px solid #e2e8f0;
      text-align: left;
    }

    :deep(th) {
      background: #f8fafc;
      font-weight: 600;
    }

    :deep(hr) {
      margin: 10px 0;
      border: none;
      border-top: 1px solid #e2e8f0;
    }
  }
  .recall-toggle {
    margin-top: 6px;
    padding: 0;
    border: none;
    background: transparent;
    color: #2563eb;
    font-size: 12px;
    cursor: pointer;
  }
  .recall-score {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    padding: 0 10px;
    font-family: ui-monospace, Menlo, monospace;
    font-weight: 600;
    color: #475569;
    border-left: 1px solid #e2e8f0;
    &.is-hit { color: #16a34a; }
    &.is-content-hit { color: #d97706; }
  }
}
</style>

<style scoped lang="scss">
.semantic-section { margin-top: 16px; }
.semantic-heading { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.semantic-actions { display: flex; align-items: center; gap: 8px; }
.semantic-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(168px, 1fr)); gap: 14px; margin: 16px 0 12px; }
.semantic-metric { padding: 14px 16px; border: 1px solid #e2e8f0; border-radius: 8px; background: #f8fafc; }
.semantic-metric-label { display: flex; flex-direction: column; gap: 2px; }
.semantic-metric-en { font-size: 11px; font-weight: 400; color: #94a3b8; letter-spacing: 0.2px; }
.semantic-value { margin-top: 6px; font-size: 22px; font-weight: 600; color: #0f172a; }
.semantic-meta { display: flex; flex-wrap: wrap; gap: 4px 10px; margin-top: 12px; line-height: 1.7; font-size: 12px; color: #64748b; }
.semantic-fingerprint { cursor: help; border-bottom: 1px dashed #cbd5e1; }
.semantic-baseline { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 10px; font-size: 12px; }
.semantic-baseline-title { font-weight: 600; color: #475569; }
.semantic-diff { padding: 2px 8px; border-radius: 999px; background: #f1f5f9; color: #475569; white-space: nowrap; }
.semantic-diff.is-better { background: #ecfdf5; color: #047857; }
.semantic-diff.is-worse { background: #fef2f2; color: #b91c1c; }
.semantic-cases { margin-top: 12px; }
.semantic-cases-pager { display: flex; justify-content: flex-end; margin-top: 14px; }
.semantic-case-list { display: flex; flex-direction: column; gap: 10px; max-height: 62vh; overflow-y: auto; padding-right: 4px; }
.semantic-case-item { padding: 14px 16px; border: 1px solid #e2e8f0; border-radius: 10px; background: #fff; }
.semantic-case-item.is-error { border-color: #fecaca; background: #fffafa; }
.semantic-case-head { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 12px; }
.semantic-case-id {
  flex: none; padding: 1px 9px; border-radius: 999px; background: #f1f5f9;
  font-size: 12px; font-weight: 600; color: #475569; line-height: 18px;
}
.semantic-case-question { font-size: 13px; line-height: 1.65; color: #0f172a; }
.semantic-case-scores { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
.semantic-case-score { padding: 8px 10px; border-radius: 8px; background: #f8fafc; text-align: center; }
.semantic-case-score-label { display: flex; flex-direction: column; gap: 1px; font-size: 11px; line-height: 1.4; color: #64748b; }
.semantic-case-score-value { margin-top: 4px; font-size: 16px; font-weight: 600; color: #0f172a; }
.semantic-case-error-line {
  margin-top: 10px; padding: 8px 10px; border-radius: 6px; background: #fef2f2;
  font-size: 12px; line-height: 1.6; color: #b91c1c; word-break: break-all;
}
@media (max-width: 760px) {
  .semantic-case-scores { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
.semantic-score.is-low { color: #d97706; font-weight: 600; }
.semantic-score.is-zero { color: #dc2626; font-weight: 600; }
.semantic-score.is-empty { color: #94a3b8; }
</style>
