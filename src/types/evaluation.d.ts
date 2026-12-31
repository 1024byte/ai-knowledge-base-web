import type { RecallTestResult } from './recall-test'

/** 评测运行状态 */
export type EvalRunState =
  | 'PENDING'
  | 'RUNNING'
  | 'SUCCESS'
  | 'FAILED'
  | 'CANCELED'

/** 评测集（列表） */
export interface EvalDatasetVO {
  id: number
  kbId: number
  kbName: string
  name: string
  description: string | null
  caseCount: number
  /** 已人工确认、可参与跑批的 Case 数 */
  reviewedCaseCount?: number
  lastRunAt: string | null
  lastRunState: EvalRunState | null
  createdAt: string
  updatedAt: string
}

/** Case（评测集用例） */
export interface EvalCaseVO {
  id: number
  query: string
  relevantDocumentIds: number[]
  relevantChunkIds: number[]
  /** 标准答案，用于生成层评测 */
  referenceAnswer: string | null
  /** 题型；空表示未分类 */
  caseType?: string | null
  /** 是否已人工确认；自动生成的 Case 为 false */
  reviewed?: boolean
  relevantDocuments: Array<{ id: number; name: string }>
  tags: string[]
  sortOrder: number
  createdAt: string
}

/** 评测集详情（含 cases） */
export interface EvalDatasetDetailVO extends EvalDatasetVO {
  cases: EvalCaseVO[]
}

/** 评测集列表查询参数 */
export interface EvalDatasetQuery {
  kbId?: number
  keyword?: string
}

/** Case 新增 / 修改请求体 */
export interface EvalCaseRequest {
  query?: string
  relevantDocumentIds?: number[]
  /** 证据切片；为空表示按文档级口径评测 */
  relevantChunkIds?: number[]
  /** 标准答案，用于生成层评测 */
  referenceAnswer?: string
  /** 题型；空串表示清空 */
  caseType?: string
  tags?: string[]
  sortOrder?: number
}

/** 生成任务中被跳过的片段明细 */
export interface EvalSkippedChunkVO {
  documentId: number
  documentName: string
  chunkId: number
  chunkIndex: number
  reason: string
  /** 片段正文摘要，便于定位 */
  preview: string
}

/** Case 自动生成任务（后台异步执行，前端轮询进度） */
export interface EvalGenerateTaskVO {
  id: number
  datasetId: number
  state: EvalRunState
  /** 取样后待处理的片段总数 */
  totalChunks: number
  processedChunks: number
  generatedCount: number
  skippedChunks: number
  totalDocs: number
  skippedDocs: number
  /** 被跳过片段的明细，用于弹窗列出哪条被跳过及原因 */
  skippedDetail: EvalSkippedChunkVO[]
  chunksPerDoc: number
  questionsPerChunk: number
  /** 生成计划快照；旧任务为 null */
  planConfig?: EvalGeneratePlanVO | null
  errorMessage: string | null
  createdAt: string | null
  finishedAt: string | null
}

/** 生成计划快照 */
export interface EvalGeneratePlanVO {
  answerPolicy?: { mode: 'ALL' | 'RATIO' | 'NONE'; ratio?: number }
}

/** Run 创建请求体（enableRewrite 已由前端展开为布尔值） */
export interface EvalRunCreateRequest {
  datasetId: number
  name: string
  strategy: 'hybrid' | 'vector' | 'bm25'
  topK: number
  threshold?: number
  bm25Threshold?: number
  rrfK?: number
  enableRerank: boolean
  rerankStage?: 'fuse_rerank' | 'rerank_fuse'
  rerankThreshold?: number
  rerankMaxDocs?: number
  candidateMultiplier?: number
  maxCandidates?: number
  topN?: number
  enableRewrite: boolean
  /** 是否启用生成层评测：检索后调用 LLM 生成答案并计算答案覆盖率 */
  enableAnswerGeneration?: boolean
  /** 是否启用系统级拒答判定（证据不足时直接拒答） */
  enableRefusal?: boolean
}

/** Run 配置快照 */
export interface EvalRunConfig {
  strategy: 'hybrid' | 'vector' | 'bm25'
  topK: number
  threshold?: number
  bm25Threshold?: number
  rrfK?: number
  enableRerank: boolean
  rerankStage?: string
  rerankThreshold?: number
  rerankMaxDocs?: number
  candidateMultiplier?: number
  maxCandidates?: number
  topN?: number
  enableRewrite: boolean
  /** 是否启用生成层评测 */
  enableAnswerGeneration?: boolean
  /** 是否启用系统级拒答判定 */
  enableRefusal?: boolean
}

/** 汇总指标（仅统计成功 Case；K 固定 1/3/5/10，NDCG 只有 @10） */
export interface EvalMetricsSummary {
  hitRate: Record<string, number>
  recall: Record<string, number>
  precision: Record<string, number>
  mrr: number
  ndcg: Record<string, number>
  /** 切片级指标，仅统计有证据切片标注的 Case */
  chunkHitRate?: Record<string, number> | null
  chunkRecall?: Record<string, number> | null
  chunkPrecision?: Record<string, number> | null
  chunkMrr?: number | null
  chunkNdcg?: Record<string, number> | null
  /** 内容级口径（多标签 + 子串匹配），允许命中重叠副本 */
  contentHitRate?: Record<string, number> | null
  contentRecall?: Record<string, number> | null
  contentPrecision?: Record<string, number> | null
  contentMrr?: number | null
  contentNdcg?: Record<string, number> | null
  chunkAnnotatedCount?: number
  documentLevelCount?: number
  /** 拒答评估：负样本 Case 数（tags 含 no-answer） */
  negativeCaseCount?: number | null
  /** 拒答评估：负样本中被正确拒答的 Case 数 */
  negativeRefusedCount?: number | null
  /** 拒答评估：正样本中被误拒的 Case 数 */
  falseRefusalCount?: number | null
  /** 拒答准确率 = 负样本正确拒答数 / 负样本数 */
  refusalAccuracy?: number | null
  /** 误拒率 = 正样本误拒数 / 正样本数 */
  falseRefusalRate?: number | null
  /** 拒答评估：参与统计的样本数 */
  refusalEvaluatedCount?: number | null
  avgMs: number
  p50Ms: number
  p95Ms: number
  /** 分阶段耗时：key 为 rewrite / vector / bm25 / rerank，未启用的阶段不出现 */
  stageAvgMs?: Record<string, number> | null
  stageP50Ms?: Record<string, number> | null
  stageP95Ms?: Record<string, number> | null
  /** 实际发生有效改写的成功 Case 占比；旧版本运行为 null */
  rewriteEffectiveRate: number | null
  /** LLM 改写回退到原查询的成功 Case 占比；旧版本运行为 null */
  rewriteFallbackRate: number | null
  /** 改写路径分布；旧版本运行为 null */
  rewritePathDistribution: Record<string, number> | null
  /** 按题型聚合；旧版本运行为 null */
  caseTypeMetrics?: Record<string, EvalCaseTypeMetrics> | null
  successCount: number
  failedCount: number
}

/** 单个题型的聚合指标 */
export interface EvalCaseTypeMetrics {
  caseCount: number
  hitRate?: Record<string, number> | null
  recall?: Record<string, number> | null
  mrr?: number | null
  ndcg?: Record<string, number> | null
  avgMs?: number | null
}

/** Run 列表项 */
export interface EvalRunVO {
  id: number
  datasetId: number
  datasetName: string
  kbId: number
  kbName: string
  name: string
  state: EvalRunState
  progress: number
  totalCases: number
  hitRateAt5: number | null
  /** hitRateAt5 的指标口径：内容级优先，缺失时回退切片级 / 文档级 */
  hitRateLevel?: 'CONTENT' | 'CHUNK' | 'DOCUMENT' | null
  avgMs: number | null
  totalMs: number | null
  isRelease?: boolean
  versionLabel?: string | null
  /** 该运行作为基线时的基线信息 */
  baselineId?: number | null
  baselineName?: string | null
  isDefaultBaseline?: boolean | null
  /** 当前运行 Hit Rate@5 与默认基线运行的差值 */
  deltaHitRateAt5?: number | null
  createdBy: string | null
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
}

/** Run 列表查询参数 */
export interface EvalRunQuery {
  datasetId?: number
  kbId?: number
  state?: string
  startAt?: string
  endAt?: string
  page?: number
  size?: number
}

/** Run 详情 */
export interface EvalRunDetailVO {
  id: number
  datasetId: number
  datasetName: string
  kbId: number
  kbName: string
  name: string
  state: EvalRunState
  progress: number
  totalCases: number
  successCount: number
  failedCount: number
  configSnapshot: EvalRunConfig
  paramSnapshot: Record<string, string>
  metricsSummary: EvalMetricsSummary | null
  isRelease?: boolean
  versionLabel?: string | null
  configHash?: string | null
  createdBy?: string | null
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
  errorMessage: string | null
}

/** Run Case 列表项（不含 resultSnapshot） */
export interface EvalRunCaseVO {
  id: number
  caseId: number
  query: string
  tags: string[]
  relevantDocumentIds: number[]
  relevantChunkIds?: number[]
  hitLevel?: 'DOCUMENT' | 'CHUNK' | 'NEGATIVE'
  hit: boolean
  firstHitRank: number | null
  hitAtK: Record<string, boolean>
  recallAt5: number | null
  ndcgAt10: number | null
  mrr: number | null
  chunkHit?: boolean | null
  chunkFirstHitRank?: number | null
  chunkHitAtK?: Record<string, boolean> | null
  chunkRecallAt5?: number | null
  chunkNdcgAt10?: number | null
  chunkMrr?: number | null
  /** 内容级口径：允许命中重叠副本，旧运行为 null */
  contentHit?: boolean | null
  contentFirstHitRank?: number | null
  contentHitAtK?: Record<string, boolean> | null
  contentRecallAt5?: number | null
  contentNdcgAt10?: number | null
  contentMrr?: number | null
  /** 是否触发系统级拒答 */
  refused?: boolean | null
  /** 拒答原因：NO_RESULT / TOO_FEW_EVIDENCE / LOW_RERANK_SCORE / LOW_VECTOR_SCORE */
  refusalReason?: string | null
  /** 是否为负样本 Case（tags 含 no-answer） */
  negative?: boolean
  totalMs: number | null
  /** 分阶段耗时：改写 / 向量召回 / 关键词召回 / 重排，未启用为 null */
  rewriteMs?: number | null
  vectorMs?: number | null
  bm25Ms?: number | null
  rerankMs?: number | null
  rewritePath: string | null
  rewrittenQuery: string | null
  errorMessage: string | null
}

/** Run Case 详情（含完整召回测试响应） */
/** 模型答案引用映射：[n] → 送入提示词的子切片（编号按上下文顺序，与召回排名不同） */
export interface EvalAnswerSource {
  index: number
  chunkId: number
  documentId: number
  source: string
}

export interface EvalRunCaseDetailVO extends EvalRunCaseVO {
  retrievedDocumentIds: number[]
  retrievedScores: number[]
  /** 生成层评测：标准答案 */
  referenceAnswer: string | null
  /** 生成层评测：模型生成的答案 */
  generatedAnswer: string | null
  /** 模型答案的引用映射，历史运行无此数据 */
  answerSources: EvalAnswerSource[] | null
  resultSnapshot: RecallTestResult | null
}

/** Run Case 列表查询参数 */
export interface EvalRunCaseQuery {
  page?: number
  size?: number
  onlyMissed?: boolean
  onlyFailed?: boolean
  tag?: string
}

/** 评测基线 */
export interface EvalBaselineVO {
  id: number
  datasetId: number
  datasetName: string | null
  runId: number
  runName: string | null
  versionLabel: string | null
  name: string
  remark: string | null
  tags: string[]
  source: 'MANUAL' | 'AUTO_RELEASE'
  status: 'ACTIVE' | 'ARCHIVED'
  isDefault: boolean
  createdBy: string | null
  createdAt: string
  hitRateAt5: number | null
  mrr: number | null
  ndcgAt10: number | null
  avgMs: number | null
}

/** 创建 / 修改基线请求体 */
export interface EvalBaselineRequest {
  name?: string
  remark?: string
  tags?: string[]
  isDefault?: boolean
}

/** 生成标准答案草稿请求：优先使用证据切片，未选切片时退化为关联文档 */
export interface EvalReferenceDraftRequest {
  query: string
  relevantChunkIds?: number[]
  relevantDocumentIds?: number[]
}

/** 反推问题草稿请求：以所选证据切片为唯一依据 */
export interface EvalQueryDraftRequest {
  relevantChunkIds: number[]
  /** 出题题型；留空或传 fact 表示自动（单点事实型），可选 process/comparison/multi-hop/negative-statement */
  caseType?: string
}

/** 语义评分指标均值 */
export interface EvalSemanticMetricAvg {
  key: string
  label: string
  avg: number | null
  count: number
}

/** 语义评分基线差异 */
export interface EvalSemanticMetricDiff {
  key: string
  label: string
  current: number | null
  baseline: number | null
  diff: number | null
}

/** 语义评分逐 Case 分数 */
export interface EvalSemanticCaseScore {
  caseId: number
  query?: string | null
  /** 指标键 → 分数；未返回有效分数的指标不出现 */
  scores: Record<string, number | null>
  /** 该 Case 的失败原因 */
  error?: string | null
}

export type EvalSemanticState = 'NONE' | 'PENDING' | 'RUNNING' | 'SUCCESS' | 'FAILED' | 'CANCELED'

/** 语义评分结果（RAGAS 侧车，独立观察指标，不参与加权总分） */
export interface EvalSemanticResultVO {
  enabled: boolean
  taskId?: number | null
  state: EvalSemanticState
  totalCases?: number
  processedCases?: number
  scoredCases?: number
  skippedCases?: number
  failedCases?: number
  /** 因缺少标准答案被排除在语义均值之外的 Case 数 */
  missingReferenceCases?: number | null
  coverage?: number | null
  judgeModel?: string | null
  judgeVersion?: string | null
  /** 旧口径 16 位摘要，仅保留展示 */
  promptHash?: string | null
  /** 64 位判官提示词指纹（sha256）：与基线一致才允许对比 */
  promptFingerprint?: string | null
  /** 指纹口径版本，如 prompt-v2；与基线不同即视为不可比 */
  fingerprintVersion?: string | null
  /** 覆写层版本快照：prompt key → 版本号 */
  judgePromptVersions?: Record<string, string> | null
  ragasVersion?: string | null
  errorMessage?: string | null
  metrics: EvalSemanticMetricAvg[]
  cases: EvalSemanticCaseScore[]
  baselineMetrics: EvalSemanticMetricDiff[]
  comparable?: boolean | null
  compareHint?: string | null
  createdAt?: string | null
  finishedAt?: string | null
}

/** 单指标对比差异 */
export interface EvalMetricDiffVO {
  key: string
  label: string
  current: number | null
  baseline: number | null
  diff: number | null
  changeRate: number | null
  direction: 'UP' | 'DOWN' | 'FLAT' | 'UNKNOWN'
  betterWhen: 'HIGHER' | 'LOWER' | 'NEUTRAL'
  unit: 'RATIO' | 'MS'
  /** 该行取值所用口径 */
  level: 'DOCUMENT' | 'CHUNK'
  anomaly: boolean
}

/** 优化优先级建议 */
export interface EvalPriorityVO {
  priority: 'P0' | 'P1' | 'P2'
  metric: string
  label: string
  reason: string
  action: string
}

/** Case 级差异 */
export interface EvalCaseDiffVO {
  improved: number
  regressed: number
  unchanged: number
  added: number
  missing: number
  regressedCases: Array<{
    caseId: number
    query: string
    baselineRank: number | null
    currentRank: number | null
  }>
}

/** 对比报告 */
export interface EvalComparisonVO {
  currentRunId: number
  baselineId: number | null
  baselineRunId: number | null
  baselineName: string | null
  comparable: boolean
  reason: string | null
  verdict: 'IMPROVED' | 'STABLE' | 'DEGRADED' | 'UNKNOWN'
  verdictText: string
  score: number
  hasCriticalRegression: boolean
  sampleSize: number | null
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | null
  /** 本次对比实际采用的口径 */
  metricLevel: 'DOCUMENT' | 'CHUNK' | 'CONTENT' | null
  /** 对照口径：内容级对比时为切片级，切片级对比时为文档级 */
  diagnosticLevel?: 'DOCUMENT' | 'CHUNK' | null
  /** 当前运行的切片标注覆盖率，0~1 */
  chunkCoverage: number | null
  chunkAnnotatedCount: number | null
  documentLevelCount: number | null
  warnings: string[]
  metrics: EvalMetricDiffVO[]
  /** 文档级对照指标，仅用于诊断归因 */
  documentMetrics: EvalMetricDiffVO[]
  /** 阶段耗时对比：改写 / 向量召回 / 关键词召回 / 重排 */
  stageMetrics?: EvalMetricDiffVO[]
  priorities: EvalPriorityVO[]
  caseDiff: EvalCaseDiffVO | null
}

/** 消融报告中的单指标取值与基线差值 */
export interface EvalAblationMetricValue {
  current: number | null
  baseline: number | null
  delta: number | null
  unit: 'RATIO' | 'MS'
  noisy: boolean
}

export interface EvalAblationCaseChange {
  caseId: number
  query: string
  baselineRank: number | null
  currentRank: number | null
}

export interface EvalAblationCaseDiff {
  metricLevel: 'DOCUMENT' | 'CHUNK' | 'CONTENT'
  improved: number
  regressed: number
  unchanged: number
  added: number
  missing: number
  improvedCases: EvalAblationCaseChange[]
  regressedCases: EvalAblationCaseChange[]
}

export interface EvalAblationRunVO {
  runId: number
  name: string
  createdAt: string
  configSnapshot: EvalRunConfig
  rerankModel: string | null
  sampleSize: number
  metrics: Record<string, EvalAblationMetricValue>
  caseDiff: EvalAblationCaseDiff | null
}

export interface EvalAblationConfigChange {
  key: string
  label: string
  fromValue: string
  toValue: string
}

export interface EvalAblationTransitionVO {
  fromRunId: number
  toRunId: number
  fromRunName: string
  toRunName: string
  metricLevel: 'DOCUMENT' | 'CHUNK' | 'CONTENT'
  description: string
  clean: boolean
  attribution: string
  configChanges: EvalAblationConfigChange[]
  metricDeltas: Record<string, number | null>
}

/** 多 Run 消融对比报告 */
export interface EvalAblationVO {
  datasetId: number
  datasetName: string | null
  baselineRunId: number
  sampleSize: number
  minSampleSize: number
  noiseThreshold: number
  warnings: string[]
  runs: EvalAblationRunVO[]
  transitions: EvalAblationTransitionVO[]
}

/** 分页结果 */
export interface EvalPageResult<T> {
  total: number
  list: T[]
}
