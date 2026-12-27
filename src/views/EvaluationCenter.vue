<template>
  <div class="evaluation-center">
    <div class="page-header">
      <div class="header-left">
        <h2 class="page-title">评测中心</h2>
        <p class="page-subtitle">批量运行检索链路，产出可复现的指标报告</p>
      </div>
    </div>

    <el-tabs v-model="activeTab" class="main-tabs" @tab-change="onTabChange">
      <!-- ========== Tab 1: 评测集 ========== -->
      <el-tab-pane label="评测集" name="datasets">
        <div class="tab-toolbar">
          <el-input
            v-model="datasetKeyword"
            placeholder="按名称搜索"
            clearable
            class="toolbar-search"
            :prefix-icon="Search"
            @keyup.enter="reloadDatasets"
            @clear="reloadDatasets"
          />
          <el-select
            v-model="datasetKbFilter"
            placeholder="按知识库过滤"
            clearable
            class="toolbar-filter"
            @change="reloadDatasets"
          >
            <el-option v-for="kb in kbOptions" :key="kb.id" :label="kb.name" :value="kb.id" />
          </el-select>
          <div class="toolbar-right">
            <el-button type="primary" @click="openCreateDataset">
              <el-icon><Plus /></el-icon>
              <span>新建评测集</span>
            </el-button>
          </div>
        </div>

        <el-table v-loading="datasetLoading" :data="datasets" stripe class="dataset-table">
          <el-table-column label="名称" min-width="220">
            <template #default="{ row }">
              <div class="dataset-name-cell" @click="openDatasetDetail(row)">
                <span class="dataset-name">{{ row.name }}</span>
                <span v-if="row.description" class="dataset-desc">{{ row.description }}</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column prop="kbName" label="知识库" width="150" />
          <el-table-column prop="caseCount" label="Case 数" width="100" align="center" />
          <el-table-column label="最近运行" width="200">
            <template #default="{ row }">
              <template v-if="row.lastRunAt">
                <div class="last-run-at">{{ formatTime(row.lastRunAt) }}</div>
                <el-tag v-if="row.lastRunState" :type="stateTagType(row.lastRunState)" size="small">
                  {{ stateLabel(row.lastRunState) }}
                </el-tag>
              </template>
              <span v-else class="muted-text">尚未运行</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="170" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" size="small" @click="openDatasetDetail(row)">详情</el-button>
              <el-button link type="primary" size="small" @click="openEditDataset(row)">编辑</el-button>
              <el-button link type="danger" size="small" @click="removeDataset(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <!-- ========== Tab 2: 运行记录 ========== -->
      <el-tab-pane label="运行记录" name="runs">
        <div class="tab-toolbar">
          <el-select
            v-model="runKbFilter"
            placeholder="按知识库过滤"
            clearable
            class="toolbar-filter"
            @change="reloadRuns"
          >
            <el-option v-for="kb in kbOptions" :key="kb.id" :label="kb.name" :value="kb.id" />
          </el-select>
          <el-select
            v-model="runStateFilter"
            placeholder="按状态过滤"
            clearable
            class="toolbar-filter"
            @change="reloadRuns"
          >
            <el-option label="待启动" value="PENDING" />
            <el-option label="运行中" value="RUNNING" />
            <el-option label="成功" value="SUCCESS" />
            <el-option label="失败" value="FAILED" />
            <el-option label="已取消" value="CANCELED" />
          </el-select>
          <el-date-picker
            v-model="runDateRange"
            type="datetimerange"
            range-separator="至"
            start-placeholder="开始时间"
            end-placeholder="结束时间"
            value-format="YYYY-MM-DDTHH:mm:ss"
            class="toolbar-date"
            @change="reloadRuns"
          />
          <div class="toolbar-right">
            <el-tooltip
              :disabled="selectedRunRows.length >= 2"
              content="请勾选至少 2 个同评测集的成功运行"
              placement="top"
            >
              <span>
                <el-button :disabled="selectedRunRows.length < 2" @click="openAblationCompare">
                  <el-icon><DataAnalysis /></el-icon>
                  <span>新建消融对比</span>
                </el-button>
              </span>
            </el-tooltip>
            <el-tooltip
              :disabled="!hasActiveRun"
              content="已有评测正在运行，请等待完成或先取消"
              placement="top"
            >
              <span>
                <el-button type="primary" :disabled="hasActiveRun" @click="openCreateRun">
                  <el-icon><VideoPlay /></el-icon>
                  <span>新建运行</span>
                </el-button>
              </span>
            </el-tooltip>
          </div>
        </div>

        <el-table
          ref="runTableRef"
          v-loading="runLoading"
          :data="runs"
          stripe
          class="run-table"
          @selection-change="onRunSelectionChange"
        >
          <el-table-column type="selection" width="44" :selectable="isRunSelectable" />
          <el-table-column label="运行名称" min-width="200">
            <template #default="{ row }">
              <el-link type="primary" :underline="false" @click="goRunDetail(row.id)">
                {{ row.name }}
              </el-link>
            </template>
          </el-table-column>
          <el-table-column label="版本 / 基线" width="170">
            <template #default="{ row }">
              <div class="version-cell">
                <el-tag v-if="row.isRelease" size="small" type="success" effect="plain">
                  {{ row.versionLabel || '已发布' }}
                </el-tag>
                <span v-else-if="row.versionLabel" class="version-text">{{ row.versionLabel }}</span>
                <el-tag
                  v-if="row.baselineId"
                  size="small"
                  :type="row.isDefaultBaseline ? 'success' : 'info'"
                  effect="light"
                >
                  {{ row.isDefaultBaseline ? '默认基线' : '基线' }}
                </el-tag>
                <span v-if="!row.isRelease && !row.versionLabel && !row.baselineId" class="muted-text">-</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column prop="datasetName" label="评测集" width="180" />
          <el-table-column prop="kbName" label="知识库" width="140" />
          <el-table-column label="状态" width="110" align="center">
            <template #default="{ row }">
              <el-tag :type="stateTagType(row.state)" size="small" effect="light">
                {{ stateLabel(row.state) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="进度" width="180">
            <template #default="{ row }">
              <el-progress
                v-if="row.state === 'RUNNING'"
                :percentage="row.totalCases ? Math.round((row.progress / row.totalCases) * 100) : 0"
                :stroke-width="6"
              />
              <span v-else class="progress-text">{{ row.progress }} / {{ row.totalCases }}</span>
            </template>
          </el-table-column>
          <el-table-column label="Hit Rate@5" width="150" align="center">
            <template #header>
              <el-tooltip
                content="主口径为内容级（文本命中）：标注的证据文本出现在前 5 条才算命中；历史运行无内容级数据时回退切片级、文档级"
                placement="top"
              >
                <span class="caliber-header">Hit Rate@5</span>
              </el-tooltip>
            </template>
            <template #default="{ row }">
              <span v-if="row.hitRateAt5 != null" class="metric-value">{{ formatPercent(row.hitRateAt5) }}</span>
              <span v-else class="muted-text">-</span>
              <span v-if="row.hitRateLevel" class="caliber-tag">{{ caliberLabel(row.hitRateLevel) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="较基线 Hit@5" width="120" align="center">
            <template #header>
              <el-tooltip content="仅在与默认基线口径一致时计算差值，口径不同则显示 -" placement="top">
                <span class="caliber-header">较基线 Hit@5</span>
              </el-tooltip>
            </template>
            <template #default="{ row }">
              <span v-if="row.deltaHitRateAt5 != null" class="metric-value" :class="deltaClass(row.deltaHitRateAt5)">
                {{ formatDelta(row.deltaHitRateAt5) }}
              </span>
              <span v-else class="muted-text">-</span>
            </template>
          </el-table-column>
          <el-table-column label="平均耗时" width="120" align="center">
            <template #header>
              <el-tooltip
                content="单条 Case 端到端平均耗时（检索 + 精排 + 生成），单位毫秒"
                placement="top"
              >
                <span class="caliber-header">平均耗时</span>
              </el-tooltip>
            </template>
            <template #default="{ row }">
              <span v-if="row.avgMs != null" class="metric-value">{{ row.avgMs }}ms</span>
              <span v-else class="muted-text">-</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="170" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" size="small" @click="goRunDetail(row.id)">查看</el-button>
              <el-button
                v-if="row.state === 'RUNNING' || row.state === 'PENDING'"
                link
                type="warning"
                size="small"
                @click="cancelRun(row)"
              >
                取消
              </el-button>
              <el-button link type="danger" size="small" @click="removeRun(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>

        <div class="pagination-row">
          <el-pagination
            v-model:current-page="runPage"
            :page-size="runPageSize"
            :total="runTotal"
            layout="total, prev, pager, next"
            @current-change="reloadRuns"
          />
        </div>
      </el-tab-pane>
    </el-tabs>

    <!-- ========== 新建 / 编辑评测集 Dialog ========== -->
    <el-dialog
      v-model="datasetDialogVisible"
      :title="editingDatasetId ? '编辑评测集' : '新建评测集'"
      width="480px"
    >
      <el-form :model="datasetForm" label-width="90px">
        <el-form-item label="名称" required>
          <el-input v-model="datasetForm.name" placeholder="例如：产品核心功能回归集" />
        </el-form-item>
        <el-form-item v-if="!editingDatasetId" label="知识库" required>
          <el-select v-model="datasetForm.kbId" class="full-width" placeholder="选择知识库">
            <el-option v-for="kb in kbOptions" :key="kb.id" :label="kb.name" :value="kb.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="datasetForm.description" type="textarea" :rows="3" placeholder="可选" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="datasetDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="datasetSaving" @click="confirmSaveDataset">保存</el-button>
      </template>
    </el-dialog>

    <!-- ========== 从文档生成 Case Dialog ========== -->
    <el-dialog
      v-model="generateDialogVisible"
      title="从文档片段自动生成评测 Case"
      width="560px"
      :close-on-click-modal="!generateRunning"
      :close-on-press-escape="!generateRunning"
      :show-close="!generateRunning"
    >
      <el-form :model="generateForm" label-width="130px">
        <el-form-item label="选择文档">
          <el-select
            v-model="generateForm.documentIds"
            multiple
            clearable
            collapse-tags
            collapse-tags-tooltip
            placeholder="不选则使用该知识库全部已切片文档"
            class="full-width"
          >
            <el-option
              v-for="doc in kbDocuments"
              :key="doc.id"
              :label="doc.title || doc.fileName"
              :value="doc.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="每文档取样">
          <el-input-number
            v-model="generateForm.chunksPerDoc"
            :min="1"
            :max="20"
          />
          <span class="form-tip">均匀取样，避免只取头尾</span>
        </el-form-item>
        <el-form-item label="每片段最多问题数">
          <el-input-number
            v-model="generateForm.questionsPerChunk"
            :min="1"
            :max="3"
          />
          <span class="form-tip">1~3，每个片段最多生成几条问题</span>
        </el-form-item>
        <el-form-item label="标准答案">
          <el-radio-group v-model="generateForm.answerMode">
            <el-radio-button value="ALL">全部生成</el-radio-button>
            <el-radio-button value="RATIO">按比例</el-radio-button>
            <el-radio-button value="NONE">不生成</el-radio-button>
          </el-radio-group>
          <div
            v-if="generateForm.answerMode === 'RATIO'"
            style="display: flex; align-items: center; gap: 8px; margin-top: 8px"
          >
            <el-slider
              v-model="generateForm.answerRatio"
              :min="0.1"
              :max="1"
              :step="0.1"
              style="width: 220px"
            />
            <span class="muted-text">{{ Math.round(generateForm.answerRatio * 100) }}%</span>
          </div>
        </el-form-item>
        <el-alert
          type="info"
          :closable="false"
          title="说明"
          show-icon
          description="调用当前生效的对话模型（模型配置 → CHAT，云端模型会产生 token 消耗）基于文档片段反向问出自然语言问题；任务在后台异步执行，生成过程可随时取消；单次最多处理 40 个片段。已出过题的片段会自动跳过；质检淘汰时实际条数会少于取样片段可生成的数量。自动生成的 Case 统一为 fact（单点事实）题型，其他题型请人工创建。"
        />
        <div v-if="generating || generateTask" class="generate-progress">
          <el-progress
            :percentage="generatePercent"
            :color="generateProgressColor"
            :stroke-width="8"
          />
          <div class="generate-progress-text">{{ generateProgressText }}</div>
          <el-button
            v-if="skippedDetailList.length"
            link
            type="primary"
            size="small"
            class="generate-skipped-link"
            @click="skippedDetailVisible = true"
          >
            查看跳过的 {{ skippedDetailList.length }} 个片段
          </el-button>
          <div v-if="generateTask?.errorMessage" class="generate-progress-error">
            {{ generateTask.errorMessage }}
          </div>
        </div>
      </el-form>
      <template #footer>
        <el-button v-if="generateRunning" @click="cancelGenerate">取消任务</el-button>
        <el-button v-else @click="closeGenerateDialog">
          {{ generateTask ? '关闭' : '取消' }}
        </el-button>
        <el-button
          type="primary"
          :loading="generating"
          :disabled="generateRunning"
          @click="confirmGenerate"
        >
          开始生成
        </el-button>
      </template>
    </el-dialog>

    <!-- ========== 跳过的片段明细 Dialog ========== -->
    <el-dialog
      v-model="skippedDetailVisible"
      title="生成时被跳过的片段"
      width="720px"
    >
      <div class="skipped-detail-hint">
        以下片段未能生成可入库的 Case，已自动跳过；已生成的 Case 不受影响。
      </div>
      <el-table :data="skippedDetailList" stripe max-height="420" size="small">
        <el-table-column prop="documentName" label="文档" min-width="160" show-overflow-tooltip />
        <el-table-column label="片段" width="80" align="center">
          <template #default="{ row }">
            #{{ row.chunkIndex }}
          </template>
        </el-table-column>
        <el-table-column prop="reason" label="跳过原因" min-width="200" show-overflow-tooltip />
        <el-table-column label="片段内容" min-width="240">
          <template #default="{ row }">
            <span class="skipped-preview" :title="row.preview">{{ row.preview }}</span>
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="skippedDetailVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- ========== 评测集详情 Drawer ========== -->
    <el-drawer v-model="detailVisible" :title="detail?.name ?? '评测集详情'" size="72%">
      <div v-if="detail" class="dataset-detail">
        <div class="detail-meta">
          <span>知识库：{{ detail.kbName }}</span>
          <span class="dot">·</span>
          <span>Case 数：{{ detail.caseCount }}</span>
          <span class="dot">·</span>
          <span>创建时间：{{ formatTime(detail.createdAt) }}</span>
        </div>

        <div class="detail-toolbar">
          <el-button type="primary" size="small" @click="openCaseDialog()">
            <el-icon><Plus /></el-icon>
            <span>新增 Case</span>
          </el-button>
          <el-button size="small" @click="openGenerateDialog()">
            <el-icon><VideoPlay /></el-icon>
            <span>从文档生成</span>
          </el-button>
          <el-button size="small" @click="exportDataset">导出 JSON</el-button>
          <el-upload
            :show-file-list="false"
            accept=".json"
            :http-request="handleImport"
            class="import-upload"
          >
            <el-button size="small" :loading="importing">导入 JSON</el-button>
          </el-upload>
          <el-button
            v-if="pendingCases.length"
            size="small"
            type="warning"
            plain
            @click="confirmCases(pendingCases.map((c) => c.id))"
          >
            确认全部待确认（{{ pendingCases.length }}）
          </el-button>
        </div>

        <el-table v-loading="caseLoading" :data="detail.cases" stripe size="small">
          <el-table-column type="index" width="60" label="#" />
          <el-table-column prop="query" label="问题" min-width="240" />
          <el-table-column label="相关文档" min-width="200">
            <template #default="{ row }">
              <div class="doc-tags">
                <el-tag
                  v-for="doc in row.relevantDocuments"
                  :key="doc.id"
                  size="small"
                  effect="plain"
                  type="info"
                >
                  {{ doc.name }}
                </el-tag>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="题型" width="160">
            <template #default="{ row }">
              <el-tag v-if="row.caseType" size="small" effect="plain">
                {{ caseTypeLabel(row.caseType) }}
              </el-tag>
              <span v-else class="muted-text">未分类</span>
            </template>
          </el-table-column>
          <el-table-column label="标签" width="160">
            <template #default="{ row }">
              <el-tag v-for="t in row.tags" :key="t" size="small" class="tag-gap">
                {{ tagLabel(t) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="90" align="center">
            <template #default="{ row }">
              <el-tag :type="row.reviewed ? 'success' : 'warning'" size="small" effect="plain">
                {{ row.reviewed ? '已确认' : '待确认' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="sortOrder" label="排序" width="80" align="center" />
          <el-table-column label="操作" width="160" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" size="small" @click="openCaseDialog(row)">编辑</el-button>
              <el-button
                v-if="!row.reviewed"
                link
                type="success"
                size="small"
                @click="confirmCases([row.id])"
              >
                确认
              </el-button>
              <el-button link type="danger" size="small" @click="removeCase(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </el-drawer>

    <!-- ========== 新增 / 编辑 Case Dialog ========== -->
    <el-dialog
      v-model="caseDialogVisible"
      :title="editingCaseId ? '编辑 Case' : '新增 Case'"
      width="720px"
    >
      <el-form :model="caseForm" label-width="90px">
        <el-form-item label="问题" required>
          <div class="ai-draft-field">
            <div class="ai-draft-toolbar">
              <span class="ai-draft-hint">
                可点右侧「AI 生成」选择题型，从所选证据切片反推问题；对比 / 多跳需至少 2 条切片
              </span>
              <el-dropdown
                split-button
                size="small"
                type="primary"
                :disabled="queryDrafting"
                @click="generateQueryDraft('fact')"
                @command="generateQueryDraft"
              >
                {{ queryDrafting ? '生成中…' : 'AI 生成' }}
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item command="fact" :disabled="!caseForm.relevantChunkIds.length">
                      自动（单点事实）
                    </el-dropdown-item>
                    <el-dropdown-item command="process" :disabled="!caseForm.relevantChunkIds.length">
                      流程型（问完整步骤）
                    </el-dropdown-item>
                    <el-dropdown-item
                      command="comparison"
                      :disabled="caseForm.relevantChunkIds.length < 2"
                    >
                      对比型（需 ≥2 条切片）
                    </el-dropdown-item>
                    <el-dropdown-item
                      command="multi-hop"
                      :disabled="caseForm.relevantChunkIds.length < 2"
                    >
                      多跳型（需 ≥2 条切片）
                    </el-dropdown-item>
                    <el-dropdown-item
                      command="negative-statement"
                      :disabled="!caseForm.relevantChunkIds.length"
                    >
                      否定型（原文明确不支持）
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </div>
            <el-input
              v-model="caseForm.query"
              type="textarea"
              :rows="3"
              placeholder="测试问题，也可用 AI 由证据切片反推"
            />
          </div>
        </el-form-item>
        <el-form-item label="相关文档" required>
          <div class="muted-text small" style="margin-bottom: 6px; line-height: 1.6">
            评测集绑定知识库「{{ docKbName || '未选择' }}」，仅可选该库文档，共 {{ docTotal }} 篇；
            其他知识库的文档请为其单独创建评测集。
          </div>
          <el-select
            v-model="caseForm.relevantDocumentIds"
            multiple
            filterable
            :loading="docLoading"
            class="full-width"
            placeholder="按文件名搜索并选择相关文档"
            @change="rememberSelectedDocNames"
          >
            <el-option
              v-for="doc in docOptions"
              :key="doc.id"
              :label="doc.fileName"
              :value="doc.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="证据切片">
          <div class="chunk-select full-width">
            <div class="chunk-select-bar">
              <el-button
                size="small"
                :disabled="caseForm.relevantDocumentIds.length === 0 || chunkLoading"
                :loading="chunkLoading"
                @click="chunkPickerVisible = true"
              >
                {{ selectedChunkItems.length ? '调整证据切片' : '选择证据切片' }}
              </el-button>
              <span class="chunk-select-count">
                {{
                  selectedChunkItems.length
                    ? `已选 ${selectedChunkItems.length} 条（${selectedChunkGroups.length} 篇文档）`
                    : '未选择，按文档级命中'
                }}
              </span>
              <el-button
                v-if="selectedChunkItems.length"
                link
                size="small"
                type="danger"
                @click="caseForm.relevantChunkIds = []"
              >
                清空
              </el-button>
            </div>
            <div class="chunk-hint">
              选择证据切片后按切片级命中；不选择则回退文档级命中。
            </div>
            <div v-if="selectedChunkGroups.length" class="chunk-chip-list">
              <div v-for="group in selectedChunkGroups" :key="group.documentId" class="chunk-chip-row">
                <span class="chunk-chip-file" :title="group.fileName">{{ group.fileName }}</span>
                <el-tag
                  v-for="item in group.items"
                  :key="item.id"
                  size="small"
                  effect="plain"
                  closable
                  :title="item.preview"
                  @close="removeSelectedChunk(item.id)"
                >
                  #{{ item.index + 1 }} {{ item.preview }}
                </el-tag>
              </div>
            </div>
          </div>
        </el-form-item>
        <el-form-item label="标准答案">
          <div class="ai-draft-field">
            <div class="ai-draft-toolbar">
              <span class="ai-draft-hint">
                用于语义评分（事实正确性 / 上下文召回）与人工评分参照
              </span>
              <el-button
                size="small"
                text
                type="primary"
                :loading="referenceDrafting"
                @click="generateReferenceDraft"
              >
                AI 生成
              </el-button>
            </div>
            <el-input
              v-model="caseForm.referenceAnswer"
              type="textarea"
              :rows="4"
              placeholder="可点右侧「AI 生成」基于证据切片生成草稿，再人工校对"
            />
            <div class="chunk-hint">
              草稿仅依据所选证据切片生成，不含引用编号；结果不会自动保存，仍需点击「保存」。
              模型取「模型配置 → 评测标注」，未配置时回退对话模型。
              建议抽检后再用于语义评分，避免参考答案与模型答案同源导致指标虚高。
            </div>
          </div>
        </el-form-item>
        <el-form-item label="题型">
          <el-select
            v-model="caseForm.caseType"
            clearable
            class="full-width"
            placeholder="选择题型（用于分组统计）"
          >
            <el-option
              v-for="option in CASE_TYPE_OPTIONS"
              :key="option.value"
              :label="option.label"
              :value="option.value"
            />
          </el-select>
          <div class="chunk-hint tag-hint">
            一道题只选一个主考点；文档明确写「不支持」的题选「否定型」，它仍计入检索指标。
          </div>
        </el-form-item>
        <el-form-item label="标签">
          <el-select
            v-model="caseForm.tags"
            multiple
            filterable
            allow-create
            clearable
            class="full-width"
            placeholder="可选，回车添加自定义标签"
          >
            <el-option
              v-for="option in TAG_PRESETS"
              :key="option.value"
              :label="option.label"
              :value="option.value"
            />
          </el-select>
          <div class="chunk-hint tag-hint">
            负样本表示知识库中确实没有答案、期望系统拒答，不计入检索指标。
          </div>
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="caseForm.sortOrder" :min="0" :max="9999" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="caseDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="caseSaving" @click="confirmSaveCase">保存</el-button>
      </template>
    </el-dialog>

    <!-- ========== 证据切片选择器 ========== -->
    <ChunkPickerDialog
      v-model="chunkPickerVisible"
      :documents="chunkDocuments"
      :groups="chunkGroups"
      :loading-doc-ids="chunkLoadingIds"
      :selected="caseForm.relevantChunkIds"
      @load-document="loadChunkDoc"
      @load-all="loadAllChunkDocs"
      @confirm="applySelectedChunks"
    />

    <!-- ========== 新建运行 Dialog ========== -->
    <el-dialog v-model="showCreateRun" title="新建评测运行" width="780px">
      <el-alert type="info" :closable="false" show-icon class="run-alert">
        <template #title>
          配置与当前生效参数将整体快照，运行期间改参数不影响本次评测。评测与线上问答共用 Rerank / 本地
          LLM 资源，建议在低峰期运行。
        </template>
      </el-alert>
      <div class="run-dialog-body">
        <div class="run-section">
          <h4 class="run-section-title">基本信息</h4>
          <el-form :model="runForm" label-width="100px">
            <el-form-item label="运行名称" required>
              <el-input v-model="runForm.name" />
            </el-form-item>
            <el-form-item label="评测集" required>
              <el-select v-model="runForm.datasetId" class="full-width">
                <el-option
                  v-for="ds in datasets"
                  :key="ds.id"
                  :label="`${ds.name} （已确认 ${ds.reviewedCaseCount ?? ds.caseCount}/${ds.caseCount}）`"
                  :value="ds.id"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="可运行 Case">
              <span class="muted-text">
                已确认 {{ selectedDataset?.reviewedCaseCount ?? 0 }} 条，共
                {{ selectedDataset?.caseCount ?? 0 }} 条；待确认 Case 不参与本次运行
              </span>
            </el-form-item>
          </el-form>
        </div>

        <div class="run-section">
          <h4 class="run-section-title">检索策略</h4>
          <el-form :model="runForm" label-width="100px">
            <el-form-item label="策略">
              <el-radio-group v-model="runForm.strategy">
                <el-radio-button value="hybrid">混合检索</el-radio-button>
                <el-radio-button value="vector">仅向量</el-radio-button>
                <el-radio-button value="bm25">仅 BM25</el-radio-button>
              </el-radio-group>
            </el-form-item>
            <el-form-item label="Top-K">
              <el-input-number v-model="runForm.topK" :min="1" :max="50" />
              <span class="field-hint">每路原始候选上限（1~50），阈值过滤后可能更少</span>
            </el-form-item>
            <el-form-item v-if="runForm.strategy !== 'bm25'" label="向量相似度阈值">
              <el-slider v-model="runForm.threshold" :min="0" :max="1" :step="0.05" class="full-width" />
              <span class="muted-text small">{{ runForm.threshold }}</span>
            </el-form-item>
            <el-form-item v-if="runForm.strategy !== 'vector'" label="BM25 相对分数阈值">
              <el-slider v-model="runForm.bm25Threshold" :min="0" :max="1" :step="0.05" class="full-width" />
              <span class="muted-text small">{{ runForm.bm25Threshold }}（0 表示不过滤）</span>
            </el-form-item>
            <el-form-item v-if="runForm.strategy === 'hybrid'" label="RRF 平滑系数">
              <el-input-number v-model="runForm.rrfK" :min="1" :max="200" />
            </el-form-item>
          </el-form>
        </div>

        <div class="run-section">
          <h4 class="run-section-title">精排设置</h4>
          <el-form :model="runForm" label-width="100px">
            <el-form-item label="启用 Rerank">
              <el-switch v-model="runForm.enableRerank" />
            </el-form-item>
            <template v-if="runForm.enableRerank">
              <el-form-item label="精排阈值">
                <el-slider v-model="runForm.rerankThreshold" :min="-20" :max="20" :step="0.5" class="full-width" />
                <span class="muted-text small">{{ runForm.rerankThreshold }}</span>
              </el-form-item>
              <el-form-item v-if="runForm.strategy === 'hybrid'" label="Rerank 阶段">
                <el-radio-group v-model="runForm.rerankStage">
                  <el-radio value="fuse_rerank">先融合再精排</el-radio>
                  <el-radio value="rerank_fuse">先精排再融合</el-radio>
                </el-radio-group>
              </el-form-item>
              <el-form-item label="候选池倍数">
                <el-input-number v-model="runForm.candidateMultiplier" :min="1" :max="10" />
              </el-form-item>
              <el-form-item label="候选池上限">
                <el-input-number v-model="runForm.maxCandidates" :min="1" :max="500" />
              </el-form-item>
              <el-form-item label="精排候选上限">
                <el-input-number v-model="runForm.rerankMaxDocs" :min="1" :max="25" />
              </el-form-item>
              <el-form-item label="最终返回数">
                <el-input-number v-model="runForm.topN" :min="1" :max="50" />
              </el-form-item>
            </template>
          </el-form>
        </div>

        <div class="run-section">
          <h4 class="run-section-title">查询改写</h4>
          <el-form :model="runForm" label-width="100px">
            <el-form-item label="启用改写">
              <el-radio-group v-model="runForm.rewriteMode">
                <el-radio value="follow">跟随参数管理</el-radio>
                <el-radio value="on">强制开启</el-radio>
                <el-radio value="off">强制关闭</el-radio>
              </el-radio-group>
            </el-form-item>
          </el-form>
        </div>

        <div class="run-section">
          <h4 class="run-section-title">生成层评测</h4>
          <el-form :model="runForm" label-width="100px">
            <el-form-item label="答案生成">
              <el-switch v-model="runForm.enableAnswerGeneration" />
              <span class="muted-text small" style="margin-left: 8px">
                检索后调用 LLM 生成答案，用于人工评分底稿与 RAGAS 语义评分
              </span>
            </el-form-item>
            <el-form-item label="系统级拒答">
              <el-switch v-model="runForm.enableRefusal" />
              <span class="muted-text small" style="margin-left: 8px">
                检索证据不足时不调用 LLM，直接返回拒答文案（阈值读取参数管理 retrieval.refusal*）
              </span>
            </el-form-item>
            <el-form-item v-if="runForm.enableRefusal">
              <el-alert type="info" :closable="false" show-icon>
                <template #title>
                  负样本（tags 含 no-answer）用于计算拒答准确率，正样本被拒答计入误拒率。
                </template>
              </el-alert>
            </el-form-item>
            <el-form-item v-if="runForm.enableAnswerGeneration">
              <el-alert type="warning" :closable="false" show-icon>
                <template #title>
                  开启后每条有标准答案的 Case 将额外调用一次 LLM，请注意 token 成本与耗时。
                </template>
              </el-alert>
            </el-form-item>
          </el-form>
        </div>
      </div>
      <template #footer>
        <el-button @click="showCreateRun = false">取消</el-button>
        <el-button type="primary" :loading="creatingRun" @click="confirmCreateRun">
          创建并启动
        </el-button>
      </template>
    </el-dialog>

    <!-- ========== 新建消融对比 Dialog ========== -->
    <el-dialog
      v-model="ablationDialogVisible"
      title="新建消融对比"
      width="96%"
      top="3vh"
      destroy-on-close
    >
      <AblationComparePanel v-if="ablationDialogVisible" :run-ids="ablationRunIds" />
      <template #footer>
        <el-button @click="ablationDialogVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox, type TableInstance, type UploadRequestOptions } from 'element-plus'
import { DataAnalysis, Plus, Search, VideoPlay } from '@element-plus/icons-vue'
import { evalApi } from '@/api/evaluation'
import { CASE_TYPE_OPTIONS, caseTypeLabel } from '@/utils/evalCaseType'
import AblationComparePanel from '@/components/evaluation/AblationComparePanel.vue'
import ChunkPickerDialog from '@/components/evaluation/ChunkPickerDialog.vue'
import { knowledgeBaseApi } from '@/api/knowledgeBase'
import { knowledgeManagementApi } from '@/api/knowledge-management'
import { chunkApi } from '@/api/knowledge-chunk'
import { paramApi } from '@/api/param'
import type { KnowledgeBaseItem } from '@/types/knowledge-base'
import type { SavedChunkItem } from '@/types/knowledge-chunk'
import type {
  EvalCaseVO,
  EvalDatasetDetailVO,
  EvalDatasetVO,
  EvalGenerateTaskVO,
  EvalRunState,
  EvalRunVO
} from '@/types/evaluation'

const router = useRouter()

// ---------- Tab & 基础数据 ----------
const activeTab = ref<'datasets' | 'runs'>('datasets')
const kbOptions = ref<KnowledgeBaseItem[]>([])

// ---------- 评测集 ----------
const datasets = ref<EvalDatasetVO[]>([])
const datasetLoading = ref(false)
const datasetKeyword = ref('')
const datasetKbFilter = ref<number | null>(null)

const reloadDatasets = async () => {
  datasetLoading.value = true
  try {
    datasets.value = await evalApi.getDatasets({
      kbId: datasetKbFilter.value ?? undefined,
      keyword: datasetKeyword.value.trim() || undefined
    })
  } finally {
    datasetLoading.value = false
  }
}

// 新建 / 编辑评测集
const datasetDialogVisible = ref(false)
const datasetSaving = ref(false)
const editingDatasetId = ref<number | null>(null)
const datasetForm = reactive<{ kbId: number | null; name: string; description: string }>({
  kbId: null,
  name: '',
  description: ''
})

const openCreateDataset = () => {
  editingDatasetId.value = null
  datasetForm.kbId = kbOptions.value[0]?.id ?? null
  datasetForm.name = ''
  datasetForm.description = ''
  datasetDialogVisible.value = true
}

const openEditDataset = (row: EvalDatasetVO) => {
  editingDatasetId.value = row.id
  datasetForm.kbId = row.kbId
  datasetForm.name = row.name
  datasetForm.description = row.description ?? ''
  datasetDialogVisible.value = true
}

const confirmSaveDataset = async () => {
  if (!datasetForm.name.trim()) {
    ElMessage.warning('名称不能为空')
    return
  }
  if (!editingDatasetId.value && !datasetForm.kbId) {
    ElMessage.warning('请选择知识库')
    return
  }
  datasetSaving.value = true
  try {
    if (editingDatasetId.value) {
      await evalApi.updateDataset(editingDatasetId.value, {
        name: datasetForm.name.trim(),
        description: datasetForm.description
      })
    } else {
      await evalApi.createDataset({
        kbId: datasetForm.kbId!,
        name: datasetForm.name.trim(),
        description: datasetForm.description
      })
    }
    ElMessage.success('保存成功')
    datasetDialogVisible.value = false
    await reloadDatasets()
  } finally {
    datasetSaving.value = false
  }
}

const removeDataset = async (row: EvalDatasetVO) => {
  try {
    await ElMessageBox.confirm(`确认删除评测集「${row.name}」？`, '删除确认', { type: 'warning' })
  } catch {
    return
  }
  await evalApi.deleteDataset(row.id)
  ElMessage.success('已删除')
  await reloadDatasets()
}

// ---------- 评测集详情 ----------
const detailVisible = ref(false)
const detail = ref<EvalDatasetDetailVO | null>(null)
const caseLoading = ref(false)

const openDatasetDetail = async (row: EvalDatasetVO) => {
  detailVisible.value = true
  caseLoading.value = true
  try {
    detail.value = await evalApi.getDataset(row.id)
  } finally {
    caseLoading.value = false
  }
}

const reloadDetail = async () => {
  if (!detail.value) return
  caseLoading.value = true
  try {
    detail.value = await evalApi.getDataset(detail.value.id)
  } finally {
    caseLoading.value = false
  }
  await reloadDatasets()
}

/** 待确认的 Case：自动生成后未人工确认，不参与正式跑批 */
const pendingCases = computed(() => (detail.value?.cases ?? []).filter((item) => !item.reviewed))

const confirmCases = async (ids: number[]) => {
  if (!detail.value || ids.length === 0) return
  const res = await evalApi.reviewCases(detail.value.id, ids)
  ElMessage.success(`已确认 ${res.reviewed} 条 Case`)
  await reloadDetail()
}

const exportDataset = async () => {
  if (!detail.value) return
  await evalApi.exportDataset(detail.value.id)
}

const importing = ref(false)
const handleImport = async (options: UploadRequestOptions) => {
  if (!detail.value) return
  importing.value = true
  try {
    const res = await evalApi.importCases(detail.value.id, options.file as File)
    ElMessage.success(`导入完成：成功 ${res.imported} 条，失败 ${res.failed} 条`)
    if (res.message) ElMessage.warning(res.message)
    await reloadDetail()
  } finally {
    importing.value = false
  }
}

// ---------- 从文档生成 Case ----------
const generateDialogVisible = ref(false)
const generating = ref(false)
const generateTask = ref<EvalGenerateTaskVO | null>(null)
/** 被跳过片段明细弹窗：任务结束后自动弹出，也可从进度区手动打开 */
const skippedDetailVisible = ref(false)
const skippedDetailList = computed(() => generateTask.value?.skippedDetail ?? [])
const kbDocuments = ref<{ id: number; title?: string; fileName?: string }[]>([])
const generateForm = reactive({
  documentIds: [] as number[],
  chunksPerDoc: 5,
  questionsPerChunk: 2,
  answerMode: 'ALL' as 'ALL' | 'RATIO' | 'NONE',
  answerRatio: 0.7
})

// 生成任务在后台异步执行，这里通过轮询任务状态展示进度
let generateTimer: ReturnType<typeof setInterval> | null = null
let generatePollFailures = 0

const generateRunning = computed(() => {
  const state = generateTask.value?.state
  return state === 'PENDING' || state === 'RUNNING'
})

const generatePercent = computed(() => {
  const task = generateTask.value
  if (!task || !task.totalChunks) return 0
  return Math.min(100, Math.round((task.processedChunks / task.totalChunks) * 100))
})

const generateProgressColor = computed(() => {
  const state = generateTask.value?.state
  if (state === 'SUCCESS') return '#22c55e'
  if (state === 'FAILED') return '#ef4444'
  if (state === 'CANCELED') return '#f59e0b'
  return undefined
})

const generateProgressText = computed(() => {
  const task = generateTask.value
  if (!task) return '正在提交生成任务…'
  const skipped = task.skippedChunks > 0 ? `，跳过 ${task.skippedChunks} 个片段` : ''
  const base = `已处理片段 ${task.processedChunks}/${task.totalChunks}，已生成 ${task.generatedCount} 条${skipped}`
  if (task.state === 'SUCCESS') return `${base}（完成）`
  if (task.state === 'CANCELED') return `${base}（已取消，已生成内容保留）`
  if (task.state === 'FAILED') return `${base}（失败）`
  return `${base}，请保持页面打开`
})

const stopGeneratePolling = () => {
  if (generateTimer) {
    clearInterval(generateTimer)
    generateTimer = null
  }
  generatePollFailures = 0
}

const finishGenerate = async (task: EvalGenerateTaskVO) => {
  stopGeneratePolling()
  if (task.state === 'SUCCESS') {
    if (task.generatedCount === 0) {
      ElMessage.warning(
        `未能生成任何问题（跳过文档 ${task.skippedDocs}，跳过片段 ${task.skippedChunks}），` +
        `请确认所选文档已完成切片`
      )
    } else if (task.skippedChunks > 0) {
      ElMessage.warning(
        `生成完成：新增 ${task.generatedCount} 条，${task.skippedChunks} 个片段未生成有效问题，已自动跳过`
      )
    } else {
      ElMessage.success(
        `生成完成：新增 ${task.generatedCount} 条，处理片段 ${task.processedChunks}/${task.totalChunks}`
      )
    }
  } else if (task.state === 'CANCELED') {
    ElMessage.info(`任务已取消，已生成 ${task.generatedCount} 条`)
  } else {
    ElMessage.error(task.errorMessage || '生成失败')
  }
  // 有片段被跳过时弹出明细，说明具体是哪条、为什么被跳过
  if (task.state !== 'FAILED' && skippedDetailList.value.length) {
    skippedDetailVisible.value = true
  }
  await reloadDetail()
  await reloadDatasets()
}

const pollGenerateTask = (taskId: number) => {
  stopGeneratePolling()
  const tick = async () => {
    try {
      const task = await evalApi.getGenerateTask(taskId)
      generateTask.value = task
      generatePollFailures = 0
      if (task.state !== 'PENDING' && task.state !== 'RUNNING') {
        await finishGenerate(task)
      }
    } catch {
      // 单次失败不终止；连续失败说明服务不可达，停止轮询避免无限重试
      generatePollFailures += 1
      if (generatePollFailures >= 5) {
        stopGeneratePolling()
        ElMessage.error('生成进度查询失败，请稍后刷新页面查看结果')
      }
    }
  }
  void tick()
  generateTimer = setInterval(() => {
    void tick()
  }, 2000)
}

const openGenerateDialog = async () => {
  if (!detail.value) return
  stopGeneratePolling()
  generateTask.value = null
  skippedDetailVisible.value = false
  generateForm.documentIds = []
  generateForm.chunksPerDoc = 5
  generateForm.questionsPerChunk = 2
  generateForm.answerMode = 'ALL'
  generateForm.answerRatio = 0.7
  generateDialogVisible.value = true

  // 加载该 KB 下的文档列表供选择
  try {
    const res = await knowledgeManagementApi.getList({
      kbId: detail.value.kbId,
      pageNum: 1,
      pageSize: 200
    })
    // 后端分页返回有 .records；全量返回本身就是数组，两种都兼容
    kbDocuments.value = Array.isArray(res) ? res : (res.records ?? [])
  } catch {
    kbDocuments.value = []
  }
}

const closeGenerateDialog = () => {
  stopGeneratePolling()
  generateDialogVisible.value = false
}

const confirmGenerate = async () => {
  if (!detail.value) return
  generating.value = true
  generateTask.value = null
  try {
    const res = await evalApi.generateCases(detail.value.id, {
      documentIds: generateForm.documentIds.length ? generateForm.documentIds : undefined,
      chunksPerDoc: generateForm.chunksPerDoc,
      questionsPerChunk: generateForm.questionsPerChunk,
      answerPolicy: {
        mode: generateForm.answerMode,
        ratio: generateForm.answerMode === 'RATIO' ? generateForm.answerRatio : undefined
      }
    })
    pollGenerateTask(res.taskId)
    if (res.notice) {
      ElMessage.info(res.notice)
    }
  } catch {
    // 错误提示已由请求拦截器统一处理
  } finally {
    generating.value = false
  }
}

const cancelGenerate = async () => {
  const task = generateTask.value
  if (!task) return
  try {
    await evalApi.cancelGenerateTask(task.id)
    ElMessage.info('已提交取消请求')
  } catch {
    // 错误提示已由请求拦截器统一处理
  }
}

watch(generateDialogVisible, (visible) => {
  if (!visible) stopGeneratePolling()
})

onUnmounted(stopGeneratePolling)

// Case 编辑
const caseDialogVisible = ref(false)
const caseSaving = ref(false)
const editingCaseId = ref<number | null>(null)
const caseForm = reactive<{
  query: string
  relevantDocumentIds: number[]
  relevantChunkIds: number[]
  referenceAnswer: string
  caseType: string
  tags: string[]
  sortOrder: number
}>({
  query: '',
  relevantDocumentIds: [],
  relevantChunkIds: [],
  referenceAnswer: '',
  caseType: '',
  tags: [],
  sortOrder: 0
})

/** 标签预设：负样本属于评测语义而非题型，因此留在标签里 */
const TAG_PRESETS = [{ value: 'no-answer', label: '负样本（无答案，计入拒答）' }]
/** 标签展示映射：负样本显示中文，其余自由文本原样显示 */
const TAG_LABELS: Record<string, string> = Object.fromEntries(
  TAG_PRESETS.map((option) => [option.value, option.label])
)
const tagLabel = (tag: string) => TAG_LABELS[tag] ?? tag

const docOptions = ref<Array<{ id: number; fileName: string }>>([])
const docLoading = ref(false)
/** 当前评测集所属知识库的文档总数（仅该库文档可作为相关文档） */
const docTotal = ref(0)
/** 当前评测集所属知识库名称，用于下拉框下方提示 */
const docKbName = ref('')
/** 已选文档名快照：重新加载列表时用于回显不在列表内的历史文档 */
const docNameMap = reactive(new Map<number, string>())
/** 切片按文档懒加载：只缓存已请求过的文档，避免每次改文档都全量重拉 */
const chunkCache = reactive(
  new Map<number, { documentId: number; fileName: string; chunks: SavedChunkItem[] }>()
)
const chunkLoadingIds = ref<number[]>([])
const chunkLoading = computed(() => chunkLoadingIds.value.length > 0)

const chunkGroups = computed(() =>
  caseForm.relevantDocumentIds
    .map((documentId) => chunkCache.get(documentId))
    .filter(
      (group): group is { documentId: number; fileName: string; chunks: SavedChunkItem[] } =>
        Boolean(group)
    )
)

const chunkDocuments = computed(() =>
  caseForm.relevantDocumentIds.map((documentId) => ({
    documentId,
    fileName:
      docNameMap.get(documentId) ??
      docOptions.value.find((doc) => doc.id === documentId)?.fileName ??
      `文档 #${documentId}`
  }))
)

/** 勾选文档时记下文件名，重新加载列表后用于回显已选文档 */
function rememberSelectedDocNames(ids: number[]) {
  ids.forEach((id) => {
    const name = docOptions.value.find((doc) => doc.id === id)?.fileName
    if (name) docNameMap.set(id, name)
  })
}

async function loadChunkDoc(documentId: number) {
  if (chunkCache.has(documentId) || chunkLoadingIds.value.includes(documentId)) return
  chunkLoadingIds.value = [...chunkLoadingIds.value, documentId]
  try {
    const res = await chunkApi.getList(documentId)
    chunkCache.set(documentId, {
      documentId: res.documentId,
      fileName: res.fileName,
      chunks: res.chunks
    })
    pruneInvalidChunkSelections()
  } finally {
    chunkLoadingIds.value = chunkLoadingIds.value.filter((id) => id !== documentId)
  }
}

async function loadAllChunkDocs() {
  await Promise.all(
    caseForm.relevantDocumentIds.filter((documentId) => !chunkCache.has(documentId)).map(loadChunkDoc)
  )
}

/** 全部相关文档的切片都到齐后，才校验证据切片是否仍然有效 */
function pruneInvalidChunkSelections() {
  if (caseForm.relevantDocumentIds.some((documentId) => !chunkCache.has(documentId))) return
  const validIds = new Set(chunkGroups.value.flatMap((group) => group.chunks.map((chunk) => chunk.id)))
  const missingCount = caseForm.relevantChunkIds.filter((id) => !validIds.has(id)).length
  if (missingCount > 0) {
    ElMessage.warning(`${missingCount} 个证据切片已失效，请重新选择`)
    caseForm.relevantChunkIds = caseForm.relevantChunkIds.filter((id) => validIds.has(id))
  }
}

// 文档被移除时释放其切片缓存，并连带取消属于该文档的证据标注
watch(
  () => [...caseForm.relevantDocumentIds],
  (documentIds) => {
    const removedCount = [...chunkCache.keys()].filter((id) => !documentIds.includes(id)).length
    let prunedCount = 0
    ;[...chunkCache.keys()].forEach((documentId) => {
      if (documentIds.includes(documentId)) return
      const group = chunkCache.get(documentId)
      if (group) {
        const removedChunkIds = new Set(group.chunks.map((chunk) => chunk.id))
        const before = caseForm.relevantChunkIds.length
        caseForm.relevantChunkIds = caseForm.relevantChunkIds.filter((id) => !removedChunkIds.has(id))
        prunedCount += before - caseForm.relevantChunkIds.length
      }
      chunkCache.delete(documentId)
    })
    if (prunedCount > 0) {
      ElMessage.warning(`${prunedCount} 个证据切片所属文档已移除，对应标注已取消`)
    }
    if (removedCount > 0 && caseDialogVisible.value) {
      pruneInvalidChunkSelections()
    }
  }
)

/** 去掉 Markdown 标记，用于已选切片的短标签 */
function stripMarkdown(text: string) {
  return (text ?? '')
    .replace(/^\s*(```|~~~).*$/gm, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/[*_~]/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

function chunkPreview(text: string, max = 40) {
  const normalized = stripMarkdown(text)
  return normalized.length > max ? `${normalized.slice(0, max)}…` : normalized
}

const chunkPickerVisible = ref(false)

/** 已选证据切片的完整内容，供保存前核对与摘要展示 */
const selectedChunkItems = computed(() => {
  const lookup = new Map<number, { id: number; index: number; text: string; fileName: string }>()
  chunkGroups.value.forEach((group) => {
    group.chunks.forEach((chunk) => {
      lookup.set(chunk.id, {
        id: chunk.id,
        index: chunk.index,
        text: chunk.text,
        fileName: group.fileName
      })
    })
  })
  return caseForm.relevantChunkIds
    .map((id) => lookup.get(id))
    .filter((item): item is { id: number; index: number; text: string; fileName: string } => Boolean(item))
})

/** 已选切片按文档分组，便于多文档场景下快速核对 */
const selectedChunkGroups = computed(() =>
  chunkGroups.value
    .map((group) => ({
      documentId: group.documentId,
      fileName: group.fileName,
      items: group.chunks
        .filter((chunk) => caseForm.relevantChunkIds.includes(chunk.id))
        .map((chunk) => ({
          id: chunk.id,
          index: chunk.index,
          preview: chunkPreview(chunk.text, 12)
        }))
        .sort((a, b) => a.index - b.index)
    }))
    .filter((group) => group.items.length > 0)
)

function removeSelectedChunk(chunkId: number) {
  caseForm.relevantChunkIds = caseForm.relevantChunkIds.filter((id) => id !== chunkId)
}

function applySelectedChunks(ids: number[]) {
  caseForm.relevantChunkIds = ids
}

/**
 * 加载该评测集所属知识库的文档列表。
 *
 * <p>评测集绑定单一知识库，跨库文档后端校验不通过，因此这里只列本库文档。
 * 原实现为 remote 远程搜索 + 50 条分页：打开下拉框但未输入关键字时不会触发远程查询，
 * 编辑场景下只能看到该 Case 已关联的少数文档，表现为“下拉框只有三条”。</p>
 */
const loadCaseDocuments = async () => {
  if (!detail.value) return
  const kbId = detail.value.kbId
  docKbName.value = kbOptions.value.find((kb) => kb.id === kbId)?.name ?? ''
  docLoading.value = true
  try {
    const res = await knowledgeManagementApi.getList({ kbId, pageNum: 1, pageSize: 500 })
    // 后端分页返回有 .records；全量返回本身就是数组，两种都兼容
    const list = Array.isArray(res) ? res : (res.records ?? [])
    docTotal.value = Array.isArray(res) ? list.length : (res.total ?? list.length)
    const merged = new Map<number, { id: number; fileName: string }>()
    list.forEach((doc) => merged.set(doc.id, { id: doc.id, fileName: doc.fileName }))
    // 保留历史已选文档，避免重新加载后已选项只剩裸 ID
    caseForm.relevantDocumentIds.forEach((id) => {
      if (!merged.has(id)) {
        merged.set(id, { id, fileName: docNameMap.get(id) ?? `文档 #${id}` })
      }
    })
    docOptions.value = Array.from(merged.values())
  } catch {
    ElMessage.error('文档列表加载失败，请检查该知识库的访问权限')
  } finally {
    docLoading.value = false
  }
}

/** AI 生成标准答案草稿：只依赖证据切片，结果需人工校对后再保存 */
const referenceDrafting = ref(false)
const generateReferenceDraft = async () => {
  if (!detail.value) return
  const query = caseForm.query.trim()
  if (!query) {
    ElMessage.warning('请先填写问题，再生成标准答案')
    return
  }
  if (!caseForm.relevantChunkIds.length && !caseForm.relevantDocumentIds.length) {
    ElMessage.warning('请先选择证据切片或相关文档，AI 生成需要依据')
    return
  }
  if (caseForm.tags.includes('no-answer')) {
    ElMessage.warning('负样本（no-answer）不应填写标准答案，已阻止生成')
    return
  }
  referenceDrafting.value = true
  try {
    const res = await evalApi.generateReferenceDraft(detail.value.id, {
      query,
      relevantChunkIds: caseForm.relevantChunkIds,
      relevantDocumentIds: caseForm.relevantDocumentIds
    })
    caseForm.referenceAnswer = res.answer
    ElMessage.success('草稿已填入，请人工校对后保存')
  } catch (e: any) {
    ElMessage.error(e?.message || '标准答案生成失败，请稍后重试')
  } finally {
    referenceDrafting.value = false
  }
}

/** AI 由证据切片反推问题草稿：caseType=fact 表示自动（沿用单点事实规则） */
const queryDrafting = ref(false)
const generateQueryDraft = async (caseType = 'fact') => {
  if (!detail.value) return
  if (!caseForm.relevantChunkIds.length) {
    ElMessage.warning('请先选择证据切片，再让 AI 反推问题')
    return
  }
  if ((caseType === 'comparison' || caseType === 'multi-hop') && caseForm.relevantChunkIds.length < 2) {
    ElMessage.warning('对比型 / 多跳型至少要选 2 条证据切片')
    return
  }
  if (caseForm.query.trim()) {
    try {
      await ElMessageBox.confirm('将用 AI 生成的问题覆盖当前输入，是否继续？', '覆盖确认', {
        type: 'warning'
      })
    } catch {
      return
    }
  }
  queryDrafting.value = true
  try {
    const res = await evalApi.generateQueryDraft(detail.value.id, {
      relevantChunkIds: caseForm.relevantChunkIds,
      caseType: caseType === 'fact' ? undefined : caseType
    })
    caseForm.query = res.query
    if (caseType === 'fact') {
      ElMessage.success('问题草稿已填入，请人工校对后保存')
    } else {
      // 题型与问题一起回填，省去用户再选一次；仍可手动修改
      caseForm.caseType = res.caseType || caseType
      ElMessage.success(
        `${caseTypeLabel(caseForm.caseType)}问题草稿已填入，题型已同步，请人工校对后保存`
      )
    }
  } catch (e: any) {
    ElMessage.error(e?.message || '问题生成失败，请稍后重试')
  } finally {
    queryDrafting.value = false
  }
}

const openCaseDialog = (row?: EvalCaseVO) => {
  editingCaseId.value = row?.id ?? null
  caseForm.query = row?.query ?? ''
  caseForm.relevantDocumentIds = row ? [...row.relevantDocumentIds] : []
  caseForm.relevantChunkIds = row ? [...(row.relevantChunkIds ?? [])] : []
  caseForm.referenceAnswer = row?.referenceAnswer ?? ''
  // 题型与标签互相独立：题型读独立字段，标签原样回显
  caseForm.caseType = row?.caseType ?? ''
  caseForm.tags = row ? [...row.tags] : []
  caseForm.sortOrder = row?.sortOrder ?? 0
  // 预置已有关联文档，保证回显
  docOptions.value = row ? row.relevantDocuments.map((d) => ({ id: d.id, fileName: d.name })) : []
  docNameMap.clear()
  row?.relevantDocuments.forEach((doc) => docNameMap.set(doc.id, doc.name))
  chunkCache.clear()
  chunkLoadingIds.value = []
  caseDialogVisible.value = true
  // 无论新建还是编辑，都重新拉取该知识库完整文档列表，保证可选项齐全
  void loadCaseDocuments()
  if (row && row.relevantDocumentIds.length) {
    // 编辑时需要回显证据切片归属，异步加载其关联文档切片
    void loadAllChunkDocs()
  }
}

const confirmSaveCase = async () => {
  if (!detail.value) return
  if (!caseForm.query.trim()) {
    ElMessage.warning('问题不能为空')
    return
  }
  // 负样本允许不填相关文档，与后端校验口径保持一致
  if (caseForm.relevantDocumentIds.length === 0 && !caseForm.tags.includes('no-answer')) {
    ElMessage.warning('请至少选择一篇相关文档')
    return
  }
  caseSaving.value = true
  try {
    const payload = {
      query: caseForm.query.trim(),
      relevantDocumentIds: caseForm.relevantDocumentIds,
      relevantChunkIds: caseForm.relevantChunkIds,
      referenceAnswer: caseForm.referenceAnswer.trim() || undefined,
      caseType: caseForm.caseType,
      tags: caseForm.tags,
      sortOrder: caseForm.sortOrder
    }
    if (editingCaseId.value) {
      await evalApi.updateCase(detail.value.id, editingCaseId.value, payload)
    } else {
      await evalApi.addCase(detail.value.id, payload)
    }
    ElMessage.success('保存成功')
    caseDialogVisible.value = false
    await reloadDetail()
  } finally {
    caseSaving.value = false
  }
}

const removeCase = async (row: EvalCaseVO) => {
  if (!detail.value) return
  try {
    await ElMessageBox.confirm('确认删除该 Case？', '删除确认', { type: 'warning' })
  } catch {
    return
  }
  await evalApi.deleteCase(detail.value.id, row.id)
  ElMessage.success('已删除')
  await reloadDetail()
}

// ---------- 运行记录 ----------
const runs = ref<EvalRunVO[]>([])
const runLoading = ref(false)
const runKbFilter = ref<number | null>(null)
const runStateFilter = ref('')
const runDateRange = ref<[string, string] | null>(null)
const runPage = ref(1)
const runPageSize = ref(10)
const runTotal = ref(0)
const runTableRef = ref<TableInstance>()
const selectedRunRows = ref<EvalRunVO[]>([])
const ablationDialogVisible = ref(false)
const ablationRunIds = ref<number[]>([])

const isRunSelectable = (row: EvalRunVO) => row.state === 'SUCCESS'
const onRunSelectionChange = (rows: EvalRunVO[]) => {
  selectedRunRows.value = rows
}

const openAblationCompare = () => {
  const selected = selectedRunRows.value
  if (selected.length < 2 || selected.length > 10) {
    ElMessage.warning('消融对比需勾选 2~10 个成功运行')
    return
  }
  if (new Set(selected.map((run) => run.datasetId)).size !== 1) {
    ElMessage.warning('消融对比仅支持同评测集的运行，请重新勾选')
    return
  }
  ablationRunIds.value = selected.map((run) => run.id).sort((a, b) => a - b)
  ablationDialogVisible.value = true
}

const hasActiveRun = computed(() =>
  runs.value.some((r) => r.state === 'PENDING' || r.state === 'RUNNING')
)

const reloadRuns = async () => {
  runLoading.value = true
  try {
    const res = await evalApi.getRuns({
      kbId: runKbFilter.value ?? undefined,
      state: runStateFilter.value || undefined,
      startAt: runDateRange.value?.[0],
      endAt: runDateRange.value?.[1],
      page: runPage.value,
      size: runPageSize.value
    })
    runTableRef.value?.clearSelection()
    selectedRunRows.value = []
    runs.value = res.list
    runTotal.value = res.total
  } finally {
    runLoading.value = false
  }
}

const onTabChange = () => {
  if (activeTab.value === 'runs') reloadRuns()
  else reloadDatasets()
}

const cancelRun = async (row: EvalRunVO) => {
  try {
    await ElMessageBox.confirm(`确认取消运行「${row.name}」？`, '取消运行', { type: 'warning' })
  } catch {
    return
  }
  await evalApi.cancelRun(row.id)
  ElMessage.success('已请求取消')
  await reloadRuns()
}

const removeRun = async (row: EvalRunVO) => {
  try {
    await ElMessageBox.confirm(`确认删除运行「${row.name}」及其全部明细？`, '删除确认', { type: 'warning' })
  } catch {
    return
  }
  await evalApi.deleteRun(row.id)
  ElMessage.success('已删除')
  await reloadRuns()
}

const goRunDetail = (id: number) => {
  router.push({ name: 'EvaluationRunDetail', params: { id: id.toString() } })
}

// ---------- 新建运行 ----------
const showCreateRun = ref(false)
const creatingRun = ref(false)
const runForm = reactive({
  datasetId: 0,
  name: '',
  strategy: 'hybrid' as 'hybrid' | 'vector' | 'bm25',
  topK: 20,
  threshold: 0.3,
  bm25Threshold: 0,
  rrfK: 60,
  enableRerank: false,
  rerankStage: 'fuse_rerank' as 'fuse_rerank' | 'rerank_fuse',
  rerankThreshold: -4.5,
  candidateMultiplier: 3,
  maxCandidates: 100,
  rerankMaxDocs: 15,
  topN: 10,
  rewriteMode: 'off' as 'follow' | 'on' | 'off',
  enableAnswerGeneration: false,
  enableRefusal: false
})

/** 读取参数管理的当前生效值，用于"跟随"语义与默认值 */
const loadEffectiveParams = async () => {
  try {
    const params = await paramApi.getList()
    const map = params.reduce<Record<string, string>>((acc, p) => {
      acc[p.paramKey] = p.effectiveValue
      return acc
    }, {})
    const num = (key: string) => {
      const v = Number(map[key])
      return Number.isFinite(v) ? v : undefined
    }
    runForm.threshold = num('retrieval.minScore') ?? num('retrieval.vectorMinScore') ?? runForm.threshold
    runForm.bm25Threshold = num('retrieval.bm25MinScore') ?? runForm.bm25Threshold
    runForm.rrfK = num('retrieval.rrfK') ?? runForm.rrfK
    runForm.rerankThreshold = num('rerank.minScore') ?? runForm.rerankThreshold
    runForm.rerankMaxDocs = num('rerank.maxDocs') ?? runForm.rerankMaxDocs
    runForm.topK = num('retrieval.topK') ?? runForm.topK
    rewriteEffective.value = map['queryRewrite.enabled'] === 'true'
  } catch {
    // 参数读取失败不阻塞弹窗，使用默认值
  }
}

const openCreateRun = async () => {
  await loadEffectiveParams()
  if (datasets.value.length === 0) await reloadDatasets()
  const defaultDs = datasets.value[0]
  runForm.datasetId = defaultDs?.id ?? 0
  runForm.name = `${defaultDs?.name ?? '评测集'} - ${new Date().toISOString().slice(0, 10)}`
  showCreateRun.value = true
}

/** 新建运行弹窗当前选中的评测集 */
const selectedDataset = computed(() => datasets.value.find((ds) => ds.id === runForm.datasetId))

const confirmCreateRun = async () => {
  if (!runForm.datasetId || !runForm.name.trim()) {
    ElMessage.warning('评测集和运行名称不能为空')
    return
  }
  if (!selectedDataset.value || (selectedDataset.value.reviewedCaseCount ?? 0) === 0) {
    ElMessage.warning('该评测集没有已确认的 Case，请先在用例列表确认后再运行')
    return
  }
  creatingRun.value = true
  try {
    const res = await evalApi.createRun({
      datasetId: runForm.datasetId,
      name: runForm.name.trim(),
      strategy: runForm.strategy,
      topK: runForm.topK,
      threshold: runForm.threshold,
      bm25Threshold: runForm.bm25Threshold,
      rrfK: runForm.rrfK,
      enableRerank: runForm.enableRerank,
      rerankStage: runForm.strategy === 'hybrid' ? runForm.rerankStage : undefined,
      rerankThreshold: runForm.enableRerank ? runForm.rerankThreshold : undefined,
      candidateMultiplier: runForm.enableRerank ? runForm.candidateMultiplier : undefined,
      maxCandidates: runForm.enableRerank ? runForm.maxCandidates : undefined,
      rerankMaxDocs: runForm.enableRerank ? runForm.rerankMaxDocs : undefined,
      topN: runForm.enableRerank ? runForm.topN : undefined,
      enableRewrite: resolveRewrite(),
      enableAnswerGeneration: runForm.enableAnswerGeneration,
      enableRefusal: runForm.enableRefusal
    })
    ElMessage.success('运行已创建')
    showCreateRun.value = false
    await reloadRuns()
    goRunDetail(res.id)
  } finally {
    creatingRun.value = false
  }
}

// enableRewrite 三态在前端展开为布尔值；"跟随"使用参数管理生效值
const rewriteEffective = ref(false)
const resolveRewrite = () => {
  if (runForm.rewriteMode === 'on') return true
  if (runForm.rewriteMode === 'off') return false
  return rewriteEffective.value
}

// ---------- 展示工具 ----------
const stateTagType = (s: EvalRunState | null | undefined) => {
  switch (s) {
    case 'RUNNING': return 'primary'
    case 'SUCCESS': return 'success'
    case 'FAILED': return 'danger'
    case 'CANCELED': return 'warning'
    default: return 'info'
  }
}
const stateLabel = (s: EvalRunState | null | undefined) => {
  const map: Record<EvalRunState, string> = {
    PENDING: '待启动',
    RUNNING: '运行中',
    SUCCESS: '成功',
    FAILED: '失败',
    CANCELED: '已取消'
  }
  return s ? map[s] : '-'
}
const formatPercent = (v: number) => `${(v * 100).toFixed(0)}%`
const formatDelta = (v: number) => `${v > 0 ? '+' : ''}${(v * 100).toFixed(2)} pp`
const deltaClass = (v: number) => (v > 0 ? 'delta-positive' : v < 0 ? 'delta-negative' : '')
const formatTime = (iso: string | null | undefined) => (iso ? iso.replace('T', ' ').slice(0, 16) : '-')

/** 列表 Hit@5 的口径标签：内容级（文本命中）为默认口径，历史运行可能回退到切片级/文档级 */
const caliberLabels: Record<string, string> = {
  CONTENT: '内容级',
  CHUNK: '切片级',
  DOCUMENT: '文档级',
}
const caliberLabel = (level?: string | null) => (level ? caliberLabels[level] ?? level : '')

onMounted(async () => {
  try {
    kbOptions.value = await knowledgeBaseApi.getList()
  } catch {
    kbOptions.value = []
  }
  await reloadDatasets()
  await reloadRuns()
})
</script>

<style scoped lang="scss">
.evaluation-center {
  padding: 20px 24px;
  background: #f8fafc;
  min-height: calc(100vh - 60px);
}

.page-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin-bottom: 20px;

  .page-title {
    font-size: 22px;
    font-weight: 600;
    color: #1e293b;
    margin: 0 0 4px;
  }
  .page-subtitle {
    color: #64748b;
    font-size: 13px;
    margin: 0;
  }
}

.main-tabs {
  background: #fff;
  border-radius: 8px;
  padding: 8px 20px 20px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}

.tab-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 16px 0 12px;
  flex-wrap: wrap;

  .toolbar-search { width: 240px; }
  .toolbar-filter { width: 170px; }
  .toolbar-date { width: 380px; }

  .toolbar-right {
    margin-left: auto;
    display: flex;
    gap: 8px;
  }
}

.dataset-name-cell {
  cursor: pointer;

  .dataset-name {
    display: block;
    color: #2563eb;
    font-weight: 500;
  }
  .dataset-desc {
    display: block;
    color: #64748b;
    font-size: 12px;
    margin-top: 2px;
  }
}

.pagination-row {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.muted-text { color: #94a3b8; font-size: 13px; }
.small { font-size: 12px; }
.dot { color: #cbd5e1; margin: 0 6px; }

.metric-value {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
}

.caliber-header {
  border-bottom: 1px dashed #94a3b8;
  cursor: help;
}

.caliber-tag {
  display: inline-block;
  margin-left: 4px;
  padding: 0 4px;
  border: 1px solid #cbd5e1;
  border-radius: 3px;
  color: #64748b;
  font-size: 11px;
  line-height: 16px;
}

.progress-text { color: #475569; font-size: 13px; }

.version-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.chunk-select {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.chunk-select-bar {
  display: flex;
  align-items: center;
  gap: 10px;
}

.chunk-select-count {
  font-size: 12px;
  color: #64748b;
}

.chunk-chip-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 132px;
  overflow-y: auto;
  padding: 8px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: #f8fafc;
}

.chunk-chip-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.chunk-chip-file {
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: #64748b;
}

.chunk-hint {
  color: #94a3b8;
  font-size: 12px;
  line-height: 1.4;
}

.tag-hint {
  margin-top: 4px;
}

.version-text {
  font-size: 12px;
  color: #475569;
}

.delta-positive { color: #16a34a; }
.delta-negative { color: #dc2626; }

.last-run-at {
  font-size: 12px;
  color: #64748b;
  line-height: 18px;
}

.dataset-detail {
  .detail-meta {
    color: #64748b;
    font-size: 13px;
    margin-bottom: 12px;
  }
  .detail-toolbar {
    display: flex;
    gap: 8px;
    margin-bottom: 12px;
    .import-upload { display: inline-block; }
  }
  .doc-tags { display: flex; flex-wrap: wrap; gap: 4px; }
  .tag-gap { margin-right: 4px; }
}

.run-alert { margin-bottom: 16px; }

.run-dialog-body {
  display: flex;
  flex-direction: column;
  gap: 20px;
  max-height: 60vh;
  overflow-y: auto;
  padding-right: 4px;
}

.run-section {
  padding: 12px 16px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 6px;

  .run-section-title {
    margin: 0 0 12px;
    font-size: 14px;
    font-weight: 600;
    color: #334155;
  }
}

.field-hint {
  margin-left: 8px;
  color: #94a3b8;
  font-size: 12px;
}

.generate-progress {
  margin-top: 12px;

  .generate-progress-text {
    margin-top: 8px;
    color: #64748b;
    font-size: 12px;
  }

  .generate-skipped-link {
    margin-top: 2px;
    padding: 0;
    font-size: 12px;
  }

  .generate-progress-error {
    margin-top: 4px;
    color: #ef4444;
    font-size: 12px;
  }
}

.skipped-detail-hint {
  margin-bottom: 10px;
  color: #64748b;
  font-size: 12px;
}

.skipped-preview {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  color: #475569;
  font-size: 12px;
  line-height: 1.5;
}

.full-width { width: 100%; }
</style>

<style scoped>
.ai-draft-field { width: 100%; }
.ai-draft-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 6px; }
.ai-draft-hint { font-size: 12px; color: #64748b; }
</style>
