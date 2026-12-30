/** 系统看板 · Token 消耗统计 */

export interface TokenUsageSummary {
  /** 云端计费 token 总量（对账口径） */
  cloudTokens: number
  /** 全部 token 总量（含本地推理） */
  allTokens: number
  calls: number
  /** 估算记录条数（模型未返回 usage 的兜底值） */
  estimatedCalls: number
  /** 估算记录占比 0~1 */
  estimatedRatio: number
}

export interface TokenUsageBizRow {
  bizType: string
  calls: number
  totalTokens: number
  cloudTokens: number
  avgLatencyMs: number
}

export interface TokenUsageModelRow {
  /** 模型名（如 qwen-plus / gpt-4o-mini），历史数据缺失时为 UNKNOWN */
  modelName: string
  /** 该模型对应的接入方式，仅作来源标注 */
  provider: string
  calls: number
  totalTokens: number
}

export interface TokenUsageDailyRow {
  statDate: string
  calls: number
  totalTokens: number
}

export interface TokenUsageStats {
  startDate: string
  endDate: string
  summary: TokenUsageSummary
  byBiz: TokenUsageBizRow[]
  byModel: TokenUsageModelRow[]
  /** 估算记录明细（未拿到模型真实 usage 的调用，按模型 + 接入方式聚合） */
  estimatedByModel: TokenUsageModelRow[]
  daily: TokenUsageDailyRow[]
}
