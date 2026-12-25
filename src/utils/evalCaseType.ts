/** 题型选项：value 与后端 case_type 词表（EvalDatasetService.CASE_TYPES）保持一致。 */
export const CASE_TYPE_OPTIONS = [
  { value: 'fact', label: '事实型' },
  { value: 'process', label: '流程型' },
  { value: 'comparison', label: '对比型' },
  { value: 'multi-hop', label: '多跳型' },
  { value: 'negative-statement', label: '否定型（原文明确不支持）' }
]

export const CASE_TYPE_LABELS: Record<string, string> = {
  ...Object.fromEntries(CASE_TYPE_OPTIONS.map((option) => [option.value, option.label])),
  UNCLASSIFIED: '未分类'
}

/** 未设置题型时统一显示「未分类」，与后端 UNCLASSIFIED 分组对应。 */
export const caseTypeLabel = (type?: string | null) =>
  type ? (CASE_TYPE_LABELS[type] ?? type) : '未分类'
