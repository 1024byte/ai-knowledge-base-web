export interface KnowledgeBaseItem {
  id: number
  name: string
  description: string
  /** null 表示继承参数管理全局值 */
  chunkLength: number | null
  /** null 表示继承参数管理全局值 */
  overlapLength: number | null
  status: number
  createdAt: string
  updatedAt: string
  splitStrategy: string
  /** 当前登录用户在该知识库中的角色，null 表示无权限 */
  myRole?: string | null
}

export interface KnowledgeBaseCreateRequest {
  name: string
  description?: string
  chunkLength?: number | null
  overlapLength?: number | null
  inheritChunking?: boolean
  splitStrategy?: string
}

export interface KnowledgeBaseUpdateRequest {
  name?: string
  description?: string
  chunkLength?: number | null
  overlapLength?: number | null
  inheritChunking?: boolean
  splitStrategy?: string
}

export interface KnowledgeBaseListParams {
  page?: number
  pageSize?: number
  name?: string
  status?: number
}

/** 问答范围选择项：仅当前用户可见且已启用的知识库 */
export interface KnowledgeBaseOption {
  id: number
  name: string
}

/** 切片预览请求 */
export interface ChunkPreviewRequest {
  text: string
  chunkLength?: number | null
  overlapLength?: number | null
  splitStrategy?: string
  limit?: number
}

export interface ChunkPreviewItem {
  index: number
  tokens: number
  text: string
  /** 该切片是否由硬切产生（原文过长且缺少可切分边界） */
  hardSplit: boolean
}

/** 切片预览结果：含本次实际生效的尺寸方案 */
export interface ChunkPreviewResult {
  maxTokens: number
  overlapTokens: number
  /** 自动推导的最小块，非用户配置 */
  minTokens: number
  /** 实际正文切分目标 = maxTokens - overlapTokens */
  effectiveMaxTokens: number
  totalChunks: number
  /** 其中由单句超长硬切产生的切片数 */
  hardSplitChunks: number
  truncated: boolean
  chunks: ChunkPreviewItem[]
}