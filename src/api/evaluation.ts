import axios from 'axios'
import apiClient from './index'
import { getToken } from '@/utils/auth'
import type {
  EvalAblationVO,
  EvalBaselineRequest,
  EvalBaselineVO,
  EvalCaseRequest,
  EvalReferenceDraftRequest,
  EvalQueryDraftRequest,
  EvalComparisonVO,
  EvalDatasetDetailVO,
  EvalDatasetQuery,
  EvalDatasetVO,
  EvalGenerateTaskVO,
  EvalPageResult,
  EvalRunCaseDetailVO,
  EvalRunCaseQuery,
  EvalRunCaseVO,
  EvalRunCreateRequest,
  EvalRunDetailVO,
  EvalRunQuery,
  EvalRunVO,
  EvalSemanticResultVO
} from '@/types/evaluation'

const BASE = '/evaluation'

/** 二进制下载（导出接口返回文件流，不走 Result 包装，需绕过拦截器） */
async function download(path: string, fallbackName: string) {
  const baseURL = import.meta.env.VITE_API_BASE_URL || ''
  const token = getToken()
  const resp = await axios.get(`${baseURL}${path}`, {
    responseType: 'blob',
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  })

  let fileName = fallbackName
  const disposition = resp.headers['content-disposition'] as string | undefined
  const matched = disposition?.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)
  if (matched?.[1]) fileName = decodeURIComponent(matched[1])

  const url = window.URL.createObjectURL(new Blob([resp.data]))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.URL.revokeObjectURL(url)
}

export const evalApi = {
  // ---------- 评测集 ----------
  getDatasets: (params?: EvalDatasetQuery): Promise<EvalDatasetVO[]> =>
    apiClient.get(`${BASE}/datasets`, { params }),

  getDataset: (id: number): Promise<EvalDatasetDetailVO> =>
    apiClient.get(`${BASE}/datasets/${id}`),

  createDataset: (data: { kbId: number; name: string; description?: string }): Promise<{ id: number }> =>
    apiClient.post(`${BASE}/datasets`, data),

  updateDataset: (id: number, data: { name?: string; description?: string }): Promise<null> =>
    apiClient.put(`${BASE}/datasets/${id}`, data),

  deleteDataset: (id: number): Promise<null> =>
    apiClient.delete(`${BASE}/datasets/${id}`),

  // ---------- Case ----------
  addCase: (datasetId: number, data: EvalCaseRequest): Promise<{ id: number }> =>
    apiClient.post(`${BASE}/datasets/${datasetId}/cases`, data),

  addCasesBatch: (datasetId: number, cases: EvalCaseRequest[]): Promise<{ imported: number; failed: number }> =>
    apiClient.post(`${BASE}/datasets/${datasetId}/cases/batch`, { cases }),

  updateCase: (datasetId: number, caseId: number, data: EvalCaseRequest): Promise<null> =>
    apiClient.put(`${BASE}/datasets/${datasetId}/cases/${caseId}`, data),

  deleteCase: (datasetId: number, caseId: number): Promise<null> =>
    apiClient.delete(`${BASE}/datasets/${datasetId}/cases/${caseId}`),

  /** 批量确认自动生成的 Case，确认后才参与正式跑批 */
  reviewCases: (datasetId: number, caseIds: number[]): Promise<{ reviewed: number }> =>
    apiClient.post(`${BASE}/datasets/${datasetId}/cases/review`, { caseIds }),

  /** 基于证据切片生成标准答案草稿：只返回文本，不落库，需用户校对后保存 */
  generateReferenceDraft: (
    datasetId: number,
    data: EvalReferenceDraftRequest
  ): Promise<{ answer: string }> =>
    apiClient.post(`${BASE}/datasets/${datasetId}/cases/reference-draft`, data),

  /** 基于证据切片反推问题草稿：只返回文本与生效题型，不落库，需用户校对后保存 */
  generateQueryDraft: (
    datasetId: number,
    data: EvalQueryDraftRequest
  ): Promise<{ query: string; caseType?: string | null }> =>
    apiClient.post(`${BASE}/datasets/${datasetId}/cases/query-draft`, data),

  /** 提交生成任务，立即返回 taskId；生成过程在后台执行，需轮询 getGenerateTask */
  generateCases: (datasetId: number, data: {
    documentIds?: number[]
    chunksPerDoc?: number
    questionsPerChunk?: number
    answerPolicy?: { mode: 'ALL' | 'RATIO' | 'NONE'; ratio?: number }
  }): Promise<{ taskId: number; notice?: string }> =>
    apiClient.post(`${BASE}/datasets/${datasetId}/cases/generate`, data),

  getGenerateTask: (taskId: number): Promise<EvalGenerateTaskVO> =>
    apiClient.get(`${BASE}/generate-tasks/${taskId}`),

  cancelGenerateTask: (taskId: number): Promise<null> =>
    apiClient.post(`${BASE}/generate-tasks/${taskId}/cancel`),

  // ---------- 语义评分（RAGAS 侧车，独立观察指标） ----------
  /** 查询最近一次语义评分任务与结果；无任务时 state=NONE */
  getSemantic: (runId: number): Promise<EvalSemanticResultVO> =>
    apiClient.get(`${BASE}/runs/${runId}/semantic`),

  /** 触发语义评分，后台异步执行，需轮询 getSemantic */
  startSemantic: (runId: number): Promise<{ taskId: number }> =>
    apiClient.post(`${BASE}/runs/${runId}/semantic`),

  cancelSemanticTask: (taskId: number): Promise<null> =>
    apiClient.post(`${BASE}/semantic-tasks/${taskId}/cancel`),

  importCases: (datasetId: number, file: File): Promise<{ imported: number; failed: number; message?: string }> => {
    const formData = new FormData()
    formData.append('file', file)
    return apiClient.post(`${BASE}/datasets/${datasetId}/import`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
  },

  exportDataset: (datasetId: number) =>
    download(`${BASE}/datasets/${datasetId}/export`, `evaluation-dataset-${datasetId}.json`),

  // ---------- 运行 ----------
  createRun: (data: EvalRunCreateRequest): Promise<{ id: number }> =>
    apiClient.post(`${BASE}/runs`, data),

  getRuns: (params?: EvalRunQuery): Promise<EvalPageResult<EvalRunVO>> =>
    apiClient.get(`${BASE}/runs`, { params }),

  getRun: (id: number): Promise<EvalRunDetailVO> =>
    apiClient.get(`${BASE}/runs/${id}`),

  cancelRun: (id: number): Promise<null> =>
    apiClient.post(`${BASE}/runs/${id}/cancel`),

  deleteRun: (id: number): Promise<null> =>
    apiClient.delete(`${BASE}/runs/${id}`),

  getRunCases: (id: number, params?: EvalRunCaseQuery): Promise<EvalPageResult<EvalRunCaseVO>> =>
    apiClient.get(`${BASE}/runs/${id}/cases`, { params }),

  getRunCaseDetail: (id: number, caseId: number): Promise<EvalRunCaseDetailVO> =>
    apiClient.get(`${BASE}/runs/${id}/cases/${caseId}`),

  exportRun: (id: number, format: 'json' | 'csv' | 'review', topN?: number) =>
    download(`${BASE}/runs/${id}/export?format=${format}${topN ? `&topN=${topN}` : ''}`,
      `evaluation-run-${id}.${format === 'review' ? 'xlsx' : format}`),

  // ---------- 基线 ----------
  createBaseline: (runId: number, data: EvalBaselineRequest): Promise<EvalBaselineVO> =>
    apiClient.post(`${BASE}/runs/${runId}/baseline`, data),

  getBaselines: (datasetId: number, status?: 'ACTIVE' | 'ARCHIVED'): Promise<EvalBaselineVO[]> =>
    apiClient.get(`${BASE}/datasets/${datasetId}/baselines`, { params: { status } }),

  updateBaseline: (id: number, data: EvalBaselineRequest): Promise<EvalBaselineVO> =>
    apiClient.put(`${BASE}/baselines/${id}`, data),

  archiveBaseline: (id: number): Promise<null> =>
    apiClient.post(`${BASE}/baselines/${id}/archive`),

  restoreBaseline: (id: number): Promise<null> =>
    apiClient.post(`${BASE}/baselines/${id}/restore`),

  deleteBaseline: (id: number): Promise<null> =>
    apiClient.delete(`${BASE}/baselines/${id}`),

  // ---------- 对比 ----------
  compareRun: (runId: number, baselineId?: number): Promise<EvalComparisonVO> =>
    apiClient.get(`${BASE}/runs/${runId}/compare`, { params: { baselineId } }),

  compareAblation: (runIds: number[], baselineRunId?: number): Promise<EvalAblationVO> =>
    apiClient.post(`${BASE}/runs/ablation-compare`, { runIds, baselineRunId })
}
