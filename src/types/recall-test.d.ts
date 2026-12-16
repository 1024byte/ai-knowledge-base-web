/**
 * 检索策略
 * - hybrid：混合检索（向量 + BM25 融合）
 * - vector：仅向量检索
 * - bm25：仅 BM25 关键词检索
 */
export type RetrievalStrategy = 'hybrid' | 'vector' | 'bm25'

/**
 * Rerank 挂载阶段（仅 hybrid 生效）
 * - fuse_rerank：先 RRF 融合再精排（默认）
 * - rerank_fuse：两路各自精排后再 RRF（实验）
 */
export type RerankStage = 'fuse_rerank' | 'rerank_fuse'

/**
 * 最终结果实际使用的分数口径
 * - cosine：余弦相似度（0~1）
 * - bm25_normalized：按本批最高分归一化的 BM25（0~1）
 * - rrf：RRF 排序分（数值很小，约 0~0.03）
 * - rerank_logits：Cross-Encoder 精排分（可能为负）
 */
export type RecallScoreType = 'cosine' | 'bm25_normalized' | 'rrf' | 'rerank_logits' | 'multi_query'

/**
 * 查询改写路径
 * - LLM_REWRITE：大模型改写
 * - L1_RULE：固定规则映射（LLM 关闭或失败时降级）
 * - NONE：未改写
 */
export type RewritePath = 'LLM_REWRITE' | 'L1_RULE' | 'LLM_FALLBACK' | 'NONE'

/** 召回测试请求体 */
export interface RecallTestRequest {
  /** 测试问题 */
  query: string
  /** 待检索的知识库 ID 列表 */
  kbIds: number[]
  /** 待检索的文档 ID 列表（为空表示所选知识库下全部文档） */
  documentIds: number[]
  /** 检索策略，默认 hybrid */
  strategy: RetrievalStrategy
  /** 返回数量（Top-K），默认 5 */
  topK: number
  /** 向量余弦相似度阈值（0~1），仅 vector / hybrid 的向量路生效，默认 0.3 */
  threshold: number
  /** BM25 相对分数阈值（0~1），0 表示不过滤，默认 0 */
  bm25Threshold: number
  /** RRF 平滑系数 K，仅 hybrid 生效，默认 60 */
  rrfK: number
  /** 是否启用 Rerank 重排序，默认 false，hybrid / vector / bm25 均生效 */
  enableRerank: boolean
  /** Rerank 阈值（logits，通常 -20~20），低于该得分的片段将被过滤，默认 -4.5 */
  rerankThreshold: number
  /** 候选池倍数（1~10），召回候选数 = topK × 倍数，默认后端 3 */
  candidateMultiplier?: number
  /** 候选池上限（1~500），默认后端 100 */
  maxCandidates?: number
  /** 安全上限（运维级，1~300），仅本次测试生效；不传则使用参数管理 rerank.maxDocs（默认 15）。与 candidateCount 取较小值 */
  rerankMaxDocs?: number
  /** Rerank 候选池（1~300），实际送入 Cross-Encoder 的候选条数；不传则使用参数管理 rerank.candidateCount（默认 10）。须 ≥ topN，否则结果条数达不到 topN */
  candidateCount?: number
  /** 最终返回数量（1~50），不传则等于 topK */
  topN?: number
  /** Rerank 挂载阶段，仅 hybrid 生效，默认 fuse_rerank */
  rerankStage?: RerankStage
  /** 排除关键词（与生产链路阶段2 一致） */
  excludeKeywords?: string[]
  /** 是否启用查询改写：不传 = 跟随参数管理 queryRewrite.enabled；true/false 仅覆盖本次测试 */
  enableRewrite?: boolean
  /** 是否返回父块视图（召回测试前端固定开启，评测链路不传） */
  includeParentView?: boolean
}

/** 单条召回结果 */
export interface RecallResultItem {
  /** 片段 ID（切片表真实主键，用于「前往编辑」跳转） */
  chunkId: number
  /** 文档 ID（用于「前往编辑」跳转） */
  documentId: number
  /** 来源文档名（含扩展名） */
  source: string
  /** 所属知识库名称 */
  kbName: string
  /** 片段文本内容 */
  content: string
  /** 该项在所属列表中的原始分：fusion 为 RRF 分，vector 为余弦相似度，bm25 为归一化 BM25，rerank 为粗排基准分 */
  score: number
  /** 向量召回排名（仅 fusion 结果有意义，单路未命中为 null） */
  vectorRank: number | null
  /** BM25 召回排名（仅 fusion 结果有意义，单路未命中为 null） */
  bm25Rank: number | null
  /** Rerank 精排得分（Cross-Encoder logits，可能为负数），仅 rerank / final 列表有意义 */
  rerankScore: number | null
  /** 粗排排名（1-based），仅 rerank 列表有意义 */
  coarseRank: number | null
  /** 精排排名（1-based），仅 rerank 列表有意义 */
  rerankRank: number | null
}

/** 漏斗生效值回显：召回 → 精排 → 返回 各闸门的实际数值 */
export interface RetrievalLimits {
  /** 每路召回条数（召回闸门） */
  retrieveTopK: number
  /** 生效的 Rerank 候选池（0 = 不额外限制） */
  candidateCount: number
  /** 生效的安全上限 rerank.maxDocs */
  maxDocs: number
  /** 实际送入精排条数；未开启精排时为 0 */
  rerankInput: number
  /** 精排 + 阈值过滤后剩余条数；未开启精排时为 0 */
  rerankOutput: number
  /** 目标返回数 topN */
  topN: number
  /** 实际最终条数 */
  finalCount: number
  /** 结果条数被哪道闸门限制；NONE 表示已达标 */
  truncatedBy: 'NONE' | 'RECALL' | 'CANDIDATE_COUNT' | 'MAX_DOCS' | 'THRESHOLD'
}

/** 召回测试响应 data（apiClient 已解包 Result.data） */
export interface RecallTestResult {  /** 回显测试问题（原始 query） */
  query: string
  /** 实际用于检索的 query（改写生效时与 query 不同） */
  rewrittenQuery: string
  /** 是否执行了查询改写流程 */
  rewriteApplied: boolean
  /** 改写耗时（毫秒），未执行为 null */
  rewriteMs: number | null
  /** 改写路径：LLM_REWRITE / L1_RULE / LLM_FALLBACK / NONE */
  rewritePath: RewritePath
  /** 进入改写链路前的原始查询 */
  originalQuery?: string | null
  /** 命中的改写策略 */
  rewriteStrategy?: 'DIRECT' | 'RESOLVE_ONLY' | 'SIMPLE_REWRITE' | null
  /** 是否发生实质性改写并影响检索 query */
  rewriteEffective?: boolean | null
  /** LLM 回退原因，未回退为 null */
  fallbackReason?: string | null
  /** 实际参与召回的查询列表，主查询在前 */
  retrievalQueries?: string[]
  /** 改写保真度（0~1） */
  rewriteConfidence: number
  /** 改写产生的子查询（仅展示，本次未展开检索） */
  rewriteSubQueries: string[]
  /** 改写生效的排除关键词 */
  rewriteExcludeKeywords: string[]
  /** 本次检索策略 */
  strategy: RetrievalStrategy
  /** 总耗时（毫秒，含改写耗时） */
  totalMs: number
  /** 向量检索耗时（毫秒） */
  vectorMs: number | null
  /** BM25 检索耗时（毫秒） */
  bm25Ms: number | null
  /** BM25 原始候选数（Top-K 截断后、阈值过滤前）；多查询未展开分路时为 null */
  rawBm25Count: number | null
  /** BM25 阈值过滤后的候选数；多查询未展开分路时为 null */
  bm25FilteredCount: number | null
  /** Rerank 重排序耗时（毫秒） */
  rerankMs: number | null
  /** 本次是否实际执行了 Rerank（用户开启但候选为空时为 false） */
  rerankApplied: boolean
  /** 本次实际生效的精排候选数（开启 Rerank 时决定结果条数上限） */
  candidateCount?: number | null
  /** 本次实际生效的精排候选上限（测试覆盖值或参数管理 rerank.maxDocs） */
  rerankMaxDocs?: number | null
  /** 漏斗生效值回显：用于界面展示真实数值并解释结果条数被哪道闸门限制 */
  retrievalLimits?: RetrievalLimits | null
  /** 本次最终结果实际使用的分数口径 */
  scoreType: RecallScoreType
  /** BM25 分词结果，vector 策略为空数组 */
  tokens: string[]
  /** 各路召回结果 */
  results: {
    /** 最终结果，展示主表应优先使用该字段 */
    final: RecallResultItem[]
    fusion: RecallResultItem[]
    vector: RecallResultItem[]
    bm25: RecallResultItem[]
    rerank: RecallResultItem[]
  }
  /** 父块视图：按父块对最终结果分组，未开启父块视图时为空数组 */
  parentGroups?: ParentChunkGroup[]
  /** 未归属任何父块的命中切片数 */
  parentViewUngrouped?: number
}

/** 父块视图中的命中切片 */
export interface ParentHitItem {
  /** 片段 ID（切片表真实主键） */
  chunkId: number
  /** 片段文本内容 */
  content: string
  /** 该项在最终结果中的得分，口径同 scoreType */
  score: number
  /** 精排得分，未执行精排为 null */
  rerankScore: number | null
  /** 在最终结果中的排名（1-based） */
  finalRank: number
}

/** 父块视图中未被召回的兄弟切片 */
export interface SiblingChunkItem {
  /** 片段 ID */
  chunkId: number
  /** 片段序号（从 0 开始） */
  chunkIndex: number
  /** 片段文本内容 */
  content: string
  /** Token 估算值 */
  tokenCount: number
  /** 是否启用：false 表示该片段被人工停用，本身不参与检索 */
  enabled: boolean
}

/** 父块分组：命中切片按所属父块聚合，附带未被召回的兄弟切片 */
export interface ParentChunkGroup {
  /** 父块主键 */
  parentChunkId: number
  /** 父块在文档内的序号，父块记录缺失时为 null */
  parentIndex: number | null
  /** 父块标题路径 */
  contextPrefix: string | null
  /** 父块 Token 估算值 */
  tokenCount: number | null
  /** 所属文档 ID */
  documentId: number | null
  /** 来源文档名（含扩展名） */
  source: string | null
  /** 该父块被召回的切片数 */
  hitCount: number
  /** 该父块下未被召回的兄弟切片数 */
  siblingCount: number
  /** 命中的切片，按最终结果排名升序 */
  hits: ParentHitItem[]
  /** 未被召回的兄弟切片，按片段序号升序 */
  siblings: SiblingChunkItem[]
}
