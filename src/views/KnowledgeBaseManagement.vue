<template>
  <div class="knowledge-base-management">
    <div class="toolbar">
      <div class="toolbar-left">
        <el-input
          v-model="searchName"
          placeholder="请输入知识库名称"
          :prefix-icon="Search"
          clearable
          class="search-input"
          @keyup.enter="handleSearch"
        />
        <el-select
          v-model="searchStatus"
          placeholder="状态"
          clearable
          class="toolbar-select"
          @change="handleSearch"
        >
          <el-option label="启用" :value="1" />
          <el-option label="停用" :value="0" />
        </el-select>
      </div>
      <div class="toolbar-right">
        <el-button v-if="isSystemAdmin" class="add-btn" @click="handleAdd">
          <el-icon :size="16"><Plus /></el-icon>
          <span>新增</span>
        </el-button>
        <el-button
          v-if="isSystemAdmin"
          class="batch-delete-btn"
          :disabled="selectedIds.length === 0"
          @click="handleBatchDelete"
        >
          <el-icon :size="16"><Delete /></el-icon>
          <span>批量删除</span>
        </el-button>
      </div>
    </div>

    <div class="table-wrapper">
      <el-table
        :data="tableData"
        v-loading="loading"
        style="width: 100%"
        @selection-change="handleSelectionChange"
        :header-cell-style="headerCellStyle"
      >
        <el-table-column type="selection" width="50" fixed="left" />

        <el-table-column prop="name" label="知识库名称" min-width="180" show-overflow-tooltip />

        <el-table-column prop="description" label="说明" min-width="260" show-overflow-tooltip />

        <el-table-column label="切片长度" width="110" align="center">
          <template #default="{ row }">{{ row.chunkLength ?? '全局默认' }}</template>
        </el-table-column>

        <el-table-column label="重叠长度" width="110" align="center">
          <template #default="{ row }">{{ row.overlapLength ?? '全局默认' }}</template>
        </el-table-column>

        <el-table-column label="切片策略" width="130" align="center">
          <template #default="{ row }">
            {{ splitStrategyMap[row.splitStrategy] || row.splitStrategy }}
          </template>
        </el-table-column>

        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <span :class="['status-tag', row.status === 1 ? 'status-on' : 'status-off']">
              {{ row.status === 1 ? '启用' : '停用' }}
            </span>
          </template>
        </el-table-column>

        <el-table-column label="创建时间" width="180" align="center">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>

        <el-table-column label="操作" width="180" fixed="right" align="center">
          <template #default="{ row }">
            <div class="action-btns">
              <el-tooltip content="成员管理" placement="top">
                <span class="action-btn member-btn" @click="handleManageMembers(row)">
                  <el-icon :size="16"><UserFilled /></el-icon>
                </span>
              </el-tooltip>
              <span v-if="canEditRow(row)" class="action-btn edit-btn" @click="handleEdit(row)">
                <el-icon :size="16"><Edit /></el-icon>
              </span>
              <span v-if="canDeleteRow(row)" class="action-btn delete-btn" @click="handleDelete(row)">
                <el-icon :size="16"><Delete /></el-icon>
              </span>
            </div>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <div class="pagination-wrapper">
      <el-pagination
        v-model:current-page="query.page"
        v-model:page-size="query.pageSize"
        :total="total"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next"
        background
        @current-change="fetchData"
        @size-change="fetchData"
      />
    </div>

    <el-dialog
      v-model="dialogVisible"
      :title="isEdit ? '编辑知识库' : '新增知识库'"
      width="560px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-form
        ref="formRef"
        :model="formData"
        :rules="formRules"
        label-width="110px"
        label-position="right"
      >
        <el-form-item label="知识库名称" prop="name">
          <el-input v-model="formData.name" placeholder="请输入知识库名称" maxlength="50" show-word-limit />
        </el-form-item>

        <el-form-item label="说明" prop="description">
          <el-input
            v-model="formData.description"
            type="textarea"
            :rows="3"
            placeholder="请输入知识库说明"
            maxlength="200"
            show-word-limit
          />
        </el-form-item>

        <el-form-item label="切片参数">
          <el-checkbox v-model="formData.inheritChunking">
            使用参数管理全局切片参数
          </el-checkbox>
          <span class="form-tip">勾选后，分段粒度与重叠比例跟随参数管理中的全局值</span>
        </el-form-item>

        <el-form-item label="分段粒度" prop="chunkLength">
          <el-radio-group
            v-model="chunkPreset"
            :disabled="formData.inheritChunking"
            @change="applyPreset"
          >
            <el-radio-button label="fine">精细 256</el-radio-button>
            <el-radio-button label="balanced">均衡 512</el-radio-button>
            <el-radio-button label="long">长文 1024</el-radio-button>
            <el-radio-button label="custom">自定义</el-radio-button>
          </el-radio-group>
          <el-input-number
            v-if="chunkPreset === 'custom'"
            v-model="formData.chunkLength"
            :min="100"
            :max="2000"
            :step="32"
            :disabled="formData.inheritChunking"
            size="small"
            class="chunk-custom-input"
            @change="handleChunkLengthChange"
          />
          <span class="form-tip">Token。精细适合 FAQ / 问答对，均衡适合一般文档，长文适合长篇叙述</span>
        </el-form-item>

        <el-form-item label="重叠比例" prop="overlapLength">
          <el-radio-group
            v-model="overlapRatio"
            :disabled="formData.inheritChunking"
            @change="applyRatio"
          >
            <el-radio-button :label="0">0%</el-radio-button>
            <el-radio-button :label="10">10%</el-radio-button>
            <el-radio-button :label="15">15%</el-radio-button>
            <el-radio-button :label="20">20%</el-radio-button>
            <el-radio-button :label="-1">自定义</el-radio-button>
          </el-radio-group>
          <el-input-number
            v-if="overlapRatio === -1"
            v-model="formData.overlapLength"
            :min="0"
            :max="500"
            :step="16"
            :disabled="formData.inheritChunking"
            size="small"
            class="chunk-custom-input"
          />
          <span class="form-tip">
            约 {{ formData.overlapLength }} token；相邻切片共享尾部内容，一般 10%~20%，过大没有收益
          </span>
        </el-form-item>

        <el-form-item label="预计效果">
          <div class="chunk-plan">
            <div class="chunk-plan-text">{{ chunkPlanHint }}</div>
            <el-button link type="primary" size="small" @click="openPreview">
              用示例文本试切
            </el-button>
          </div>
        </el-form-item>

        <el-alert
          type="warning"
          :closable="false"
          show-icon
          class="chunk-notice"
          title="修改切片参数只对新入库的文档生效，已入库的切片不会重新切分。"
        />

        <el-divider content-position="left">高级配置</el-divider>

        <el-form-item label="切片策略" prop="splitStrategy">
          <el-select v-model="formData.splitStrategy" placeholder="请选择切片策略">
            <el-option label="自动" value="AUTO" />
            <el-option label="递归字符分割" value="RECURSIVE" />
            <el-option label="按句子分割" value="SENTENCE" />
            <el-option label="按段落分割" value="PARAGRAPH" />
            <el-option label="按行分割" value="LINE" />
          </el-select>
          <span class="form-tip">{{ splitStrategyHint }}</span>
        </el-form-item>
      </el-form>

      <template #footer>
        <div class="dialog-footer">
          <el-button @click="dialogVisible = false">取消</el-button>
          <el-button type="primary" :loading="submitting" @click="handleSubmit">
            {{ isEdit ? '保存修改' : '确认新增' }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 切片预览：用示例文本试切，看见实际效果而不是靠猜 -->
    <el-dialog
      v-model="previewVisible"
      title="切片预览"
      width="760px"
      :close-on-click-modal="false"
      append-to-body
    >
      <el-input
        v-model="previewText"
        type="textarea"
        :rows="6"
        placeholder="粘贴一段文档内容，试试会被切成什么样"
      />
      <div class="preview-actions">
        <span class="preview-tip">使用当前表单里的分段粒度、重叠与切片策略</span>
        <el-button type="primary" size="small" :loading="previewLoading" @click="runPreview">
          开始试切
        </el-button>
      </div>

      <div v-if="previewResult" class="preview-result">
        <div class="preview-summary">
          共 <b>{{ previewResult.totalChunks }}</b> 个切片 ·
          正文目标约 <b>{{ previewResult.effectiveMaxTokens }}</b> token ·
          重叠 <b>{{ previewResult.overlapTokens }}</b> ·
          过短片段（&lt; {{ previewResult.minTokens }}）会并入相邻切片
          <span v-if="previewResult.hardSplitChunks > 0" class="preview-hard-warn">
            其中 {{ previewResult.hardSplitChunks }} 个由硬切产生——原文存在缺少标点或空行的超长段落，已被强制按长度切开
          </span>
        </div>
        <div class="preview-list">
          <div v-for="item in previewResult.chunks" :key="item.index" class="preview-item">
            <div class="preview-item-head">
              <span>#{{ item.index + 1 }}</span>
              <span class="preview-item-right">
                <span v-if="item.hardSplit" class="preview-item-badge">硬切</span>
                <span class="preview-item-tokens">{{ item.tokens }} token</span>
              </span>
            </div>
            <div class="preview-item-text">{{ item.text }}</div>
          </div>
        </div>
        <div v-if="previewResult.truncated" class="preview-more">
          仅展示前 {{ previewResult.chunks.length }} 个切片，其余已省略
        </div>
      </div>
      <el-empty v-else description="点击「开始试切」查看效果" :image-size="60" />
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, nextTick } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { Search, Plus, Edit, Delete, UserFilled } from '@element-plus/icons-vue'
import { useRouter } from 'vue-router'
import { knowledgeBaseApi } from '@/api/knowledgeBase'
import { useUserStore } from '@/stores/user'
import { formatTime } from '@/utils/format'
import type {
  KnowledgeBaseItem,
  KnowledgeBaseCreateRequest,
  KnowledgeBaseUpdateRequest,
  ChunkPreviewResult
} from '@/types/knowledge-base'

const router = useRouter()

const userStore = useUserStore()

/** 建库是系统级能力，仅系统管理员可操作 */
const isSystemAdmin = computed(() => (userStore.user?.role || '').toUpperCase() === 'ADMIN')
/** 改库要求库内 ADMIN/OWNER，删库要求 OWNER，与后端口径一致 */
const canEditRow = (row: KnowledgeBaseItem) => ['OWNER', 'ADMIN'].includes((row.myRole || '').toUpperCase())
const canDeleteRow = (row: KnowledgeBaseItem) => (row.myRole || '').toUpperCase() === 'OWNER'

const searchName = ref('')
const searchStatus = ref<number | ''>('')
const selectedIds = ref<number[]>([])
const dialogVisible = ref(false)
const isEdit = ref(false)
const submitting = ref(false)
const loading = ref(false)
const formRef = ref<FormInstance>()
let editId: number | null = null

const formData = reactive({
  name: '',
  description: '',
  chunkLength: 512,
  overlapLength: 77,
  inheritChunking: true,
  splitStrategy: 'AUTO'
})

// ---------- 切片参数：只暴露「分段粒度」与「重叠比例」两个维度 ----------
type ChunkPreset = 'fine' | 'balanced' | 'long' | 'custom'

const CHUNK_PRESETS: Record<Exclude<ChunkPreset, 'custom'>, number> = {
  fine: 256,
  balanced: 512,
  long: 1024
}

const RATIO_OPTIONS = [0, 10, 15, 20]

const chunkPreset = ref<ChunkPreset>('balanced')
/** 重叠比例（百分比）；-1 表示自定义 token 值 */
const overlapRatio = ref<number>(15)

const presetFromLength = (length: number): ChunkPreset => {
  const hit = (Object.keys(CHUNK_PRESETS) as Array<Exclude<ChunkPreset, 'custom'>>)
    .find((key) => CHUNK_PRESETS[key] === length)
  return hit ?? 'custom'
}

const ratioFromOverlap = (length: number, overlap: number): number => {
  if (!length || length <= 0) return -1
  const rounded = Math.round((overlap / length) * 100)
  return RATIO_OPTIONS.includes(rounded) ? rounded : -1
}

/** 选择档位后同步切片长度，并按当前比例重算重叠 */
const applyPreset = () => {
  if (chunkPreset.value === 'custom') return
  formData.chunkLength = CHUNK_PRESETS[chunkPreset.value]
  applyRatio()
}

/** 选择比例后按当前长度换算重叠 token */
const applyRatio = () => {
  if (overlapRatio.value < 0) return
  formData.overlapLength = Math.round((formData.chunkLength * overlapRatio.value) / 100)
}

/** 自定义长度变化时，比例固定则同步重算重叠（避免重叠大于长度） */
const handleChunkLengthChange = () => {
  if (overlapRatio.value >= 0) {
    applyRatio()
  } else if (formData.overlapLength >= formData.chunkLength) {
    formData.overlapLength = Math.max(0, formData.chunkLength - 64)
  }
}

/** 把后端推导规则用一句人话说清楚，避免用户自己算 max - overlap */
const chunkPlanHint = computed(() => {
  if (formData.inheritChunking) {
    return '当前继承参数管理的全局切片参数'
  }
  const length = formData.chunkLength || 0
  const overlap = Math.max(0, Math.min(formData.overlapLength, Math.max(0, length - 1)))
  const effective = length - overlap
  const min = Math.min(Math.max(100, Math.floor(length / 2)), effective)
  return `正文约 ${effective} token（${length} - 重叠 ${overlap}），过短片段（< ${min}）会并入相邻切片`
})

// ---------- 切片预览 ----------
const previewVisible = ref(false)
const previewLoading = ref(false)
const previewText = ref('')
const previewResult = ref<ChunkPreviewResult | null>(null)

const SAMPLE_TEXT = `# 产品介绍

本产品是一款面向企业的知识库问答系统，支持文档上传、自动切片、向量检索与智能问答。

## 核心能力

- 多格式文档解析：支持 PDF、Word、Markdown、Excel 等常见格式
- 自动切片：按标题层级与段落边界切分，保留上下文
- 混合检索：向量召回 + 关键词召回，结果融合排序
- 智能问答：基于检索到的片段生成带引用的回答

## 使用流程

1. 创建知识库并配置切片参数
2. 上传文档，系统自动完成解析与切片
3. 在问答页面选择知识库后提问
4. 回答下方会展示命中的原始片段，便于核对`

const openPreview = () => {
  if (!previewText.value.trim()) {
    previewText.value = SAMPLE_TEXT
  }
  previewResult.value = null
  previewVisible.value = true
}

const runPreview = async () => {
  if (!previewText.value.trim()) {
    ElMessage.warning('请先粘贴或输入示例文本')
    return
  }
  previewLoading.value = true
  try {
    previewResult.value = await knowledgeBaseApi.previewChunks({
      text: previewText.value,
      chunkLength: formData.inheritChunking ? null : formData.chunkLength,
      overlapLength: formData.inheritChunking ? null : formData.overlapLength,
      splitStrategy: formData.splitStrategy,
      limit: 20
    })
  } catch {
    // 错误提示已由请求拦截器统一处理
  } finally {
    previewLoading.value = false
  }
}

const splitStrategyMap: Record<string, string> = {
  AUTO: '自动',
  RECURSIVE: '递归字符分割',
  SENTENCE: '按句子分割',
  PARAGRAPH: '按段落分割',
  LINE: '按行分割'
}

/** 把「自动」与「递归」的真实差异讲清楚，避免选错后切片结果完全不同 */
const SPLIT_STRATEGY_HINTS: Record<string, string> = {
  AUTO: '按标题层级与段落结构切分，并保留上下文前缀；适合 Markdown / 结构化文档',
  RECURSIVE: '严格按长度切分，超长内容会被硬切；适合无标题结构的长文本',
  SENTENCE: '只在句子边界切分，不切断句子',
  PARAGRAPH: '只在段落（空行）边界切分',
  LINE: '按行切分，适合表格型纯文本'
}

const splitStrategyHint = computed(
  () => SPLIT_STRATEGY_HINTS[formData.splitStrategy] ?? '按所选策略切分'
)

const formRules: FormRules = {
  name: [
    { required: true, message: '请输入知识库名称', trigger: 'blur' },
    { min: 1, max: 50, message: '名称长度在 1 到 50 个字符', trigger: 'blur' }
  ],
  description: [
    { max: 200, message: '说明不超过 200 个字符', trigger: 'blur' }
  ],
  chunkLength: [
    {
      validator: (_rule: any, value: any, callback: any) => {
        if (formData.inheritChunking) return callback()
        if (value === null || value === undefined) return callback(new Error('请输入切片长度'))
        if (value < 100 || value > 2000) return callback(new Error('切片长度在 100 ~ 2000'))
        callback()
      },
      trigger: 'blur'
    }
  ],
  overlapLength: [
    {
      validator: (_rule: any, value: any, callback: any) => {
        if (formData.inheritChunking) return callback()
        if (value === null || value === undefined) return callback(new Error('请输入重叠长度'))
        if (value < 0 || value > 500) return callback(new Error('重叠长度在 0 ~ 500'))
        if (formData.chunkLength !== null && value >= formData.chunkLength) {
          return callback(new Error('重叠长度必须小于切片长度'))
        }
        callback()
      },
      trigger: 'blur'
    }
  ]
}

const query = reactive({
  page: 1,
  pageSize: 10
})

const total = ref(0)
const allData = ref<KnowledgeBaseItem[]>([])
const tableData = ref<KnowledgeBaseItem[]>([])

const headerCellStyle = {
  background: '#f8fafc',
  color: '#64748b',
  fontWeight: '600',
  fontSize: '13px',
  borderBottom: '2px solid #e2e8f0'
}

const fetchData = async () => {
  loading.value = true
  try {
    allData.value = await knowledgeBaseApi.getList()
  } catch {
    allData.value = []
    // 错误提示已由请求拦截器统一处理
  } finally {
    loading.value = false
  }

  let data = [...allData.value]

  if (searchName.value) {
    data = data.filter((item) => item.name.includes(searchName.value))
  }
  if (searchStatus.value !== '') {
    data = data.filter((item) => item.status === searchStatus.value)
  }

  total.value = data.length

  const start = (query.page - 1) * query.pageSize
  tableData.value = data.slice(start, start + query.pageSize)
}

const handleSearch = () => {
  query.page = 1
  fetchData()
}

const handleSelectionChange = (selection: KnowledgeBaseItem[]) => {
  selectedIds.value = selection.map((item) => item.id)
}

const resetForm = () => {
  formData.name = ''
  formData.description = ''
  formData.chunkLength = 512
  formData.overlapLength = 77
  formData.inheritChunking = true
  formData.splitStrategy = 'AUTO'
  chunkPreset.value = 'balanced'
  overlapRatio.value = 15
  editId = null
  nextTick(() => {
    formRef.value?.clearValidate()
  })
}

const handleAdd = () => {
  isEdit.value = false
  resetForm()
  dialogVisible.value = true
}

const handleEdit = (row: KnowledgeBaseItem) => {
  isEdit.value = true
  editId = row.id
  formData.name = row.name
  formData.description = row.description
  formData.inheritChunking = row.chunkLength == null || row.overlapLength == null
  formData.chunkLength = row.chunkLength ?? 512
  formData.overlapLength = row.overlapLength ?? 77
  formData.splitStrategy = row.splitStrategy
  // 反查档位与比例，保证编辑已有知识库时选中项与实际值一致
  chunkPreset.value = presetFromLength(formData.chunkLength)
  overlapRatio.value = ratioFromOverlap(formData.chunkLength, formData.overlapLength)
  dialogVisible.value = true
  nextTick(() => {
    formRef.value?.clearValidate()
  })
}

const handleSubmit = async () => {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  submitting.value = true
  try {
    if (isEdit.value && editId !== null) {
      const updateData: KnowledgeBaseUpdateRequest = {
        name: formData.name,
        description: formData.description,
        chunkLength: formData.inheritChunking ? null : formData.chunkLength,
        overlapLength: formData.inheritChunking ? null : formData.overlapLength,
        inheritChunking: formData.inheritChunking,
        splitStrategy: formData.splitStrategy
      }
      await knowledgeBaseApi.update(editId, updateData)
      ElMessage.success('知识库修改成功')
    } else {
      const createData: KnowledgeBaseCreateRequest = {
        name: formData.name,
        description: formData.description,
        chunkLength: formData.inheritChunking ? null : formData.chunkLength,
        overlapLength: formData.inheritChunking ? null : formData.overlapLength,
        inheritChunking: formData.inheritChunking,
        splitStrategy: formData.splitStrategy
      }
      await knowledgeBaseApi.create(createData)
      ElMessage.success('知识库新增成功')
    }

    dialogVisible.value = false
    fetchData()
  } catch {
    // 错误提示已由请求拦截器统一处理
  } finally {
    submitting.value = false
  }
}

const handleDelete = async (row: KnowledgeBaseItem) => {
  try {
    await ElMessageBox.confirm(`确定要删除知识库「${row.name}」吗？其文档、会话与评测数据将一并清除，不可恢复。`, '删除确认', {
      type: 'warning',
      confirmButtonText: '确定',
      cancelButtonText: '取消'
    })
    await knowledgeBaseApi.delete(row.id)
    ElMessage.success('删除成功')
    fetchData()
  } catch {
    // 取消删除
  }
}

const handleBatchDelete = async () => {
  try {
    await ElMessageBox.confirm(
      `确定要删除选中的 ${selectedIds.value.length} 个知识库吗？其文档、会话与评测数据将一并清除，不可恢复。`,
      '批量删除确认',
      {
        type: 'warning',
        confirmButtonText: '确定',
        cancelButtonText: '取消'
      }
    )
    const results = await Promise.allSettled(
      selectedIds.value.map((id) => knowledgeBaseApi.delete(id))
    )
    const failed = results.filter((r) => r.status === 'rejected').length
    if (failed > 0) {
      ElMessage.warning(`删除完成，${failed} 个失败`)
    } else {
      ElMessage.success('批量删除成功')
    }
    selectedIds.value = []
    fetchData()
  } catch {
    // 取消删除
  }
}

const handleManageMembers = (row: KnowledgeBaseItem) => {
  router.push({ path: '/member-management', query: { kbId: String(row.id) } })
}

onMounted(() => {
  fetchData()
})
</script>

<style scoped lang="scss">
.knowledge-base-management {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.toolbar {
  display: flex;
  align-items: center;
  margin-bottom: 16px;
  flex-wrap: wrap;
  gap: 12px;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.search-input {
  width: 240px;
}

.toolbar-select {
  width: 140px;
}

.toolbar-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.add-btn {
  background: #eff6ff;
  border-color: #93c5fd;
  color: #3b82f6;

  &:hover {
    background: #dbeafe;
    border-color: #60a5fa;
    color: #2563eb;
  }
}

.batch-delete-btn {
  background: #fef2f2;
  border-color: #fca5a5;
  color: #ef4444;

  &:hover {
    background: #fee2e2;
    border-color: #f87171;
    color: #dc2626;
  }

  &.is-disabled {
    background: #fef2f2;
    border-color: #fecaca;
    color: #fca5a5;
  }
}

.table-wrapper {
  flex: 1;
  background: #ffffff;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid #e2e8f0;

  :deep(.el-table) {
    --el-table-border-color: #e2e8f0;
  }

  :deep(.el-table th) {
    border-right: none;
  }

  :deep(.el-table td) {
    border-right: none;
  }

  :deep(.el-table__row:hover > td) {
    background: #f8fafc !important;
  }
}

.status-tag {
  display: inline-block;
  padding: 2px 10px;
  font-size: 12px;
  line-height: 20px;
  border-radius: 4px;

  &.status-on {
    background: #ecfdf5;
    color: #059669;
  }

  &.status-off {
    background: #fef2f2;
    color: #dc2626;
  }
}

.action-btns {
  display: flex;
  justify-content: center;
  gap: 6px;
}

.action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  cursor: pointer;
  transition: all 0.2s ease;

  .el-icon {
    color: #ffffff;
  }

  &.member-btn {
    background: #10b981;

    &:hover {
      background: #059669;
    }
  }

  &.edit-btn {
    background: #3b82f6;

    &:hover {
      background: #2563eb;
    }
  }

  &.delete-btn {
    background: #ef4444;

    &:hover {
      background: #dc2626;
    }
  }
}

.pagination-wrapper {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
  padding: 0 4px;
}

.form-tip {
  margin-left: 12px;
  font-size: 12px;
  color: #94a3b8;
}

.chunk-custom-input {
  margin-left: 12px;
  width: 130px;
}

.chunk-plan {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;

  .chunk-plan-text {
    flex: 1;
    min-width: 260px;
    font-size: 13px;
    color: #475569;
    line-height: 1.6;
  }
}

.chunk-notice {
  margin: 0 0 8px 110px;
  width: calc(100% - 110px);
}

// ---------- 切片预览 ----------
.preview-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 12px 0 16px;

  .preview-tip {
    font-size: 12px;
    color: #94a3b8;
  }
}

.preview-summary {
  padding: 10px 12px;
  border-radius: 8px;
  background: #f8fafc;
  border: 1px solid #e8edf3;
  font-size: 13px;
  color: #475569;
  margin-bottom: 12px;

  b {
    color: #409eff;
    font-weight: 600;
  }

  .preview-hard-warn {
    display: block;
    margin-top: 6px;
    color: #e6a23c;
  }
}

.preview-item-right {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.preview-item-badge {
  padding: 0 6px;
  border-radius: 4px;
  background: #fdf6ec;
  border: 1px solid #fde2b3;
  color: #b88230;
  font-size: 11px;
  line-height: 16px;
}

.preview-list {
  max-height: 320px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.preview-item {
  border: 1px solid #e8edf3;
  border-radius: 8px;
  overflow: hidden;
}

.preview-item-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  background: #f8fafc;
  font-size: 12px;
  color: #64748b;

  .preview-item-tokens {
    color: #94a3b8;
    font-variant-numeric: tabular-nums;
  }
}

.preview-item-text {
  padding: 10px 12px;
  font-size: 13px;
  color: #334155;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 140px;
  overflow-y: auto;
}

.preview-more {
  margin-top: 10px;
  text-align: center;
  font-size: 12px;
  color: #94a3b8;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>