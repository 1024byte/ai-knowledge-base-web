<template>
  <div class="recall-test">
    <aside class="control-panel">
      <div class="panel-header">
        <h2 class="panel-title">召回测试</h2>
        <p class="panel-subtitle">配置检索范围与策略，验证知识片段召回命中效果</p>
      </div>

      <div class="panel-body">
        <div class="form-section">
          <div class="form-section-label">测试范围</div>
          <el-select
            v-model="selectedKbs"
            class="full-width"
            multiple
            collapse-tags
            collapse-tags-tooltip
            filterable
            :loading="kbLoading"
            placeholder="选择知识库"
          >
            <el-option
              v-for="kb in knowledgeBases"
              :key="kb.id"
              :label="kb.name"
              :value="kb.id"
            />
          </el-select>

          <el-select
            v-if="selectedKbs.length"
            v-model="selectedDocs"
            class="full-width"
            multiple
            collapse-tags
            collapse-tags-tooltip
            filterable
            :loading="docLoading"
            placeholder="选择文档（可选，默认全部）"
          >
            <el-option
              v-for="doc in documents"
              :key="doc.id"
              :label="doc.fileName"
              :value="doc.id"
            />
          </el-select>
        </div>

        <div class="form-section">
          <div class="form-section-label">
            <span>检索模式</span>
            <el-tooltip content="选择检索策略与是否精排；下方参数会随模式自动显隐，仅影响本次测试" placement="top">
              <el-icon class="param-tip"><QuestionFilled /></el-icon>
            </el-tooltip>
          </div>
          <el-radio-group v-model="strategy" class="strategy-group">
            <el-radio-button
              v-for="opt in strategyOptions"
              :key="opt.value"
              :label="opt.value"
            >
              {{ opt.label }}
            </el-radio-button>
          </el-radio-group>
          <div class="param-row">
            <span class="param-name">
              启用精排 (Rerank)
              <el-tooltip content="对召回结果调用重排序模型精排，hybrid / vector / bm25 三种策略均生效" placement="top">
                <el-icon class="param-tip"><QuestionFilled /></el-icon>
              </el-tooltip>
            </span>
            <el-switch v-model="enableRerank" size="small" />
          </div>
        </div>

        <div class="form-section">
          <div class="form-section-label">
            <span>查询改写</span>
            <el-tooltip content="跟随参数管理：读取 queryRewrite.enabled 的生效值；强制开启/关闭仅影响本次测试" placement="top">
              <el-icon class="param-tip"><QuestionFilled /></el-icon>
            </el-tooltip>
          </div>
          <el-radio-group v-model="rewriteMode" class="rewrite-mode-group">
            <el-radio label="follow">跟随参数管理</el-radio>
            <el-radio label="force-on">强制开启</el-radio>
            <el-radio label="force-off">强制关闭</el-radio>
          </el-radio-group>
          <div class="rewrite-hint">召回测试为单轮查询，指代消解不生效</div>
        </div>

        <div class="form-section">
          <div class="form-section-label">
            <span>高级参数</span>
            <span class="label-actions">
              <el-button class="reset-btn" text size="small" type="primary" @click="loadEffectiveParams">读取生效参数</el-button>
              <el-button class="reset-btn" text size="small" type="primary" @click="resetParams">恢复默认</el-button>
            </span>
          </div>
          <div class="param-row">
            <span class="param-name">
              Top-K
              <el-tooltip content="每路召回的原始候选数。调大：召回覆盖更广，精排与耗时上升；调小：更快但可能漏掉正确答案" placement="top">
                <el-icon class="param-tip"><QuestionFilled /></el-icon>
              </el-tooltip>
            </span>
            <el-input-number
              v-model="topK"
              :min="1"
              :max="50"
              :step="1"
              size="small"
              controls-position="right"
              class="param-number"
            />
          </div>
          <template v-if="strategy !== 'bm25'">
            <div class="param-row">
              <span class="param-name">
                向量相似度阈值
                <el-tooltip content="仅过滤向量路的余弦相似度，不影响 BM25。调大：结果更准但可能漏召回；调小：召回更多但噪声增加" placement="top">
                  <el-icon class="param-tip"><QuestionFilled /></el-icon>
                </el-tooltip>
              </span>
              <span class="param-value">{{ threshold.toFixed(2) }}</span>
            </div>
            <el-slider
              v-model="threshold"
              :min="0"
              :max="1"
              :step="0.01"
              :format-tooltip="(val: number) => val.toFixed(2)"
              class="threshold-slider"
            />
          </template>
          <template v-if="strategy !== 'vector'">
            <div class="param-row">
              <span class="param-name">
                BM25 相对分数阈值
                <el-tooltip content="按本次最高 BM25 原始分归一化后过滤，0=不过滤（与生产默认一致）。调大：过滤更多低相关片段；调小：保留更多长尾命中" placement="top">
                  <el-icon class="param-tip"><QuestionFilled /></el-icon>
                </el-tooltip>
              </span>
              <span class="param-value">{{ bm25Threshold.toFixed(2) }}</span>
            </div>
            <el-slider
              v-model="bm25Threshold"
              :min="0"
              :max="1"
              :step="0.01"
              :format-tooltip="(val: number) => val.toFixed(2)"
              class="threshold-slider"
            />
          </template>

          <div v-if="strategy === 'hybrid'" class="fusion-settings">
            <div class="fusion-settings-title">融合算法设置</div>
            <div class="param-row">
              <span class="param-name">
                RRF 平滑系数 K
                <el-tooltip content="RRF 融合排序平滑系数。调大：各路结果更平滑均衡；调小：更强调各路头部排名" placement="top">
                  <el-icon class="param-tip"><QuestionFilled /></el-icon>
                </el-tooltip>
              </span>
              <el-select v-model="rrfKMode" size="small" class="rrf-select">
                <el-option
                  v-for="opt in rrfKOptions"
                  :key="opt.value"
                  :label="opt.label"
                  :value="opt.value"
                />
              </el-select>
            </div>
            <div v-if="rrfKMode === 'custom'" class="rrf-custom">
              <el-input-number
                v-model="rrfKCustom"
                :min="1"
                :max="1000"
                :step="1"
                size="small"
                controls-position="right"
                class="param-number"
              />
            </div>
          </div>

          <div v-if="enableRerank" class="rerank-settings">
            <div class="rerank-settings-title">重排序设置</div>
            <div class="param-row">
              <span class="param-name">
                Rerank 阈值 (logits)
                <el-tooltip content="精排 logits 分数阈值，建议 -20~20。调大：更严格、保留更少但更精准；调小：更宽松、保留更多但噪声增加" placement="top">
                  <el-icon class="param-tip"><QuestionFilled /></el-icon>
                </el-tooltip>
              </span>
              <el-input-number
                v-model="rerankThreshold"
                :min="-100"
                :max="100"
                :step="0.1"
                :precision="2"
                size="small"
                controls-position="right"
                class="param-number"
              />
            </div>

            <!-- 漏斗可视化：实时展示 召回 → 精排 → 返回 各阶段条数，解释结果为何与 Top-K 不一致 -->
              <div class="funnel-bar">
                <div class="funnel-cell">
                  <span class="funnel-cell-label">召回</span>
                  <span class="funnel-cell-num">{{ funnel.retrieveTopK }}</span>
                </div>
                <span class="funnel-arrow">→</span>
                <div class="funnel-cell">
                  <span class="funnel-cell-label">候选池</span>
                  <span class="funnel-cell-num" :class="{ 'is-clamp': funnel.clamped }">{{ funnel.sentToRerank }}</span>
                </div>
                <span class="funnel-arrow">→</span>
                <div class="funnel-cell">
                  <span class="funnel-cell-label">返回</span>
                  <span class="funnel-cell-num">
                    {{ funnel.topN }}<span v-if="hasSearched" class="funnel-cell-sub"> / {{ funnel.actualFinal }}</span>
                  </span>
                </div>
              </div>
              <div v-if="funnel.clamped" class="funnel-warn">
                结果条数被「{{ gateLabel }} = {{ funnel.limitValue }}」限制：目标 {{ funnel.topN }} 条，实际 {{ funnel.actualFinal }} 条{{
                  funnel.echo ? '（后端实际值）' : '（按当前输入估算）'
                }}
              </div>
              <div v-else class="funnel-hint">
                结果条数 = 精排候选按阈值过滤后取最终返回数{{ funnel.echo ? '（后端实际值）' : '（按当前输入估算）' }}
              </div>

              <div class="funnel-group">
                <div class="funnel-group-title">① 召回</div>
                <div class="param-row">
                  <span class="param-name">
                    候选池倍数
                    <el-tooltip content="召回候选数 = Top-K × 倍数，再受候选池上限约束。调大：扩大粗排来源、提升覆盖；调小：降低召回与精排开销" placement="top">
                      <el-icon class="param-tip"><QuestionFilled /></el-icon>
                    </el-tooltip>
                  </span>
                  <el-input-number
                    v-model="candidateMultiplier"
                    :min="1"
                    :max="10"
                    :step="1"
                    size="small"
                    controls-position="right"
                    class="param-number"
                  />
                </div>
                <div class="param-row">
                  <span class="param-name">
                    候选池上限
                    <el-tooltip content="候选池最多保留的片段数，作为精排来源池。调大：允许更多粗排候选；调小：候选池更容易触顶、覆盖变窄" placement="top">
                      <el-icon class="param-tip"><QuestionFilled /></el-icon>
                    </el-tooltip>
                  </span>
                  <el-input-number
                    v-model="maxCandidates"
                    :min="1"
                    :max="500"
                    :step="1"
                    size="small"
                    controls-position="right"
                    class="param-number"
                  />
                </div>
                <div class="param-hint">召回候选 = min(Top-K × 倍数, 上限) = {{ funnel.retrieveTopK }}</div>
              </div>

              <div class="funnel-group">
                <div class="funnel-group-title">② 精排</div>
                <div class="param-row">
                  <span class="param-name">
                    Rerank 候选池 (candidateCount)
                    <el-tooltip content="实际送入 Rerank 模型的候选条数，按粗排顺序取前 N 条。须 ≥ 最终返回数，若小于最终返回数，结果会被截断。上限 25：与安全上限 maxDocs 同口径，本地精排调大易 OOM，云端魔力方舟 ≤25 免费、百炼按量计费。本次测试仅覆盖、不写库、不影响生产；留空使用参数管理默认 10" placement="top">
                      <el-icon class="param-tip"><QuestionFilled /></el-icon>
                    </el-tooltip>
                  </span>
                  <el-input-number
                    v-model="candidateCount"
                    :min="0"
                    :max="25"
                    :step="1"
                    :precision="0"
                    size="small"
                    controls-position="right"
                    placeholder="留空=默认 10"
                    :value-on-clear="null"
                    class="param-number"
                  />
                </div>
                <div class="rerank-max-docs">
                  <div class="param-row">
                    <span class="param-name">
                      安全上限 (maxDocs)
                      <el-tooltip content="运维级参数：单次精排最多处理条数，控制 token 成本与内存，通常不用改；与 Rerank 候选池取较小值。上限 25：本地精排调大易 OOM 且变慢，魔力方舟 ≤25 免费，百炼按量计费。调大：精排覆盖更多但成本上升；调小：成本更低。本次仅覆盖、不写库、不影响生产；留空用参数管理值（默认 15）" placement="top">
                        <el-icon class="param-tip"><QuestionFilled /></el-icon>
                      </el-tooltip>
                    </span>
                    <el-input-number
                      v-model="rerankMaxDocs"
                      :min="1"
                      :max="25"
                      :step="1"
                      :precision="0"
                      size="small"
                      controls-position="right"
                      placeholder="默认 15"
                      :value-on-clear="null"
                      class="param-number"
                    />
                  </div>
                </div>
                <div v-if="strategy === 'hybrid'" class="param-row">
                  <span class="param-name">
                    Rerank 阶段
                    <el-tooltip content="融合后精排：先 RRF 融合再精排（默认）；精排后融合：两路各自精排后再 RRF（实验）" placement="top">
                      <el-icon class="param-tip"><QuestionFilled /></el-icon>
                    </el-tooltip>
                  </span>
                  <el-select v-model="rerankStage" size="small" class="rrf-select">
                    <el-option label="融合后精排" value="fuse_rerank" />
                    <el-option label="精排后融合" value="rerank_fuse" />
                  </el-select>
                </div>
                <div class="param-hint">送入精排 = min(召回候选 {{ funnel.retrieveTopK }}, 候选池, 安全上限) = {{ funnel.sentToRerank }}</div>
              </div>

              <div class="funnel-group">
                <div class="funnel-group-title">③ 返回</div>
                <div class="param-row">
                  <span class="param-name">
                    最终返回数 (topN)
                    <el-tooltip content="精排阈值过滤后最终返回条数，留空=Top-K。调大：展示更多结果；调小：只看最相关的几条" placement="top">
                      <el-icon class="param-tip"><QuestionFilled /></el-icon>
                    </el-tooltip>
                  </span>
                  <el-input-number
                    v-model="topN"
                    :min="1"
                    :max="50"
                    :step="1"
                    size="small"
                    controls-position="right"
                    placeholder="同 Top-K"
                    :value-on-clear="null"
                    class="param-number"
                  />
                </div>
                <div class="param-hint">最终结果 = 精排结果阈值过滤后取 topN（{{ funnel.topN }}）</div>
              </div>
          </div>
        </div>
      </div>

      <div class="panel-footer">
        <el-button class="start-btn" @click="handleStart">
          <el-icon :size="16"><Search /></el-icon>
          <span>开始测试</span>
        </el-button>
      </div>
    </aside>

    <section class="result-panel">
      <div class="result-header">
        <div class="query-input">
          <div class="form-section-label">测试问题</div>
          <el-input
            v-model="query"
            type="textarea"
            :rows="2"
            maxlength="200"
            show-word-limit
            resize="none"
            placeholder="输入测试问题，例如：什么是向量检索？"
          />
        </div>
        <div class="time-stat">
          <span class="time-value">{{ elapsed }}</span>
          <span class="time-label">总耗时（含改写）</span>
          <span v-if="timingText" class="time-breakdown">{{ timingText }}</span>
        </div>
      </div>

      <div v-if="hasSearched" class="result-summary">
        <el-tag size="small" type="primary" effect="plain">分数口径：{{ activeScoreMeta.label }}</el-tag>
        <el-tag
          v-if="enableRerank"
          size="small"
          :type="rerankApplied ? 'success' : 'warning'"
          effect="plain"
        >
          {{ rerankApplied ? '已执行精排' : '候选为空，未执行精排' }}
        </el-tag>
        <el-tag
          size="small"
          :type="rewriteActive ? 'success' : 'info'"
          effect="plain"
        >
          {{ rewriteActive ? `已改写 · ${rewritePathLabel}` : '未改写' }}
        </el-tag>
        <el-tag
          v-if="strategy !== 'vector' && rawBm25Count != null && bm25FilteredCount != null"
          size="small"
          type="info"
          effect="plain"
        >
          BM25 原始候选 {{ rawBm25Count }} / 阈值后 {{ bm25FilteredCount }}
        </el-tag>
        <span class="result-count">{{ resultCountText }}</span>
      </div>

      <div v-if="hasSearched && rewriteActive" class="rewrite-bar">
        <div class="rewrite-line">
          <span class="rewrite-label">原始 query</span>
          <span class="rewrite-text">{{ originalQuery }}</span>
        </div>
        <div class="rewrite-line">
          <span class="rewrite-label">实际检索 query</span>
          <span class="rewrite-text rewrite-text-active">{{ rewrittenQuery }}</span>
        </div>
        <div class="rewrite-meta">
          <span>保真度 {{ rewriteConfidenceText }}</span>
          <span v-if="rewriteMs != null">耗时 {{ rewriteMs }}ms</span>
          <span>{{ rewritePathLabel }}</span>
        </div>
        <div v-if="rewriteExcludeKeywords.length" class="rewrite-meta">
          <span>改写排除词</span>
          <el-tag
            v-for="kw in rewriteExcludeKeywords"
            :key="kw"
            size="small"
            type="warning"
            effect="plain"
          >
            {{ kw }}
          </el-tag>
        </div>
        <div v-if="rewriteSubQueries.length" class="rewrite-meta">
          <span>子查询</span>
          <el-tag
            v-for="sq in rewriteSubQueries"
            :key="sq"
            size="small"
            type="info"
            effect="plain"
          >
            {{ sq }}
          </el-tag>
        </div>
      </div>

      <el-tabs v-model="activeTab" class="result-tabs">
        <el-tab-pane
          v-for="tab in visibleTabs"
          :key="tab.name"
          :label="tab.label"
          :name="tab.name"
        >
          <div v-loading="searching" class="result-body">
            <div v-if="activeTab === 'bm25' && hasResult" class="tokenization-bar">
              <span class="tokenization-label">当前分词</span>
              <span v-for="(token, i) in bm25Tokens" :key="i" class="token-chip">[{{ token }}]</span>
            </div>

            <div v-if="!hasResult" class="result-empty">
              <el-empty
                :description="hasSearched ? '本次未召回任何结果' : '配置参数后点击「开始测试」查看召回结果'"
                :image-size="120"
              />
            </div>

            <div v-else-if="activeTab === 'parent'" class="parent-view">
              <div class="parent-view-hint">
                按父块分组展示：上方为已召回片段，下方为同父块内未被召回的兄弟片段，可据此判断答案是否被切散。
                <span v-if="parentViewUngrouped">另有 {{ parentViewUngrouped }} 条命中未归属父块。</span>
              </div>

              <div
                v-for="group in currentParentGroups"
                :key="group.parentChunkId"
                class="parent-group result-item"
              >
                <div class="parent-group-header">
                  <div class="parent-group-title">
                    <span class="parent-group-index">
                      {{ group.parentIndex != null ? `父块 #${group.parentIndex + 1}` : '父块' }}
                    </span>
                    <span class="parent-group-path">{{ group.contextPrefix || '（无标题）' }}</span>
                  </div>
                  <div class="parent-group-meta">
                    <el-tag size="small" type="success" effect="plain">
                      命中 {{ group.hitCount }}
                    </el-tag>
                    <el-tag v-if="group.siblingCount" size="small" type="warning" effect="plain">
                      漏召回 {{ group.siblingCount }}
                    </el-tag>
                    <span v-if="group.tokenCount != null" class="parent-group-token">
                      {{ group.tokenCount }} tokens
                    </span>
                  </div>
                </div>
                <div v-if="group.source" class="parent-group-source">{{ group.source }}</div>

                <div class="parent-chunk-list">
                  <div
                    v-for="hit in group.hits"
                    :key="hit.chunkId"
                    class="parent-chunk is-hit"
                  >
                    <div class="parent-chunk-head">
                      <el-tag size="small" type="success" effect="plain">
                        命中 · 第 {{ hit.finalRank }} 名
                      </el-tag>
                      <span class="parent-chunk-score">{{ formatScore(hit) }}</span>
                      <a
                        class="parent-chunk-link"
                        @click.prevent="goEdit({ documentId: group.documentId, chunkId: hit.chunkId })"
                      >
                        前往编辑 &gt;
                      </a>
                    </div>
                    <div class="parent-chunk-body result-item-content" v-html="renderContent(hit.content)"></div>
                  </div>

                  <div
                    v-for="sib in group.siblings"
                    :key="sib.chunkId"
                    class="parent-chunk is-miss"
                  >
                    <div class="parent-chunk-head">
                      <el-tag size="small" type="info" effect="plain">
                        未召回 · 第 {{ sib.chunkIndex + 1 }} 段
                      </el-tag>
                      <el-tag v-if="!sib.enabled" size="small" type="danger" effect="plain">
                        已停用
                      </el-tag>
                      <span class="parent-chunk-score">{{ sib.tokenCount }} tokens</span>
                      <a
                        class="parent-chunk-link"
                        @click.prevent="goEdit({ documentId: group.documentId, chunkId: sib.chunkId })"
                      >
                        前往编辑 &gt;
                      </a>
                    </div>
                    <div class="parent-chunk-body result-item-content" v-html="renderContent(sib.content)"></div>
                  </div>
                </div>
              </div>
            </div>

            <div v-else class="result-list">
              <div v-for="(item, index) in currentResults" :key="item.chunkId" class="result-item">
                <div class="result-item-header">
                  <div class="result-item-meta">
                    <span class="result-item-rank">#{{ index + 1 }}</span>
                    <template v-if="activeTab === 'fusion'">
                      <el-tag v-if="item.vectorRank != null" size="small" type="primary" class="source-tag">
                        向量排第{{ item.vectorRank }}
                      </el-tag>
                      <el-tag v-if="item.bm25Rank != null" size="small" type="warning" class="source-tag">
                        BM25排第{{ item.bm25Rank }}
                      </el-tag>
                    </template>
                    <template v-else-if="activeTab === 'rerank'">
                      <el-tag size="small" type="info" class="source-tag">
                        粗排第{{ item.coarseRank }}
                      </el-tag>
                      <el-tag size="small" :type="rankMovement(item).type" class="source-tag">
                        {{ rankMovement(item).icon }} {{ rankMovement(item).text }}
                      </el-tag>
                    </template>
                    <template v-else-if="activeTab === 'final' && rerankApplied">
                      <template v-if="rankShiftOf(item)">
                        <span class="rank-shift">
                          召回#{{ rankShiftOf(item)?.coarse }} → 精排#{{ rankShiftOf(item)?.rerank }}
                        </span>
                        <el-tag size="small" :type="rankShiftTag(item)?.type" class="source-tag">
                          {{ rankShiftTag(item)?.text }}
                        </el-tag>
                      </template>
                    </template>
                  </div>
                  <span class="result-item-score">{{ activeScoreMeta.label }} {{ formatScore(item) }}</span>
                </div>
                <div
                  class="result-item-content"
                  :class="{
                    'can-expand': shouldShowExpand(item),
                    'is-expanded': expandedChunkIds.has(item.chunkId)
                  }"
                  v-html="renderContent(item.content)"
                ></div>
                <div class="result-item-source">
                  <el-icon :size="14"><Document /></el-icon>
                  <span class="source-label">来源</span>
                  <span class="source-value" :title="`${item.kbName} / ${item.source}`">
                    {{ item.kbName }} / {{ item.source }}
                  </span>
                  <div class="source-actions">
                    <el-button
                      v-if="shouldShowExpand(item)"
                      text
                      size="small"
                      type="primary"
                      class="expand-btn"
                      @click="toggleExpand(item.chunkId)"
                    >
                      {{ expandedChunkIds.has(item.chunkId) ? '收起' : '展开全文' }}
                    </el-button>
                    <a class="edit-link" @click.prevent="goEdit(item)">前往编辑 &gt;</a>
                  </div>
                </div>
                <div v-if="showScoreBar" class="result-item-bar-wrap">
                  <div class="result-item-bar">
                    <div class="result-item-bar-fill" :style="{ width: Math.min(Math.max(item.score, 0), 1) * 100 + '%' }" />
                  </div>
                  <span class="result-item-bar-score">{{ item.score.toFixed(2) }} / 1.00</span>
                </div>
              </div>
            </div>
          </div>
        </el-tab-pane>
      </el-tabs>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Document, QuestionFilled, Search } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { recallTestApi } from '@/api/recall-test'
import { paramApi } from '@/api/param'
import { knowledgeBaseApi } from '@/api/knowledgeBase'
import { knowledgeManagementApi } from '@/api/knowledge-management'
import type {
  ParentChunkGroup,
  RecallResultItem,
  RecallScoreType,
  RecallTestRequest,
  RerankStage,
  RetrievalLimits,
  RetrievalStrategy,
  RewritePath
} from '@/types/recall-test'
import type { KnowledgeBaseItem } from '@/types/knowledge-base'
import type { KnowledgeDocument } from '@/types/knowledge-management'
import { renderMarkdown } from '@/utils/markdown'

const query = ref('')
const searchedQuery = ref('')
const selectedKbs = ref<number[]>([])
const selectedDocs = ref<number[]>([])
const strategy = ref<RetrievalStrategy>('hybrid')
const topK = ref(5)
const threshold = ref(0.3)
const bm25Threshold = ref(0)
const rrfKMode = ref('60')
const rrfKCustom = ref(60)
const enableRerank = ref(false)
const rerankThreshold = ref(-4.5)
const candidateMultiplier = ref(3)
const maxCandidates = ref(100)
const rerankMaxDocs = ref<number | null>(null)
const candidateCount = ref<number | null>(null)
const topN = ref<number | null>(null)
const rerankStage = ref<RerankStage>('fuse_rerank')
const rewriteMode = ref<'follow' | 'force-on' | 'force-off'>('follow')
const originalQuery = ref('')
const rewrittenQuery = ref('')
const rewriteApplied = ref(false)
const rewriteMs = ref<number | null>(null)
const rewritePath = ref<RewritePath>('NONE')
const rewriteConfidence = ref(0)
const rewriteSubQueries = ref<string[]>([])
const rewriteExcludeKeywords = ref<string[]>([])
const activeTab = ref('final')
const elapsed = ref('--')
const vectorMs = ref<number | null>(null)
const bm25Ms = ref<number | null>(null)
const rawBm25Count = ref<number | null>(null)
const bm25FilteredCount = ref<number | null>(null)
const rerankMs = ref<number | null>(null)
const scoreType = ref<RecallScoreType>('rrf')
const rerankApplied = ref(false)
// 后端回显的漏斗生效值（召回/候选池/安全上限/送入精排/精排输出/最终条数/被哪道闸门限制）
const limits = ref<RetrievalLimits | null>(null)
// 参数被改动后，后端回显值不再对应当前输入，漏斗需回到本地估算
const funnelDirty = ref(false)
// 参数管理 rerank.maxDocs 的默认值（后端已统一为 15，不再存在 yml/代码 30 的第二默认值）
const DEFAULT_RERANK_MAX_DOCS = 15
const hasSearched = ref(false)
const bm25Tokens = ref<string[]>([])
const searching = ref(false)
const knowledgeBases = ref<KnowledgeBaseItem[]>([])
const documents = ref<KnowledgeDocument[]>([])
const kbLoading = ref(false)
const docLoading = ref(false)

const router = useRouter()

const strategyOptions = [
  { label: '混合检索', value: 'hybrid' },
  { label: '仅向量', value: 'vector' },
  { label: '仅 BM25', value: 'bm25' }
]

const rrfKOptions = [
  { label: '默认 (60)', value: '60' },
  { label: '偏向向量 (10)', value: '10' },
  { label: '偏向关键词 (100)', value: '100' },
  { label: '自定义', value: 'custom' }
]

const visibleTabs = computed(() => {
  const tabs = [{ name: 'final', label: '最终结果' }]
  if (parentGroups.value.length) tabs.push({ name: 'parent', label: '父块视图' })
  if (strategy.value === 'hybrid') tabs.push({ name: 'fusion', label: '融合结果' })
  if (enableRerank.value) tabs.push({ name: 'rerank', label: '重排结果' })
  if (strategy.value !== 'bm25') tabs.push({ name: 'vector', label: '向量召回' })
  if (strategy.value !== 'vector') tabs.push({ name: 'bm25', label: 'BM25 召回' })
  return tabs
})

watch([strategy, enableRerank], () => {
  const names = visibleTabs.value.map((tab) => tab.name)
  if (!names.includes(activeTab.value)) {
    activeTab.value = 'final'
  }
})

const rrfK = computed(() =>
  rrfKMode.value === 'custom' ? rrfKCustom.value : Number(rrfKMode.value)
)

const loadKnowledgeBases = async () => {
  kbLoading.value = true
  try {
    knowledgeBases.value = await knowledgeBaseApi.getList()
  } catch {
    knowledgeBases.value = []
  } finally {
    kbLoading.value = false
  }
}

const loadDocuments = async () => {
  if (!selectedKbs.value.length) {
    documents.value = []
    selectedDocs.value = []
    return
  }
  docLoading.value = true
  try {
    const pages = await Promise.all(
      selectedKbs.value.map((kbId) =>
        knowledgeManagementApi.getList({ kbId, pageNum: 1, pageSize: 100 })
      )
    )
    documents.value = pages.flatMap((page) => page.records)
  } catch {
    documents.value = []
  } finally {
    docLoading.value = false
    const ids = documents.value.map((doc) => doc.id)
    selectedDocs.value = selectedDocs.value.filter((id) => ids.includes(id))
  }
}

watch(selectedKbs, () => {
  loadDocuments()
})

onMounted(() => {
  loadKnowledgeBases()
})

const results = ref<Record<string, RecallResultItem[]>>({
  final: [],
  fusion: [],
  vector: [],
  bm25: [],
  rerank: []
})
const parentGroups = ref<ParentChunkGroup[]>([])
const parentViewUngrouped = ref(0)

const currentResults = computed(() => results.value[activeTab.value] || [])
const currentParentGroups = computed(() =>
  activeTab.value === 'parent' ? parentGroups.value : []
)
const hasResult = computed(() =>
  activeTab.value === 'parent'
    ? parentGroups.value.length > 0
    : currentResults.value.length > 0
)
const resultCountText = computed(() => {
  if (activeTab.value === 'parent') {
    const hits = parentGroups.value.reduce((sum, group) => sum + group.hitCount, 0)
    return `${parentGroups.value.length} 个父块 / ${hits} 条命中`
  }
  return `共 ${currentResults.value.length} 条`
})

// 召回 → 精排 → 返回 漏斗：实时展示各阶段条数，解释结果条数为何与 Top-K 不一致
const funnel = computed(() => {
  if (!enableRerank.value) {
    return {
      retrieveTopK: topK.value, sentToRerank: 0, topN: topK.value, actualFinal: 0,
      clamped: false, echo: false, truncatedBy: 'NONE', limitValue: 0
    }
  }
  // 已运行且参数未改动：优先使用后端回显的漏斗生效值（不再估算）
  const l = limits.value
  if (hasSearched.value && !funnelDirty.value && l) {
    const clamped = l.truncatedBy !== 'NONE'
    return {
      retrieveTopK: l.retrieveTopK,
      sentToRerank: l.rerankInput,
      topN: l.topN,
      actualFinal: l.finalCount,
      clamped,
      echo: true,
      truncatedBy: l.truncatedBy,
      limitValue: l.truncatedBy === 'CANDIDATE_COUNT' ? l.candidateCount
        : l.truncatedBy === 'MAX_DOCS' ? l.maxDocs
          : l.truncatedBy === 'RECALL' ? l.retrieveTopK
            : l.rerankOutput
    }
  }
  const tk = topK.value || 0
  const mult = candidateMultiplier.value || 1
  const cap = maxCandidates.value || 1
  const retrieveTopK = Math.max(tk, Math.min(cap, tk * mult))
  const cc = candidateCount.value ?? 10
  const md = rerankMaxDocs.value ?? DEFAULT_RERANK_MAX_DOCS
  const sentToRerank = Math.min(retrieveTopK, cc, md)
  const tn = topN.value ?? tk
  return {
    retrieveTopK,
    sentToRerank,
    topN: tn,
    actualFinal: results.value.final?.length ?? 0,
    clamped: sentToRerank < tn,
    echo: false,
    truncatedBy: sentToRerank < tn ? 'CANDIDATE_COUNT' : 'NONE',
    limitValue: sentToRerank
  }
})

// 被限制的闸门名称，用于结果解释文案
const gateLabel = computed(() => {
  switch (funnel.value.truncatedBy) {
    case 'CANDIDATE_COUNT': return 'Rerank 候选池'
    case 'MAX_DOCS': return '安全上限 maxDocs'
    case 'RECALL': return '召回条数'
    case 'THRESHOLD': return '精排阈值过滤'
    default: return ''
  }
})

// 任一漏斗相关参数变化后，标记回显失效
watch(
  [topK, candidateMultiplier, maxCandidates, candidateCount, rerankMaxDocs, topN, enableRerank],
  () => {
    funnelDirty.value = true
  }
)

const timingText = computed(() => {
  if (elapsed.value === '--') return ''
  const parts: string[] = []
  if (rewriteApplied.value && rewriteMs.value != null) {
    parts.push(`改写: ${rewriteMs.value}ms`)
  }
  if (strategy.value !== 'bm25' && vectorMs.value != null) {
    parts.push(`向量: ${vectorMs.value}ms`)
  }
  if (strategy.value !== 'vector' && bm25Ms.value != null) {
    parts.push(`BM25: ${bm25Ms.value}ms`)
  }
  if (rerankApplied.value && rerankMs.value != null) {
    parts.push(`Rerank: ${rerankMs.value}ms`)
  }
  return parts.join(' | ')
})

const rewritePathLabel = computed(() => {
  const map: Record<RewritePath, string> = {
    LLM_REWRITE: 'LLM 改写',
    L1_RULE: 'L1 规则改写',
    LLM_FALLBACK: 'LLM 回退',
    NONE: '未改写'
  }
  return map[rewritePath.value] || rewritePath.value
})

const rewriteConfidenceText = computed(
  () => `${Math.round(rewriteConfidence.value * 100)}%`
)

const rewriteActive = computed(
  () => rewriteApplied.value && rewritePath.value !== 'NONE' && rewritePath.value !== 'LLM_FALLBACK'
)

/** 高亮停用词：问句虚词与语气词，避免整句作为关键词导致无法命中 */
const HIGHLIGHT_STOP_WORDS = new Set([
  '什么', '如何', '怎么', '怎样', '为什么', '哪些', '哪个', '是否', '请问',
  '一下', '介绍', '说明', '告诉', '需要', '帮我',
  '是', '的', '了', '吗', '呢', '和', '与', '及', '或', '在', '有', '我', '你'
])

const normalizeText = (text: string) => text.normalize('NFKC').toLowerCase()

type WordSegmenter = {
  segment: (input: string) => Iterable<{ segment: string; isWordLike?: boolean }>
}
const SegmenterCtor = (
  Intl as unknown as {
    Segmenter?: new (locales?: string | string[], options?: { granularity?: 'word' }) => WordSegmenter
  }
).Segmenter

const highlightTerms = computed(() => {
  const terms = new Set<string>()
  const addTerm = (word: string) => {
    const term = normalizeText(word)
      .replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, '')
      .replace(/\s+/g, '')
    if (term.length < 2 || HIGHLIGHT_STOP_WORDS.has(term)) return
    terms.add(term)
  }

  // 1. 优先使用后端分词结果（hybrid / bm25 有值，vector 为空）
  bm25Tokens.value.forEach(addTerm)

  const rawQuery = searchedQuery.value.trim()
  if (!rawQuery) return []

  // 2. 前端分词：按空白切分后，中文按词切分，英文按单词切分
  rawQuery
    .split(/\s+/)
    .filter(Boolean)
    .forEach((segment) => {
      if (SegmenterCtor) {
        const segmenter = new SegmenterCtor('zh', { granularity: 'word' })
        for (const part of segmenter.segment(segment)) {
          if (part.isWordLike) addTerm(part.segment)
        }
      } else {
        addTerm(segment)
      }
    })

  // 3. 兜底：没有可用词项时，对中文连续片段做 2~4 字滑窗
  if (!terms.size) {
    const cjkRuns = normalizeText(rawQuery).match(/[\u4e00-\u9fa5]+/g) ?? []
    for (const run of cjkRuns) {
      for (let size = Math.min(4, run.length); size >= 2; size--) {
        for (let i = 0; i + size <= run.length; i++) {
          terms.add(run.slice(i, i + size))
        }
      }
    }
  }

  // 长词优先，避免短词先命中导致高亮不完整；词项过多时截断
  return Array.from(terms)
    .sort((a, b) => b.length - a.length)
    .slice(0, 20)
})

/** 归一化文本并记录字符到原文的下标映射，使去掉空白后仍能定位原文高亮区间 */
const normalizeWithIndexMap = (raw: string) => {
  let text = ''
  const indexMap: number[] = []
  for (let i = 0; i < raw.length; i++) {
    const char = raw[i]
    if (/\s/.test(char)) continue
    for (const normalizedChar of char.normalize('NFKC').toLowerCase()) {
      text += normalizedChar
      indexMap.push(i)
    }
  }
  return { text, indexMap }
}

const splitHighlight = (content: string) => {
  const terms = highlightTerms.value
  if (!terms.length) return [{ match: false, text: content }]

  const { text, indexMap } = normalizeWithIndexMap(content)
  if (!text) return [{ match: false, text: content }]

  const escaped = terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const regex = new RegExp(escaped.join('|'), 'g')
  const ranges: Array<[number, number]> = []
  let matched: RegExpExecArray | null
  while ((matched = regex.exec(text)) !== null) {
    const start = indexMap[matched.index]
    const end = indexMap[matched.index + matched[0].length - 1] + 1
    ranges.push([start, end])
  }
  if (!ranges.length) return [{ match: false, text: content }]

  ranges.sort((a, b) => a[0] - b[0])
  const merged: Array<[number, number]> = []
  for (const range of ranges) {
    const last = merged[merged.length - 1]
    if (last && range[0] <= last[1]) {
      last[1] = Math.max(last[1], range[1])
    } else {
      merged.push([range[0], range[1]])
    }
  }

  const segments: Array<{ match: boolean; text: string }> = []
  let cursor = 0
  for (const [start, end] of merged) {
    if (start > cursor) segments.push({ match: false, text: content.slice(cursor, start) })
    segments.push({ match: true, text: content.slice(start, end) })
    cursor = end
  }
  if (cursor < content.length) segments.push({ match: false, text: content.slice(cursor) })
  return segments
}

const CONTENT_PREVIEW_LENGTH = 240
const expandedChunkIds = ref<Set<number>>(new Set())

const shouldShowExpand = (item: RecallResultItem) =>
  item.content.length > CONTENT_PREVIEW_LENGTH || (item.content.match(/\n/g)?.length ?? 0) >= 6

const toggleExpand = (chunkId: number) => {
  const next = new Set(expandedChunkIds.value)
  if (next.has(chunkId)) next.delete(chunkId)
  else next.add(chunkId)
  expandedChunkIds.value = next
}

/** 先渲染并消毒 Markdown，再仅对文本节点添加高亮，避免关键词命中语法标记后破坏结构 */
const renderContent = (content: string) => {
  const container = document.createElement('div')
  container.innerHTML = renderMarkdown(content)

  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
  const textNodes: Text[] = []
  while (walker.nextNode()) textNodes.push(walker.currentNode as Text)

  for (const node of textNodes) {
    const segments = splitHighlight(node.textContent ?? '')
    if (!segments.some((segment) => segment.match)) continue

    const fragment = document.createDocumentFragment()
    for (const segment of segments) {
      if (segment.match) {
        const mark = document.createElement('mark')
        mark.className = 'highlight'
        mark.textContent = segment.text
        fragment.appendChild(mark)
      } else {
        fragment.appendChild(document.createTextNode(segment.text))
      }
    }
    node.replaceWith(fragment)
  }

  return container.innerHTML
}

const scoreMetaMap: Record<RecallScoreType, { label: string }> = {
  cosine: { label: '相似度' },
  bm25_normalized: { label: 'BM25 归一化' },
  rrf: { label: 'RRF 得分' },
  rerank_logits: { label: '精排 logits' },
  multi_query: { label: '多查询得分' }
}

const activeScoreType = computed<RecallScoreType>(() => {
  if (activeTab.value === 'final' || activeTab.value === 'parent') return scoreType.value
  if (activeTab.value === 'bm25') return 'bm25_normalized'
  if (activeTab.value === 'rerank') return 'rerank_logits'
  if (activeTab.value === 'fusion') return 'rrf'
  return 'cosine'
})

const activeScoreMeta = computed(() => scoreMetaMap[activeScoreType.value])

const showScoreBar = computed(
  () => activeScoreType.value === 'cosine' || activeScoreType.value === 'bm25_normalized'
)

const formatScore = (item: { score: number; rerankScore: number | null }) => {
  if (activeScoreType.value === 'rrf' || activeScoreType.value === 'multi_query') return item.score.toFixed(4)
  if (activeScoreType.value === 'rerank_logits') return (item.rerankScore ?? 0).toFixed(4)
  return `${(item.score * 100).toFixed(1)}%`
}

const rankMovement = (item: RecallResultItem) => {
  const delta = (item.coarseRank ?? 0) - (item.rerankRank ?? 0)
  if (delta > 0) return { icon: '🔼', text: `上升 ${delta} 名`, type: 'success' }
  if (delta < 0) return { icon: '🔽', text: `下降 ${-delta} 名`, type: 'danger' }
  return { icon: '➖', text: '持平', type: 'info' }
}

// chunkId → 粗排/精排排名对照：final 列表是 rerank 列表过滤取 topN 后的子集，用 chunkId 反查，不改后端契约
const rerankRankMap = computed(() => {
  const map = new Map<number, { coarse: number; rerank: number }>()
  for (const item of results.value.rerank ?? []) {
    if (item.coarseRank != null && item.rerankRank != null) {
      map.set(item.chunkId, { coarse: item.coarseRank, rerank: item.rerankRank })
    }
  }
  return map
})

/** 最终结果中该片段的「召回排名 → 精排排名」对照；未执行精排或不在精排列表时返回 null */
const rankShiftOf = (item: RecallResultItem): { coarse: number; rerank: number; delta: number } | null => {
  const entry = rerankRankMap.value.get(item.chunkId)
  if (!entry) return null
  // delta>0 表示精排后名次上升（排名数值变小）
  return { coarse: entry.coarse, rerank: entry.rerank, delta: entry.coarse - entry.rerank }
}

const rankShiftTag = (item: RecallResultItem): { text: string; type: 'success' | 'danger' | 'info' } | null => {
  const shift = rankShiftOf(item)
  if (!shift) return null
  if (shift.delta > 0) return { text: `↑${shift.delta}`, type: 'success' }
  if (shift.delta < 0) return { text: `↓${-shift.delta}`, type: 'danger' }
  return { text: '持平', type: 'info' }
}

const handleStart = async () => {
  if (searching.value) return
  searching.value = true
  try {
    const payload: RecallTestRequest = {
      query: query.value,
      kbIds: selectedKbs.value,
      documentIds: selectedDocs.value,
      strategy: strategy.value,
      topK: topK.value,
      threshold: threshold.value,
      bm25Threshold: bm25Threshold.value,
      rrfK: rrfK.value,
      enableRerank: enableRerank.value,
      rerankThreshold: rerankThreshold.value,
      includeParentView: true
    }
    if (rewriteMode.value !== 'follow') {
      payload.enableRewrite = rewriteMode.value === 'force-on'
    }
    if (enableRerank.value) {
      payload.candidateMultiplier = candidateMultiplier.value
      payload.maxCandidates = maxCandidates.value
      if (candidateCount.value != null) payload.candidateCount = candidateCount.value
      if (rerankMaxDocs.value != null) payload.rerankMaxDocs = rerankMaxDocs.value
      if (topN.value != null) payload.topN = topN.value
      if (strategy.value === 'hybrid') payload.rerankStage = rerankStage.value
    }

    const data = await recallTestApi.run(payload)
    results.value = {
      final: data.results.final ?? [],
      fusion: data.results.fusion ?? [],
      vector: data.results.vector ?? [],
      bm25: data.results.bm25 ?? [],
      rerank: data.results.rerank ?? []
    }
    expandedChunkIds.value = new Set()
    parentGroups.value = data.parentGroups ?? []
    parentViewUngrouped.value = data.parentViewUngrouped ?? 0
    // 本次结果没有父块分组时，避免停留在已消失的父块视图
    if (activeTab.value === 'parent' && !parentGroups.value.length) {
      activeTab.value = 'final'
    }
    scoreType.value = data.scoreType
    rerankApplied.value = data.rerankApplied
    limits.value = data.retrievalLimits ?? null
    funnelDirty.value = false
    originalQuery.value = data.query || query.value
    rewrittenQuery.value = data.rewrittenQuery || originalQuery.value
    rewriteApplied.value = data.rewriteApplied ?? false
    rewriteMs.value = data.rewriteMs
    rewritePath.value = data.rewritePath || 'NONE'
    rewriteConfidence.value = data.rewriteConfidence ?? 0
    rewriteSubQueries.value = data.rewriteSubQueries ?? []
    rewriteExcludeKeywords.value = data.rewriteExcludeKeywords ?? []
    searchedQuery.value = rewrittenQuery.value
    hasSearched.value = true
    elapsed.value = `${data.totalMs}ms`
    vectorMs.value = data.vectorMs
    bm25Ms.value = data.bm25Ms
    rawBm25Count.value = data.rawBm25Count
    bm25FilteredCount.value = data.bm25FilteredCount
    rerankMs.value = data.rerankMs
    bm25Tokens.value = data.tokens ?? []
  } catch {
    // 错误提示已由请求拦截器统一处理
  } finally {
    searching.value = false
  }
}

const goEdit = (item: { documentId: number | null; chunkId: number }) => {
  if (item.documentId == null) return
  router.push({
    path: '/knowledge-snippet',
    query: { documentId: item.documentId, chunkId: item.chunkId }
  })
}

const resetParams = () => {
  topK.value = 5
  threshold.value = 0.3
  bm25Threshold.value = 0
  rrfKMode.value = '60'
  rrfKCustom.value = 60
  enableRerank.value = false
  rerankThreshold.value = -4.5
  candidateMultiplier.value = 3
  maxCandidates.value = 100
  rerankMaxDocs.value = null
  candidateCount.value = null
  topN.value = null
  rerankStage.value = 'fuse_rerank'
  rewriteMode.value = 'follow'
}

const loadEffectiveParams = async () => {
  try {
    const list = await paramApi.getList()
    const map = new Map(list.map((p) => [p.paramKey, p.effectiveValue]))
    const get = (key: string, fallback: string) => map.get(key) ?? fallback

    topK.value = Number(get('retrieval.topK', '5'))
    threshold.value = Number(get('retrieval.vectorMinScore', '0.3'))
    bm25Threshold.value = Number(get('retrieval.bm25MinScore', '0'))

    const rrfKValue = Number(get('retrieval.rrfK', '60'))
    const preset = rrfKOptions.find((o) => o.value !== 'custom' && Number(o.value) === rrfKValue)
    if (preset) {
      rrfKMode.value = preset.value
    } else {
      rrfKMode.value = 'custom'
      rrfKCustom.value = rrfKValue
    }

    enableRerank.value = get('rerank.enabled', 'false') === 'true'
    rerankThreshold.value = Number(get('rerank.minScore', '-4.5'))
    // 预填精排候选数的全局生效值，让用户在运行前就能看到实际会用多少条（默认 10）
    candidateCount.value = Number(get('rerank.candidateCount', '10'))

    ElMessage.success('已读取全局生效参数')
  } catch {
    // 错误提示已由请求拦截器统一处理
  }
}
</script>

<style scoped lang="scss">
.recall-test {
  display: flex;
  gap: 16px;
  height: 100%;
  min-height: 0;
}

.control-panel {
  width: 320px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  overflow: hidden;
}

.panel-header {
  padding: 18px 20px 16px;
  border-bottom: 1px solid #eef2f7;

  .panel-title {
    margin: 0;
    font-size: 18px;
    font-weight: 600;
    color: #1e293b;
  }

  .panel-subtitle {
    margin: 6px 0 0;
    font-size: 12px;
    line-height: 1.6;
    color: #94a3b8;
  }
}

.panel-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 22px;
}

.form-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.form-section-label {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  color: #1e293b;

  &::before {
    content: '';
    width: 3px;
    height: 14px;
    border-radius: 2px;
    background: #6366f1;
  }

  .reset-btn {
    margin-left: auto;
    padding: 2px 4px;
    font-size: 12px;
    font-weight: 400;
  }

  .label-actions {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 2px;

    .reset-btn {
      margin-left: 0;
    }
  }
}

.full-width {
  width: 100%;
}

.strategy-group {
  display: flex;
  width: 100%;

  :deep(.el-radio-button) {
    flex: 1;
  }

  :deep(.el-radio-button__inner) {
    width: 100%;
    padding: 9px 0;
  }
}

.param-row {
  display: flex;
  align-items: center;
  justify-content: space-between;

  .param-name {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 13px;
    color: #475569;

    .param-tip {
      font-size: 13px;
      color: #94a3b8;
      cursor: help;
    }
  }

  .param-value {
    font-size: 13px;
    font-weight: 600;
    color: #6366f1;
    font-variant-numeric: tabular-nums;
  }
}

.param-number {
  width: 128px;
}

.rerank-max-docs {
  display: flex;
  flex-direction: column;
  gap: 4px;

  .param-hint {
    font-size: 12px;
    line-height: 18px;
    color: #94a3b8;
    text-align: right;
  }
}

.threshold-slider {
  margin: 4px 6px 0;
}

.fusion-settings {
  margin-top: 4px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: #f8fafc;
  border: 1px solid #eef2f7;
  border-radius: 8px;

  .fusion-settings-title {
    font-size: 12px;
    font-weight: 600;
    color: #64748b;
  }

  .rrf-select {
    width: 148px;
  }

  .rrf-custom {
    display: flex;
    justify-content: flex-end;
  }
}

.rerank-settings {
  margin-top: 4px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: #f8fafc;
  border: 1px solid #eef2f7;
  border-radius: 8px;

  .rerank-settings-title {
    font-size: 12px;
    font-weight: 600;
    color: #64748b;
  }

  .rerank-settings-subtitle {
    margin-top: 4px;
    padding-top: 10px;
    border-top: 1px dashed #e2e8f0;
    font-size: 12px;
    font-weight: 600;
    color: #64748b;
  }

  .rrf-select {
    width: 148px;
  }

  // 漏斗可视化：召回 → 精排 → 返回
  .funnel-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 10px;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 8px;

    .funnel-cell {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;

      .funnel-cell-label {
        font-size: 11px;
        color: #94a3b8;
      }

      .funnel-cell-num {
        font-size: 16px;
        font-weight: 700;
        color: #6366f1;
        font-variant-numeric: tabular-nums;

        &.is-clamp {
          color: #f59e0b;
        }

        .funnel-cell-sub {
          font-size: 11px;
          font-weight: 500;
          color: #94a3b8;
        }
      }
    }

    .funnel-arrow {
      font-size: 14px;
      color: #cbd5e1;
    }
  }

  .funnel-warn {
    font-size: 12px;
    line-height: 18px;
    color: #d97706;
    background: #fffbeb;
    border: 1px solid #fde68a;
    border-radius: 6px;
    padding: 6px 8px;
  }

  .funnel-hint {
    font-size: 12px;
    line-height: 18px;
    color: #94a3b8;
  }

  .funnel-group {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px;
    background: #ffffff;
    border: 1px solid #eef2f7;
    border-radius: 8px;

    .funnel-group-title {
      font-size: 12px;
      font-weight: 600;
      color: #64748b;
    }

    .param-hint {
      font-size: 11px;
      line-height: 17px;
      color: #94a3b8;
      text-align: right;
    }
  }
}

.panel-footer {
  flex-shrink: 0;
  padding: 14px 20px 18px;
  border-top: 1px solid #eef2f7;

  .start-btn {
    width: 100%;
    height: 44px;
    font-size: 15px;
    font-weight: 600;
    color: #ffffff;
    border: none;
    border-radius: 10px;
    background: linear-gradient(135deg, #6366f1 0%, #818cf8 100%);
    box-shadow: 0 4px 14px rgba(99, 102, 241, 0.32);

    &:hover {
      background: linear-gradient(135deg, #4f46e5 0%, #6366f1 100%);
      box-shadow: 0 6px 18px rgba(99, 102, 241, 0.45);
    }
  }
}

.result-panel {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  overflow: hidden;
}

.result-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 20px;
  border-bottom: 1px solid #eef2f7;

  .query-input {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .time-stat {
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-end;

    .time-value {
      font-size: 20px;
      font-weight: 700;
      line-height: 1.2;
      color: #6366f1;
      font-variant-numeric: tabular-nums;
    }

    .time-label {
      font-size: 12px;
      color: #94a3b8;
    }

    .time-breakdown {
      font-size: 12px;
      color: #94a3b8;
      font-variant-numeric: tabular-nums;
    }
  }
}

.result-summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 0 20px 10px;
  border-bottom: 1px solid #eef2f7;

  .result-count {
    margin-left: auto;
    font-size: 12px;
    color: #94a3b8;
    font-variant-numeric: tabular-nums;
  }
}

.rewrite-mode-group {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;

  :deep(.el-radio) {
    margin-right: 0;
  }
}

.rewrite-hint {
  font-size: 12px;
  line-height: 18px;
  color: #94a3b8;
}

.rewrite-bar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 20px;
  background: #f8fafc;
  border-bottom: 1px solid #eef2f7;
}

.rewrite-line {
  display: flex;
  gap: 12px;
  font-size: 13px;
  line-height: 20px;

  .rewrite-label {
    flex-shrink: 0;
    width: 96px;
    color: #94a3b8;
  }

  .rewrite-text {
    color: #334155;
    word-break: break-all;
  }

  .rewrite-text-active {
    font-weight: 600;
    color: #4f46e5;
  }
}

.rewrite-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  color: #64748b;
}

.result-tabs {
  flex: 1;
  min-height: 0;
  padding: 0 20px;
  display: flex;
  flex-direction: column;

  :deep(.el-tabs) {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  :deep(.el-tabs__content) {
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }

  :deep(.el-tab-pane) {
    height: 100%;
  }
}

.result-body {
  height: 100%;
  min-height: 280px;
  overflow-y: auto;
  padding: 6px 0;
}

.result-empty {
  height: 100%;
  min-height: 280px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.parent-view {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 4px 0;
}

.parent-view-hint {
  font-size: 12px;
  line-height: 18px;
  color: #94a3b8;
}

.parent-group.result-item {
  padding: 0;
  overflow: hidden;
}

.parent-group-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  background: #f8fafc;
  border-bottom: 1px solid #eef2f7;
}

.parent-group-title {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.parent-group-index {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 600;
  color: #6366f1;
  background: #eef2ff;
  padding: 2px 8px;
  border-radius: 6px;
  white-space: nowrap;
}

.parent-group-path {
  font-size: 13px;
  color: #334155;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.parent-group-meta {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 8px;
}

.parent-group-token {
  font-size: 12px;
  color: #94a3b8;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.parent-group-source {
  padding: 8px 14px 0;
  font-size: 12px;
  color: #94a3b8;
}

.parent-chunk-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 14px 14px;
}

.parent-chunk {
  border: 1px solid #eef2f7;
  border-left: 3px solid transparent;
  border-radius: 8px;
  padding: 10px 12px;

  &.is-hit {
    border-left-color: #10b981;
    background: #f6fffb;
  }

  &.is-miss {
    border-left-color: #cbd5e1;
    background: #f8fafc;

    .parent-chunk-body {
      color: #94a3b8;
    }
  }
}

.parent-chunk-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.parent-chunk-score {
  font-size: 12px;
  color: #64748b;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.parent-chunk-link {
  margin-left: auto;
  font-size: 12px;
  color: #6366f1;
  cursor: pointer;
  text-decoration: none;
  white-space: nowrap;

  &:hover {
    color: #4f46e5;
  }
}

.tokenization-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 12px;
  margin: 4px 0 10px;
  font-size: 12px;
  color: #94a3b8;
  background: #f8fafc;
  border: 1px dashed #e2e8f0;
  border-radius: 8px;

  .tokenization-label {
    flex-shrink: 0;
    color: #94a3b8;
  }

  .token-chip {
    color: #64748b;
    background: #f1f5f9;
    padding: 1px 8px;
    border-radius: 6px;
    font-variant-numeric: tabular-nums;
  }
}

.result-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 4px 0;
}

.result-item {
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 14px 16px;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;

  &:hover {
    border-color: #c7d2fe;
    box-shadow: 0 2px 10px rgba(99, 102, 241, 0.08);
  }

  .result-item-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 8px;

    .result-item-meta {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      min-width: 0;
    }

    .result-item-rank {
      font-size: 12px;
      font-weight: 600;
      color: #6366f1;
      background: #eef2ff;
      padding: 2px 8px;
      border-radius: 6px;
      white-space: nowrap;
    }

    .rank-shift {
      font-size: 12px;
      color: #64748b;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .source-tag {
      font-weight: 500;
      border: none;
    }

    .result-item-score {
      flex-shrink: 0;
      font-size: 12px;
      font-weight: 600;
      color: #6366f1;
      background: #eef2ff;
      padding: 2px 8px;
      border-radius: 999px;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
  }

  .result-item-source {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 10px;
    font-size: 12px;
    color: #64748b;

    .el-icon {
      flex-shrink: 0;
      color: #94a3b8;
    }

    .source-label {
      flex-shrink: 0;
      font-weight: 500;
      color: #64748b;
    }

    .source-value {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: #475569;
    }

    .source-actions {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      gap: 12px;
      margin-left: auto;

      .expand-btn {
        margin: 0;
        padding: 0;
        font-size: 12px;
      }

      .edit-link {
        font-size: 12px;
        color: #6366f1;
        cursor: pointer;
        text-decoration: none;
        white-space: nowrap;

        &:hover {
          color: #4f46e5;
        }
      }
    }
  }

  .result-item-content {
    font-size: 13px;
    line-height: 1.75;
    color: #475569;
    overflow-wrap: anywhere;

    &.can-expand:not(.is-expanded) {
      max-height: 12.25em;
      overflow: hidden;
    }

    :deep(p) {
      margin: 0 0 10px;

      &:last-child {
        margin-bottom: 0;
      }
    }

    :deep(h1),
    :deep(h2),
    :deep(h3),
    :deep(h4),
    :deep(h5),
    :deep(h6) {
      margin: 14px 0 8px;
      font-size: 14px;
      font-weight: 600;
      line-height: 1.5;
      color: #1e293b;

      &:first-child {
        margin-top: 0;
      }
    }

    :deep(ul) {
      list-style: disc;
    }

    :deep(ol) {
      list-style: decimal;
    }

    :deep(ul),
    :deep(ol) {
      margin: 8px 0;
      padding-left: 22px;
    }

    :deep(li) {
      margin: 4px 0;
    }

    :deep(code) {
      padding: 2px 5px;
      border-radius: 4px;
      background: #f1f5f9;
      color: #334155;
      font-family: 'Fira Code', 'Consolas', monospace;
      font-size: 12px;
    }

    :deep(pre) {
      margin: 10px 0;
      padding: 12px 14px;
      border-radius: 8px;
      background: #1e293b;
      overflow-x: auto;

      code {
        padding: 0;
        background: transparent;
        color: #e2e8f0;
        white-space: pre;
      }
    }

    :deep(blockquote) {
      margin: 10px 0;
      padding: 6px 12px;
      border-left: 3px solid #c7d2fe;
      background: #f8fafc;
      color: #64748b;
    }

    :deep(a) {
      color: #4f46e5;
      text-decoration: none;
    }

    :deep(table) {
      width: 100%;
      margin: 10px 0;
      border-collapse: collapse;
      font-size: 12px;
    }

    :deep(th),
    :deep(td) {
      padding: 6px 8px;
      border: 1px solid #e2e8f0;
      text-align: left;
    }

    :deep(th) {
      background: #f8fafc;
      font-weight: 600;
    }

    :deep(hr) {
      margin: 12px 0;
      border: none;
      border-top: 1px solid #e2e8f0;
    }

    :deep(.highlight) {
      background: #e0e7ff;
      color: #3730a3;
      padding: 1px 3px;
      border-radius: 4px;
      font-weight: 500;
    }

    :deep(pre .highlight) {
      background: rgba(129, 140, 248, 0.28);
      color: #eef2ff;
    }
  }

  .result-item-bar-wrap {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 12px;
  }

  .result-item-bar {
    flex: 1;
    height: 4px;
    border-radius: 999px;
    background: #eef2f7;
    overflow: hidden;

    .result-item-bar-fill {
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, #818cf8 0%, #6366f1 100%);
      transition: width 0.3s ease;
    }
  }

  .result-item-bar-score {
    flex-shrink: 0;
    font-size: 12px;
    font-weight: 600;
    color: #64748b;
    font-variant-numeric: tabular-nums;
  }
}

@media (max-width: 900px) {
  .recall-test {
    flex-direction: column;
    height: auto;
  }

  .control-panel {
    width: 100%;
  }

  .result-panel {
    min-height: 420px;
  }
}
</style>