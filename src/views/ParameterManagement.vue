<template>
  <div class="param-management">
    <div class="toolbar">
      <div class="toolbar-left">
        <el-input
          v-model="searchKeyword"
          placeholder="搜索参数名 / 键 / 说明"
          clearable
          class="search-input"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
        <el-button :loading="loading" @click="fetchParams">
          <el-icon :size="16"><Refresh /></el-icon>
          <span>刷新</span>
        </el-button>
        <span v-if="searchKeyword" class="search-count">
          匹配 {{ filteredParams.length }} / {{ params.length }} 项
        </span>
      </div>
      <div class="toolbar-right">
        <el-button @click="openHistory">
          <el-icon :size="16"><Clock /></el-icon>
          <span>操作历史</span>
        </el-button>
        <el-button v-if="isAdmin" type="danger" plain @click="handleResetGlobal">
          <el-icon :size="16"><Delete /></el-icon>
          <span>重置全局配置</span>
        </el-button>
      </div>
    </div>

    <div class="scope-hint">
      <el-icon :size="14"><InfoFilled /></el-icon>
      <span>
        以下参数对所有知识库统一生效，生效优先级：全局已应用 &gt; 元数据默认值；
        编辑后需点击「应用」才生效，未应用的草稿以橙色标记。
      </span>
    </div>

    <div class="table-wrapper" v-loading="loading">
      <el-empty
        v-if="!loading && (searchKeyword ? filteredParams.length === 0 : params.length === 0)"
        :description="searchKeyword ? '没有匹配的参数' : '暂无参数配置'"
        :image-size="120"
      />

      <!-- 搜索态：扁平表格，带分组列 -->
      <el-table
        v-else-if="searchKeyword"
        :data="filteredParams"
        :header-cell-style="headerCellStyle"
        row-key="paramKey"
      >
        <el-table-column label="分组" width="90" align="center">
          <template #default="{ row }">
            <el-tag size="small" type="info" effect="plain">{{ row.category }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="参数" width="310" class-name="param-col" label-class-name="param-col">
          <template #default="{ row }">
            <param-cell :row="row" />
          </template>
        </el-table-column>
        <el-table-column label="描述" min-width="240" class-name="desc-col" label-class-name="desc-col">
          <template #default="{ row }">
            <description-cell :row="row" :is-admin="isAdmin" @saved="onSaved" />
          </template>
        </el-table-column>
        <el-table-column label="类型" width="80" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="typeTagType(row.paramType)" effect="plain">
              {{ row.paramType }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="生效值（编辑后需应用）" min-width="200" align="center">
          <template #default="{ row }">
            <effective-cell :row="row" @saved="onSaved" />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="170" align="center" fixed="right">
          <template #default="{ row }">
            <action-cell :row="row" :is-admin="isAdmin" @apply="applyParam" @rollback="rollbackParam" />
          </template>
        </el-table-column>
      </el-table>

      <!-- 非搜索态：分组 + 常用/高级折叠 -->
      <el-collapse v-else v-model="activeCollapse" class="param-collapse">
        <el-collapse-item
          v-for="group in groupedParams"
          :key="group.category"
          :name="group.category"
        >
          <template #title>
            <div class="collapse-title">
              <span class="collapse-title-name">{{ group.category }}</span>
              <span class="collapse-title-count">{{ group.items.length }} 项</span>
              <span v-if="group.advancedCount" class="collapse-title-advanced">
                含 {{ group.advancedCount }} 项高级
              </span>
            </div>
          </template>

          <!-- 常用参数 + 聚合行 -->
          <el-table :data="group.basicRows" :header-cell-style="headerCellStyle" row-key="paramKey">
            <el-table-column label="参数" width="310" class-name="param-col" label-class-name="param-col">
              <template #default="{ row }">
                <param-cell v-if="!row.__aggregate" :row="row" />
                <aggregate-cell v-else :row="row" @expand="toggleAdvanced(group.category)" />
              </template>
            </el-table-column>
            <el-table-column label="描述" min-width="240" class-name="desc-col" label-class-name="desc-col">
              <template #default="{ row }">
                <description-cell v-if="!row.__aggregate" :row="row" :is-admin="isAdmin" @saved="onSaved" />
                <span v-else class="aggregate-value">—</span>
              </template>
            </el-table-column>
            <el-table-column label="类型" width="80" align="center">
              <template #default="{ row }">
                <el-tag v-if="!row.__aggregate" size="small" :type="typeTagType(row.paramType)" effect="plain">
                  {{ row.paramType }}
                </el-tag>
                <span v-else class="aggregate-type">聚合</span>
              </template>
            </el-table-column>
            <el-table-column label="生效值（编辑后需应用）" min-width="200" align="center">
              <template #default="{ row }">
                <effective-cell v-if="!row.__aggregate" :row="row" @saved="onSaved" />
                <span v-else class="aggregate-value">{{ row.__displayValue }}</span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="170" align="center" fixed="right">
              <template #default="{ row }">
                <action-cell
                  v-if="!row.__aggregate"
                  :row="row"
                  :is-admin="isAdmin"
                  @apply="applyParam"
                  @rollback="rollbackParam"
                />
                <el-button v-else size="small" @click="toggleAdvanced(group.category)">
                  展开明细
                </el-button>
              </template>
            </el-table-column>
          </el-table>

          <!-- 高级参数折叠区 -->
          <div v-if="group.advancedItems.length" class="advanced-section">
            <div class="advanced-toggle" @click="toggleAdvanced(group.category)">
              <el-icon class="advanced-arrow" :class="{ 'is-open': advancedOpen.includes(group.category) }">
                <ArrowRight />
              </el-icon>
              <span>高级设置（{{ group.advancedItems.length }} 项）</span>
              <span class="advanced-hint">低频调优项，默认收起</span>
            </div>
            <el-table
              v-show="advancedOpen.includes(group.category)"
              :data="group.advancedItems"
              :header-cell-style="headerCellStyle"
              row-key="paramKey"
              class="advanced-table"
            >
              <el-table-column label="参数" width="310" class-name="param-col" label-class-name="param-col">
                <template #default="{ row }">
                  <param-cell :row="row" />
                </template>
              </el-table-column>
              <el-table-column label="描述" min-width="240" class-name="desc-col" label-class-name="desc-col">
                <template #default="{ row }">
                  <description-cell :row="row" :is-admin="isAdmin" @saved="onSaved" />
                </template>
              </el-table-column>
              <el-table-column label="类型" width="80" align="center">
                <template #default="{ row }">
                  <el-tag size="small" :type="typeTagType(row.paramType)" effect="plain">
                    {{ row.paramType }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="生效值（编辑后需应用）" min-width="200" align="center">
                <template #default="{ row }">
                  <effective-cell :row="row" @saved="onSaved" />
                </template>
              </el-table-column>
              <el-table-column label="操作" width="170" align="center" fixed="right">
                <template #default="{ row }">
                  <action-cell :row="row" :is-admin="isAdmin" @apply="applyParam" @rollback="rollbackParam" />
                </template>
              </el-table-column>
            </el-table>
          </div>
        </el-collapse-item>
      </el-collapse>
    </div>

    <el-drawer v-model="historyVisible" title="操作历史" size="640px">
      <div class="history-filter">
        <el-select
          v-model="historyParamKey"
          placeholder="全部参数"
          clearable
          filterable
          style="width: 240px"
          @change="fetchHistory"
        >
          <el-option
            v-for="p in params"
            :key="p.paramKey"
            :label="p.paramName"
            :value="p.paramKey"
          />
        </el-select>
      </div>
      <el-table :data="historyList" v-loading="historyLoading" :header-cell-style="headerCellStyle">
        <el-table-column prop="paramKey" label="参数键" min-width="180" show-overflow-tooltip />
        <el-table-column label="动作" width="90" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="actionTagType(row.action)">{{ actionText(row.action) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="变更" width="160" align="center">
          <template #default="{ row }">
            <span class="history-change">
              <span class="history-old">{{ row.oldValue ?? '—' }}</span>
              <span class="history-arrow">→</span>
              <span class="history-new">{{ row.newValue ?? '—' }}</span>
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="operatorName" label="操作人" width="110" align="center" />
        <el-table-column prop="operateTime" label="操作时间" min-width="160" align="center" />
      </el-table>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ArrowRight, Clock, Delete, InfoFilled, Refresh, Search } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { paramApi } from '@/api/param'
import { useUserStore } from '@/stores/user'
import type { ParamItemVO, ParamHistory, ParamType, ParamAction } from '@/types/param'
import ParamCell from './components/ParamCell.vue'
import EffectiveCell from './components/EffectiveCell.vue'
import ActionCell from './components/ActionCell.vue'
import AggregateCell from './components/AggregateCell.vue'
import DescriptionCell from './components/DescriptionCell.vue'

const userStore = useUserStore()

const params = ref<ParamItemVO[]>([])
const loading = ref(false)
const searchKeyword = ref('')
const activeCollapse = ref<string[]>([])
const advancedOpen = ref<string[]>([])
let collapseInitialized = false

const historyVisible = ref(false)
const historyParamKey = ref('')
const historyList = ref<ParamHistory[]>([])
const historyLoading = ref(false)

const headerCellStyle = {
  background: '#f8fafc',
  color: '#64748b',
  fontWeight: '600',
  fontSize: '13px',
  borderBottom: '2px solid #e2e8f0'
}

const ADMIN_ROLES = ['OWNER', 'ADMIN']
const isAdmin = computed(() => {
  const role = (userStore.user?.role || '').toUpperCase()
  return ADMIN_ROLES.includes(role)
})

/** 收进「高级设置」的参数键（低频调优项） */
const ADVANCED_KEYS = new Set<string>([
  // BM25 相对阈值仅用于召回测试/评测对照实验
  'retrieval.bm25MinScore',
  // 改写路由规则
  'queryRewrite.router.pronounRegex',
  'queryRewrite.router.shortQueryLen',
  'queryRewrite.router.questionMarkers',
  'queryRewrite.router.comparisonMarkers',
  // 评测异常阈值分项（在常用区聚合展示）
  'eval.compare.threshold.hitRate',
  'eval.compare.threshold.recall',
  'eval.compare.threshold.precision',
  'eval.compare.threshold.mrr',
  'eval.compare.threshold.ndcg',
  'eval.compare.threshold.chunk.hitRate',
  'eval.compare.threshold.chunk.recall',
  'eval.compare.threshold.chunk.precision',
  'eval.compare.threshold.chunk.mrr',
  'eval.compare.threshold.chunk.ndcg'
])

/** 评测异常阈值聚合定义：常用区显示聚合行，分项收进高级 */
const AGGREGATE_DEFS = [
  {
    category: '评测',
    title: '文档级异常阈值',
    desc: '文档级口径下 Hit/Recall/Precision/MRR/NDCG 与基线差值的异常判定阈值，5 个指标共用',
    keys: [
      'eval.compare.threshold.hitRate',
      'eval.compare.threshold.recall',
      'eval.compare.threshold.precision',
      'eval.compare.threshold.mrr',
      'eval.compare.threshold.ndcg'
    ]
  },
  {
    category: '评测',
    title: '切片级异常阈值',
    desc: '切片级口径下各指标与基线差值的异常判定阈值，比文档级更宽以避免误报，5 个指标共用',
    keys: [
      'eval.compare.threshold.chunk.hitRate',
      'eval.compare.threshold.chunk.recall',
      'eval.compare.threshold.chunk.precision',
      'eval.compare.threshold.chunk.mrr',
      'eval.compare.threshold.chunk.ndcg'
    ]
  }
]

/** 搜索过滤 */
const filteredParams = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase()
  if (!kw) return []
  return params.value.filter((p) =>
    p.paramName.toLowerCase().includes(kw) ||
    p.paramKey.toLowerCase().includes(kw) ||
    (p.description || '').toLowerCase().includes(kw)
  )
})

const currentValue = (row: ParamItemVO): string =>
  row.draftValue != null && row.draftValue !== row.appliedValue
    ? row.draftValue
    : row.effectiveValue

/** 聚合行的展示值：所有分项一致显示该值，否则「混合」 */
const aggregateDisplayValue = (keys: string[]): string => {
  const vals = keys.map((k) => {
    const p = params.value.find((x) => x.paramKey === k)
    return p ? currentValue(p) : null
  })
  const first = vals[0]
  if (first == null) return '—'
  return vals.every((v) => v === first) ? first : '混合 · 展开查看'
}

/** 分组 + basic/advanced 拆分（仅非搜索态用） */
const groupedParams = computed(() => {
  const groups = new Map<string, ParamItemVO[]>()
  params.value.forEach((item) => {
    const list = groups.get(item.category)
    if (list) list.push(item)
    else groups.set(item.category, [item])
  })
  return Array.from(groups, ([category, items]) => {
    const sorted = [...items].sort((a, b) => a.sortOrder - b.sortOrder)
    const advancedItems = sorted.filter((it) => ADVANCED_KEYS.has(it.paramKey))
    const basicItems = sorted.filter((it) => !ADVANCED_KEYS.has(it.paramKey))

    // 构造聚合行（插入常用区）
    const basicRows: (ParamItemVO & { __aggregate?: boolean; __displayValue?: string; __desc?: string })[] =
      [...basicItems]
    const aggDefs = AGGREGATE_DEFS.filter((d) => d.category === category)
    for (const def of aggDefs) {
      basicRows.push({
        paramKey: `__agg_${def.title}`,
        paramName: def.title,
        paramType: 'DOUBLE',
        defaultValue: '',
        minValue: null,
        maxValue: null,
        category,
        description: def.desc,
        sortOrder: 999,
        appliedValue: null,
        draftValue: null,
        effectiveValue: '',
        __aggregate: true,
        __displayValue: aggregateDisplayValue(def.keys),
        __desc: def.desc
      } as any)
    }

    return {
      category,
      items: sorted,
      basicRows,
      advancedItems,
      advancedCount: advancedItems.length
    }
  })
})

const hasDraft = (row: ParamItemVO) =>
  row.draftValue != null && row.draftValue !== row.appliedValue

const typeTagType = (t: ParamType) => {
  if (t === 'INT') return 'primary'
  if (t === 'DOUBLE') return 'success'
  if (t === 'BOOLEAN') return 'warning'
  return 'info'
}

const actionText = (a: ParamAction) => {
  const map: Record<ParamAction, string> = { SAVE: '保存', APPLY: '应用', ROLLBACK: '回退', RESET: '重置', UPDATE_DESC: '改描述' }
  return map[a] || a
}
const actionTagType = (a: ParamAction) => {
  if (a === 'APPLY') return 'success'
  if (a === 'ROLLBACK' || a === 'RESET') return 'danger'
  return 'info'
}

const toggleAdvanced = (category: string) => {
  const idx = advancedOpen.value.indexOf(category)
  if (idx >= 0) advancedOpen.value.splice(idx, 1)
  else advancedOpen.value.push(category)
}

const onSaved = () => {
  // 行内编辑存草稿后局部刷新（聚合行展示值依赖 currentValue）
  fetchParams()
}

const fetchParams = async () => {
  loading.value = true
  try {
    params.value = await paramApi.getList()
    if (!collapseInitialized && params.value.length > 0) {
      // 默认展开除「评测」外的所有分组
      activeCollapse.value = groupedParams.value
        .map((g) => g.category)
        .filter((c) => c !== '评测')
      collapseInitialized = true
    }
  } catch {
    params.value = []
  } finally {
    loading.value = false
  }
}

const openHistory = () => {
  historyParamKey.value = ''
  historyVisible.value = true
  fetchHistory()
}

const fetchHistory = async () => {
  historyLoading.value = true
  try {
    historyList.value = await paramApi.history({
      paramKey: historyParamKey.value || undefined
    })
  } catch {
    historyList.value = []
  } finally {
    historyLoading.value = false
  }
}

// 暴露给子组件的方法
const applyParam = async (row: ParamItemVO) => {
  if (!hasDraft(row)) return
  try {
    await paramApi.apply({ paramKey: row.paramKey })
    ElMessage.success('参数已应用并生效')
    fetchParams()
  } catch {
    /* 拦截器统一处理 */
  }
}

const rollbackParam = async (row: ParamItemVO) => {
  try {
    await ElMessageBox.confirm(
      `确认将「${row.paramName}」回退到默认值？全局的草稿与已应用配置将被删除。`,
      '回退确认',
      { type: 'warning', confirmButtonText: '确认回退', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  try {
    await paramApi.rollback({ paramKey: row.paramKey })
    ElMessage.success('已回退到默认值')
    fetchParams()
  } catch {
    /* 拦截器统一处理 */
  }
}

const handleResetGlobal = async () => {
  try {
    await ElMessageBox.confirm(
      '确认清空全局参数配置？所有草稿与已应用配置将被删除，参数将回退到元数据默认值。',
      '重置确认',
      { type: 'warning', confirmButtonText: '确认重置', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  try {
    await paramApi.reset()
    ElMessage.success('全局配置已清空')
    fetchParams()
  } catch {
    /* 拦截器统一处理 */
  }
}

onMounted(() => {
  fetchParams()
})
</script>

<style scoped lang="scss">
.param-management {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  flex-wrap: wrap;
  gap: 12px;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;

  .search-input {
    width: 280px;
  }

  .search-count {
    font-size: 12px;
    color: #94a3b8;
  }
}

.toolbar-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.scope-hint {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 12px;
  padding: 8px 14px;
  font-size: 13px;
  color: #64748b;
  background: #eef2ff;
  border: 1px solid #e0e7ff;
  border-radius: 8px;

  .el-icon {
    flex-shrink: 0;
    color: #6366f1;
  }
}

.table-wrapper {
  flex: 1;
  background: #ffffff;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
  overflow: auto;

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

  /* 描述列紧贴参数列，并允许文字自动换行 */
  :deep(.param-col .cell) {
    padding-right: 1px;
  }

  :deep(.desc-col .cell) {
    padding-left: 0;
    padding-right: 23px;
  }
}

.param-collapse {
  :deep(.el-collapse-item__header) {
    padding: 0 16px;
    font-size: 14px;
    background: #f8fafc;
  }

  :deep(.el-collapse-item__content) {
    padding-bottom: 8px;
  }

  :deep(.el-collapse-item__wrap) {
    border-bottom: 1px solid #e2e8f0;
  }
}

.collapse-title {
  display: flex;
  align-items: center;
  gap: 10px;

  .collapse-title-name {
    font-weight: 600;
    color: #1e293b;
  }

  .collapse-title-count {
    font-size: 12px;
    font-weight: 400;
    color: #94a3b8;
  }

  .collapse-title-advanced {
    font-size: 11px;
    color: #a78bfa;
    background: #f5f3ff;
    padding: 1px 8px;
    border-radius: 10px;
  }
}

.advanced-section {
  margin-top: 8px;
  border-top: 1px dashed #e2e8f0;
  padding-top: 4px;

  .advanced-toggle {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    cursor: pointer;
    font-size: 13px;
    color: #64748b;
    border-radius: 6px;
    user-select: none;

    &:hover {
      background: #f8fafc;
      color: #6366f1;
    }

    .advanced-arrow {
      transition: transform 0.2s;
      font-size: 12px;

      &.is-open {
        transform: rotate(90deg);
      }
    }

    .advanced-hint {
      margin-left: auto;
      font-size: 11px;
      color: #cbd5e1;
    }
  }

  .advanced-table {
    :deep(.el-table) {
      background: #fafbfc;
    }
  }
}

.aggregate-type {
  font-size: 11px;
  color: #a78bfa;
  background: #f5f3ff;
  padding: 1px 8px;
  border-radius: 10px;
}

.aggregate-value {
  font-size: 15px;
  font-weight: 700;
  color: #a78bfa;
  font-variant-numeric: tabular-nums;
}

.history-filter {
  margin-bottom: 16px;
}

.history-change {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-variant-numeric: tabular-nums;

  .history-old {
    color: #94a3b8;
    text-decoration: line-through;
  }

  .history-arrow {
    color: #cbd5e1;
  }

  .history-new {
    color: #6366f1;
    font-weight: 600;
  }
}
</style>
