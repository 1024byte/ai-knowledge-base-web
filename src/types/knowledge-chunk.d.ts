export interface SavedChunkMetadata {
  content_type?: string
  parent_index?: string
  parent_chunk_id?: string
  [key: string]: string | undefined
}

export interface SavedChunkItem {
  id: number
  index: number
  text: string
  tokenCount: number
  enabled: boolean
  vectorStatus: number
  vectorStatusText: string
  vectorError?: string | null
  updatedAt?: string
  contextPrefix: string
  metadata: SavedChunkMetadata
}

export interface ChunkVectorStatus {
  chunkId: number
  vectorStatus: number
  vectorStatusText: string
  vectorError?: string | null
  updatedAt?: string
  updatedAt?: string
}

export interface ChunkListResponse {
  documentId: number
  fileName: string
  totalChunks: number
  chunks: SavedChunkItem[]
}

export interface EditChunkRequest {
  text?: string | null
  contextPrefix?: string | null
  contentType?: string | null
}

export interface MergeChunksRequest {
  documentId: number
  chunkIds: number[]
}

export interface SplitChunkRequest {
  documentId: number
  chunkId: number
  texts: string[]
}

export interface SetChunksEnabledRequest {
  chunkIds: number[]
  enabled: boolean
}