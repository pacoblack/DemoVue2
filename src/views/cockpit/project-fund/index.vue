<template>
  <div v-loading="loading" class="project-fund-page">
    <div class="dashboard-main-grid">
      <!-- ==================== 左侧列（资金流向 + 资金用途分布） ==================== -->
      <div class="left-column">
        <!-- 1. 左上：资金流向情况 -->
        <div class="card flow-card">
          <div class="card-head">
            <h3>资金流向情况</h3>
            <div class="head-right">
              <div class="legend">
                <span><i style="background:#2d5a43"></i>资金正常</span>
                <span><i style="background:#a8501f"></i>存在预警</span>
              </div>
              <button type="button" class="btn-detail" @click="openWarnSummaryModal">预警汇总</button>
              <button type="button" class="btn-detail" @click="openFlowTableModal">详情</button>
            </div>
          </div>

          <empty-state
            v-if="!loading && (!nodes || !nodes.length)"
            text="当前项目暂无资金流向数据"
            sub-text="可切换项目或检查监管账户流水对接状态"
            height="100%"
            :show-retry="true"
            @retry="loadData"
          />
          <div v-else ref="flowChartEl" class="flow-echarts-box"></div>
        </div>

        <!-- 2. 左下：总包 & 分包资金用途分布（并排双卡片） -->
        <div class="usage-bottom-grid">
          <!-- 总包资金用途分布 -->
          <div class="card usage-card">
            <div class="card-head">
              <h4>总包资金用途分布（按资金用途）</h4>
              <button type="button" class="btn-detail" @click="openUsageModal('contractor')">详情</button>
            </div>
            <div class="usage-total-line">
              总使用额度：<b>{{ contractorUsageTotal.toFixed(2) }}万元</b>
            </div>
            <div class="usage-body">
              <ring-progress-chart
                mode="donut"
                size="126px"
                :items="contractorDonutItems"
              />
              <div class="usage-legend-list">
                <div v-if="!contractorActiveUsage.length" class="empty-usage-tip">
                  本项目暂无该类支付，各用途已使用额度为 0
                </div>
                <div
                  v-for="(item, idx) in contractorActiveUsage"
                  :key="item.name"
                  class="usage-legend-row"
                >
                  <span class="u-name" :title="item.name">
                    <i class="u-dot" :style="{ background: getUsageColor(idx) }"></i>
                    {{ item.name }}
                  </span>
                  <span class="u-pct">
                    {{ ((item.paid / contractorUsageTotal) * 100).toFixed(1) }}%
                  </span>
                  <span class="u-val">
                    {{ item.paid.toFixed(2) }}万元
                  </span>
                </div>
              </div>
            </div>
          </div>

          <!-- 分包资金用途分布 -->
          <div class="card usage-card">
            <div class="card-head">
              <h4>分包资金用途分布（按资金用途）</h4>
              <button type="button" class="btn-detail" @click="openUsageModal('subcontractor')">详情</button>
            </div>
            <div class="usage-total-line">
              总使用额度：<b>{{ subcontractorUsageTotal.toFixed(2) }}万元</b>
            </div>
            <div class="usage-body">
              <ring-progress-chart
                mode="donut"
                size="126px"
                :items="subcontractorDonutItems"
              />
              <div class="usage-legend-list">
                <div v-if="!subcontractorActiveUsage.length" class="empty-usage-tip">
                  本项目暂无该类支付，各用途已使用额度为 0
                </div>
                <div
                  v-for="(item, idx) in subcontractorActiveUsage"
                  :key="item.name"
                  class="usage-legend-row"
                >
                  <span class="u-name" :title="item.name">
                    <i class="u-dot" :style="{ background: getUsageColor(idx) }"></i>
                    {{ item.name }}
                  </span>
                  <span class="u-pct">
                    {{ ((item.paid / subcontractorUsageTotal) * 100).toFixed(1) }}%
                  </span>
                  <span class="u-val">
                    {{ item.paid.toFixed(2) }}万元
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ==================== 右侧列（资金执行进度 + 月度支付趋势） ==================== -->
      <div class="right-column">
        <!-- 3. 右上：资金执行进度（胶囊Tab切换总包/分包） -->
        <div class="card exec-card">
          <div class="card-head">
            <h3>
              资金执行进度
              <span class="note">（施工单位（总包）/ 分包单位 ｜ 执行状态分档口径同全局偏差波段）</span>
            </h3>
          </div>

          <empty-state
            v-if="!loading && (!nodes || !nodes.length)"
            text="暂无资金执行进度数据"
            height="100%"
          />
          <template v-else>
            <!-- 胶囊 Tab 切换 -->
            <div class="exec-tab-bar">
              <div
                class="exec-tab-btn"
                :class="{ 'is-active': activeExecTab === 'contractor' }"
                @click="activeExecTab = 'contractor'"
              >
                施工单位（总包）资金执行进度
              </div>
              <div
                class="exec-tab-btn"
                :class="{ 'is-active': activeExecTab === 'subcontractor' }"
                @click="activeExecTab = 'subcontractor'"
              >
                分包单位资金执行进度
              </div>
            </div>

            <!-- 总包 Tab 内容 -->
            <template v-if="activeExecTab === 'contractor'">
              <div class="section-note">
                画面中间：总包专户收支差额为 <b>{{ execution.contractor.gapAmt.toFixed(2) }}</b> 万元（拨付
                {{ execution.contractor.paid.toFixed(2) }} − 支出 {{ execution.contractor.out.toFixed(2) }}），收支进度差为
                <b>{{ execution.contractor.gapRate > 0 ? '+' : '' }}{{ Number(execution.contractor.gapRate || 0).toFixed(1) }}%</b>。系施工单位垫款。
              </div>

              <div class="donut-row">
                <div class="donut-item">
                  <ring-progress-chart
                    mode="gauge"
                    size="112px"
                    :percent="contractorPayProg"
                    :color="contractorBand.color"
                  />
                  <div class="d-title">资金拨付进度</div>
                  <div class="d-meta">
                    拨付 <b>{{ execution.contractor.paid.toFixed(2) }}</b> ÷ 合同 <b>{{ execution.contractor.contract.toFixed(2) }}</b> 万元<br>
                    合同进度 <b>{{ execution.contractProgress.toFixed(1) }}%</b> ｜ 拨付进度偏差
                    <b>{{ contractorDev > 0 ? '+' : '' }}{{ contractorDev.toFixed(1) }}</b> pt<br>
                    判定：<b>{{ contractorBand.label }}</b>
                  </div>
                </div>

                <div class="donut-item">
                  <ring-progress-chart
                    mode="gauge"
                    size="112px"
                    :percent="contractorOutProg"
                    color="#4a7c5d"
                  />
                  <div class="d-title">专户资金支出进度</div>
                  <div class="d-meta">
                    支出 <b>{{ execution.contractor.out.toFixed(2) }}</b> ÷ 合同 <b>{{ execution.contractor.contract.toFixed(2) }}</b> 万元<br>
                    支付进度偏差
                    <b>{{ contractorOutDev > 0 ? '+' : '' }}{{ contractorOutDev.toFixed(1) }}</b> pt
                  </div>
                </div>
              </div>
            </template>

            <!-- 分包 Tab 内容 -->
            <template v-else>
              <div class="section-note">
                分包专户收支差额为 <b>{{ execution.subcontractor.gapAmt }}</b> 万元，收支进度差为 <b>—</b>。本项目暂无分包合同（专业分包费限额 0 万元），系施工单位（总包）暂无对下拨付。
              </div>

              <div class="donut-row">
                <div class="donut-item">
                  <ring-progress-chart
                    mode="gauge"
                    size="112px"
                    :percent="subPayProg"
                    color="#9db3a7"
                  />
                  <div class="d-title">分包资金拨付进度</div>
                  <div class="d-meta">
                    拨付 <b>{{ execution.subcontractor.paid.toFixed(2) }}</b> ÷ 合同 <b>{{ execution.subcontractor.contract.toFixed(2) }}</b> 万元<br>
                    拨付进度偏差 <b>—</b>
                  </div>
                </div>

                <div class="donut-item">
                  <ring-progress-chart
                    mode="gauge"
                    size="112px"
                    :percent="subOutProg"
                    color="#9db3a7"
                  />
                  <div class="d-title">分包专户资金支出进度</div>
                  <div class="d-meta">
                    支出 <b>{{ execution.subcontractor.out.toFixed(2) }}</b> ÷ 合同 <b>{{ execution.subcontractor.contract.toFixed(2) }}</b> 万元<br>
                    支付进度偏差 <b>—</b>
                  </div>
                </div>
              </div>
            </template>
          </template>
        </div>

        <!-- 4. 右下：月度支付趋势（独立卡片） -->
        <div class="card trend-card">
          <div class="card-head">
            <div class="trend-caption">
              单位：万元 ｜ 六个月合计 <b>{{ trendTotalAmount }}</b> 万元 ＝ 累计支付 <b>{{ contractorUsageTotal.toFixed(2) }}</b> 万元
            </div>
          </div>
          <div ref="trendChartEl" class="trend-echarts-box"></div>
        </div>
      </div>
    </div>
    <!-- 详情下钻弹窗 -->
    <el-dialog
      :visible.sync="dialogVisible"
      width="980px"
      top="5vh"
      custom-class="cockpit-dialog"
      append-to-body
    >
      <div slot="title" class="dialog-header">
        <div class="d-title">{{ modalTitle }}</div>
        <div v-if="modalSub" class="d-sub">{{ modalSub }}</div>
      </div>

      <div v-if="modalNote" class="modal-note-box">{{ modalNote }}</div>

      <!-- 模式 A：表格类明细 -->
      <el-table
        v-if="modalMode === 'table'"
        :data="modalTableData"
        border
        size="small"
        max-height="460"
        :row-class-name="tableRowClassName"
        class="cockpit-table"
      >
        <el-table-column
          v-for="(col, cIdx) in modalTableCols"
          :key="cIdx"
          :prop="`col_${cIdx}`"
          :label="col"
          :align="cIdx === 0 ? 'left' : 'center'"
          min-width="110"
          show-overflow-tooltip
        />
      </el-table>

      <!-- 模式 B：预警列表弹窗 -->
      <div v-else-if="modalMode === 'warn'" class="warn-modal-body">
        <div v-for="(grp, gIdx) in modalWarnGroups" :key="gIdx" class="warn-group">
          <div class="w-group-title">{{ grp.groupTitle }}（{{ grp.items.length }} 条）</div>
          <div v-for="(w, wIdx) in grp.items" :key="wIdx" class="warn-item">
            <span class="w-tag" :class="{ done: w.done }">{{ w.done ? '已处理' : '待反馈' }}</span>
            <span class="w-name">{{ w.name }}</span>
            <span class="w-meta">{{ w.level }}</span>
            <span class="w-meta">触发 {{ w.triggerDate }}</span>
            <span class="w-meta">上一处理单位 {{ w.prevUnit || '—' }}</span>
            <span class="w-meta">上一处理时间 {{ w.prevTime || '—' }}</span>
          </div>
        </div>
      </div>

      <div slot="footer" class="dialog-footer">
        <el-button size="small" class="btn-close-modal" @click="dialogVisible = false">关闭本页</el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script>
import * as echarts from 'echarts';
import { fetchProjectFundData } from '@/api/cockpit';
import EmptyState from '@/components/cockpit/EmptyState.vue';
import RingProgressChart from '@/components/cockpit/RingProgressChart.vue';

const USAGE_COLORS = [
  '#233527',
  '#d8a11d',
  '#3d6b35',
  '#5a9652',
  '#7ac16c',
  '#3b6ea5',
  '#8c6bb1',
  '#c0503d'
];
// ==================== 资金流向图配置项（固定最大6级 · 动态坐标 · 纯竖向滚动） ====================
const FLOW_CHART_CONFIG = {
    // 1. 最大层级固定为 6 级（1=项目, 2=标段, 3=施工/第三方, 4=专户, 5=农民工/材料商/分包, 6=分包材料商）
    maxLevels: 6,

    // 2. 各层级同父级兄弟节点最大真实展示数量（不含 "..." 本身；设为 null 表示该层不限制）
    // 规则：若设为 3，则 <=3 个正常显示；>=4 个时保留前 3 个真实节点 + 1 个 "..." 节点
    maxByLevel: {
        1: null, // 第1级：项目根节点
        2: 3,    // 第2级：标段（超过3个时显示3个 + 1个"..."）
        3: 3,    // 第3级：施工单位/第三方（超过3个时显示3个 + 1个"..."）
        4: null, // 第4级：专户
        5: null, // 第5级：农民工/材料商/分包
        6: null  // 第6级：材料商（分包）
    },

    // 3. 节点尺寸与行距配置（高度可自由配置，横向宽度与字号自动随容器宽度缩放）
    nodeHeight: 76,          // 卡片高度（px，支持任意修改，垂直布局与滚动条自动适配）
    rowGapY: 18,             // 同列相邻两张卡片之间的垂直留白间距（px）
    nodeRadius: 20,          // 卡片圆角（px）
    nodeWidthRatio: 0.62,    // 卡片宽度占单列宽度的比例（留出 38% 展示连线与金额）
    nodeMinWidth: 92,        // 窄屏下卡片最小宽度（px）
    nodeMaxWidth: 150,       // 宽屏下卡片最大宽度（px）

    // 4. 竖向滚动条配置（单屏可视行数，超出自动开启右侧竖向滚动条，横向永不出现滚动条）
    visibleRows: 3.2         // 单屏可视卡片行数（按 nodeHeight + rowGapY 自动换算高度）
};

export default {
    name: 'ProjectFundPage',
    components: {
        EmptyState,
        RingProgressChart
    },
    props: {
        projectId: {
            type: String,
            default: '11060331'
        },
        mockMode: {
            type: String,
            default: 'normal' // 'normal' | 'empty' | 'large'
        }
    },
    data() {
        return {
            activeExecTab: 'contractor', // 'contractor' | 'subcontractor'
            loading: false,
            projectName: '',
            nodes: [],
            edges: [],
            flowTable: [],
            warnings: {
                total: 0,
                contractorPending: [],
                ownerHandled: []
            },
            execution: {
                contractProgress: 0,
                contractor: { contract: 0, paid: 0, out: 0, gapAmt: 0, gapRate: 0 },
                subcontractor: { contract: 0, paid: 0, out: 0, gapAmt: 0, gapRate: null }
            },
            contractorUsage: [],
            subcontractorUsage: [],
            monthlyTrend: [],
            nodeDetails: {},
            flowChart: null,
            trendChart: null,
            // 弹窗状态
            dialogVisible: false,
            modalMode: 'table', // 'table' | 'warn'
            modalTitle: '',
            modalSub: '',
            modalNote: '',
            modalTableCols: [],
            modalTableData: [],
            modalWarnGroups: []
        };
    },
    computed: {
        contractorPayProg() {
            const { paid, contract } = this.execution.contractor;
            return contract > 0 ? (paid / contract) * 100 : 0;
        },
        contractorOutProg() {
            const { out, contract } = this.execution.contractor;
            return contract > 0 ? (out / contract) * 100 : 0;
        },
        contractorDev() {
            return this.contractorPayProg - Number(this.execution.contractProgress || 0);
        },
        contractorOutDev() {
            return this.contractorOutProg - Number(this.execution.contractProgress || 0);
        },
        contractorBand() {
            const dev = this.contractorDev;
            if (dev >= 10) return { color: '#3b6ea5', label: '超前' };
            if (dev >= -10) return { color: '#2d9d5f', label: '正常' };
            if (dev >= -30) return { color: '#d9a34a', label: '滞后' };
            return { color: '#a8501f', label: '严重滞后' };
        },
        subPayProg() {
            const { paid, contract } = this.execution.subcontractor;
            return contract > 0 ? (paid / contract) * 100 : 0;
        },
        subOutProg() {
            const { out, contract } = this.execution.subcontractor;
            return contract > 0 ? (out / contract) * 100 : 0;
        },
        trendTotalAmount() {
            const sum = (this.monthlyTrend || []).reduce((acc, d) => acc + Number(d.wage || 0) + Number(d.project || 0), 0);
            return sum.toFixed(2);
        },
        contractorActiveUsage() {
            return (this.contractorUsage || []).filter((d) => Number(d.paid) > 0);
        },
        contractorUsageTotal() {
            return this.contractorActiveUsage.reduce((acc, d) => acc + Number(d.paid || 0), 0);
        },
        contractorDonutItems() {
            return this.contractorActiveUsage.map((d, idx) => ({
                name: d.name,
                value: d.paid,
                color: USAGE_COLORS[idx % USAGE_COLORS.length]
            }));
        },
        subcontractorActiveUsage() {
            return (this.subcontractorUsage || []).filter((d) => Number(d.paid) > 0);
        },
        subcontractorUsageTotal() {
            return this.subcontractorActiveUsage.reduce((acc, d) => acc + Number(d.paid || 0), 0);
        },
        subcontractorDonutItems() {
            return this.subcontractorActiveUsage.map((d, idx) => ({
                name: d.name,
                value: d.paid,
                color: USAGE_COLORS[idx % USAGE_COLORS.length]
            }));
        }
    },
    watch: {
        projectId() {
            this.loadData();
        },
        mockMode() {
            this.loadData();
        }
    },
    mounted() {
        this.loadData();
        window.addEventListener('resize', this.handleResize);
    },
    beforeDestroy() {
        window.removeEventListener('resize', this.handleResize);
        if (this.flowChart) {
            this.flowChart.dispose();
            this.flowChart = null;
        }
        if (this.trendChart) {
            this.trendChart.dispose();
            this.trendChart = null;
        }
    },
    methods: {
                // 辅助方法 A：动态计算层级（1~6级）、同父级局部折叠、级联汇聚下游子节点并动态分配坐标
        buildCollapsedFlowData() {
            const cfg = FLOW_CHART_CONFIG;
            const maxLevels = cfg.maxLevels || 6;
            const maxByLevel = cfg.maxByLevel || {};
            const rowStride = (cfg.nodeHeight || 76) + (cfg.rowGapY || 18);

            const rawNodes = (this.nodes || []).map((n) => ({ ...n }));
            const rawEdges = (this.edges || []).map((e) => ({ ...e }));

            const nodeMap = {};
            const childrenOf = {};
            const parentOf = {};
            rawNodes.forEach((n) => {
                nodeMap[n.id] = n;
                childrenOf[n.id] = [];
            });
            rawEdges.forEach((e) => {
                if (nodeMap[e.source] && nodeMap[e.target]) {
                    childrenOf[e.source].push(e.target);
                    parentOf[e.target] = e.source;
                }
            });

            // 1. 识别根节点并按拓扑深度分配层级 levelNum（1 ~ 6）
            const roots = rawNodes.filter((n) => !parentOf[n.id]);
            const rootNodes = roots.length ? roots : rawNodes.slice(0, 1);
            const levelOf = {};
            const queue = rootNodes.map((r) => ({ id: r.id, lv: 1 }));
            while (queue.length) {
                const { id, lv } = queue.shift();
                if (levelOf[id] !== undefined) continue;
                levelOf[id] = Math.min(maxLevels, lv);
                (childrenOf[id] || []).forEach((cid) => {
                    if (levelOf[cid] === undefined) {
                        queue.push({ id: cid, lv: lv + 1 });
                    }
                });
            }
            // 兜底：若存在孤立节点，优先使用自带 col 或默认为 1
            rawNodes.forEach((n) => {
                if (levelOf[n.id] === undefined) {
                    const fallback = typeof n.col === "number" ? (n.col === 0 ? 1 : n.col) : 1;
                    levelOf[n.id] = Math.max(1, Math.min(maxLevels, fallback));
                }
                n._lv = levelOf[n.id];
            });

            // 排序辅助：保持原始 row / y 顺序
            const sortByOrder = (ids) =>
                ids.slice().sort((a, b) => {
                    const na = nodeMap[a], nb = nodeMap[b];
                    const va = typeof na.y === "number" ? na.y : Number(na.row || 0);
                    const vb = typeof nb.y === "number" ? nb.y : Number(nb.row || 0);
                    return va - vb;
                });

            // 递归按层级收集某批被折叠节点的所有子孙节点（用于生成级联 "..." 子节点）
            const collectSubtreeByLevel = (ids, bucket) => {
                ids.forEach((id) => {
                    const kids = sortByOrder(childrenOf[id] || []);
                    kids.forEach((kidId) => {
                        const kn = nodeMap[kidId];
                        if (!kn || kn._lv > maxLevels) return;
                        (bucket[kn._lv] = bucket[kn._lv] || []).push(kn);
                        collectSubtreeByLevel([kidId], bucket);
                    });
                });
            };

            const finalNodes = [];
            const finalEdges = [];
            const edgeMetaMap = {};
            rawEdges.forEach((e) => {
                edgeMetaMap[`${e.source}->${e.target}`] = e;
            });

            // 2. 自顶向下构建展示树（只缩略同父级兄弟，且每个 "..." 级联生成下游汇聚子节点）
            const traversedSet = new Set();
            const traverse = (nodeId) => {
                if (traversedSet.has(nodeId)) return;
                traversedSet.add(nodeId);
                const cur = nodeMap[nodeId];
                if (!cur || cur._lv > maxLevels) return;

                const childLv = cur._lv + 1;
                if (childLv > maxLevels) {
                    cur._displayChildren = [];
                    return;
                }

                const rawKids = sortByOrder(childrenOf[nodeId] || []);
                const limit = maxByLevel[childLv];
                const needCollapse = typeof limit === "number" && limit > 0 && rawKids.length > limit;

                if (!needCollapse) {
                    cur._displayChildren = rawKids;
                    rawKids.forEach((kidId) => {
                        const origEdge = edgeMetaMap[`${nodeId}->${kidId}`] || {};
                        finalEdges.push({
                            source: nodeId,
                            target: kidId,
                            labelTop: origEdge.labelTop || "",
                            labelBottom: origEdge.labelBottom || ""
                        });
                        traverse(kidId);
                    });
                } else {
                    // 保留前 limit 个真实兄弟 + 1 个 "..." 节点
                    const keptIds = rawKids.slice(0, limit);
                    const omittedIds = rawKids.slice(limit);
                    const omittedNodes = omittedIds.map((id) => nodeMap[id]);

                    const ellipsisId = `__ellipsis_${nodeId}_lv_${childLv}__`;
                    const ellipsisNode = {
                        id: ellipsisId,
                        _lv: childLv,
                        level: omittedNodes[0].level || `l${childLv - 1}`,
                        title: "...",
                        lines: [`其余 ${omittedNodes.length} 个单位`, "悬停查看汇总明细"],
                        dashed: true,
                        isEllipsis: true,
                        omittedNodes,
                        _displayChildren: []
                    };
                    finalNodes.push(ellipsisNode);
                    finalEdges.push({
                        source: nodeId,
                        target: ellipsisId,
                        labelTop: "合并流向",
                        labelBottom: `共 ${omittedNodes.length} 项`
                    });

                    // 收集被折叠兄弟的所有下游子孙，按层级依次各汇聚为 1 个 "..." 子节点
                    const descByLv = {};
                    collectSubtreeByLevel(omittedIds, descByLv);
                    const subLevels = Object.keys(descByLv)
                        .map(Number)
                        .filter((lv) => lv <= maxLevels)
                        .sort((a, b) => a - b);

                    let prevNode = ellipsisNode;
                    subLevels.forEach((sLv) => {
                        const subList = descByLv[sLv];
                        const subId = `__ellipsis_${nodeId}_lv_${sLv}__`;
                        const subEllipsisNode = {
                            id: subId,
                            _lv: sLv,
                            level: subList[0].level || `l${sLv - 1}`,
                            title: "...",
                            lines: [`汇聚 ${subList.length} 个子节点`, "悬停查看明细"],
                            dashed: true,
                            isEllipsis: true,
                            omittedNodes: subList,
                            _displayChildren: []
                        };
                        finalNodes.push(subEllipsisNode);
                        prevNode._displayChildren = [subId];
                        finalEdges.push({
                            source: prevNode.id,
                            target: subId,
                            labelTop: "汇聚流向",
                            labelBottom: `共 ${subList.length} 项`
                        });
                        prevNode = subEllipsisNode;
                    });

                    cur._displayChildren = [...keptIds, ellipsisId];
                    keptIds.forEach((kidId) => {
                        const origEdge = edgeMetaMap[`${nodeId}->${kidId}`] || {};
                        finalEdges.push({
                            source: nodeId,
                            target: kidId,
                            labelTop: origEdge.labelTop || "",
                            labelBottom: origEdge.labelBottom || ""
                        });
                        traverse(kidId);
                    });
                }
            };

            rootNodes.forEach((r) => {
                finalNodes.push(r);
                traverse(r.id);
            });
            // 补入所有保留下来的真实非根节点
            const addedSet = new Set(finalNodes.map((n) => n.id));
            Object.keys(nodeMap).forEach((id) => {
                if (!addedSet.has(id) && finalEdges.some((e) => e.target === id)) {
                    finalNodes.push(nodeMap[id]);
                    addedSet.add(id);
                }
            });

            const allMap = {};
            finalNodes.forEach((n) => {
                allMap[n.id] = n;
            });

            // 3. 自底向上（Post-order）动态计算每张卡片的垂直中心坐标 _y（父节点居中对齐子节点）
            let leafCursor = 0;
            const visited = new Set();
            const assignY = (id) => {
                const node = allMap[id];
                if (!node || visited.has(id)) return node ? node._y : 0;
                visited.add(id);

                const kids = (node._displayChildren || []).filter((cid) => allMap[cid]);
                if (!kids.length) {
                    node._y = leafCursor * rowStride + rowStride / 2;
                    leafCursor += 1;
                } else {
                    const ys = kids.map((cid) => assignY(cid));
                    node._y = (Math.min(...ys) + Math.max(...ys)) / 2;
                }
                return node._y;
            };

            rootNodes.forEach((r) => assignY(r.id));

            // 4. 补齐最长 6 级列宽基准，返回最终节点与连线
            const actualMaxLv = finalNodes.reduce((m, n) => Math.max(m, n._lv), 1);
            const totalHeight = Math.max(rowStride, leafCursor * rowStride);

            return {
                displayNodes: finalNodes,
                displayEdges: finalEdges,
                actualMaxLv,
                totalHeight
            };
        },

        // 辅助方法 B：Tooltip 内容格式化
        formatFlowTooltip(params) {
            const raw = params.data && params.data.raw;
            if (!raw || raw.source) return "";

            if (raw.isEllipsis && Array.isArray(raw.omittedNodes)) {
                const MAX_SHOW = 6;
                const showList = raw.omittedNodes.slice(0, MAX_SHOW);
                const remain = raw.omittedNodes.length - showList.length;

                const itemsHtml = showList
                    .map((item) => {
                        const info = (item.lines || []).join(" ｜ ");
                        return `<div style="padding:3px 0;border-bottom:1px dashed rgba(255,255,255,0.18);">
                            <span style="color:#ffd98a;font-weight:bold;">${item.title}</span>
                            ${info ? `<span style="color:#e5e7eb;margin-left:6px;font-size:11px;">${info}</span>` : ""}
                        </div>`;
                    })
                    .join("");

                const moreHtml =
                    remain > 0
                        ? `<div style="padding-top:4px;color:rgba(255,255,255,0.75);font-size:11px;">...其余 ${remain} 个节点已省略</div>`
                        : "";

                return [
                    `<div style="font-weight:bold;margin-bottom:5px;color:#ffd98a;">已合并节点明细（共 ${raw.omittedNodes.length} 个）</div>`,
                    `<div>${itemsHtml}${moreHtml}</div>`
                ].join("");
            }

            const hint =
                raw.warnKey || raw.detailKey
                    ? '<div style="color:#ffd98a;margin-top:4px;">点击查看明细 / 预警详情</div>'
                    : "";
            return [
                `<div style="font-weight:bold;margin-bottom:3px;">${raw.title}</div>`,
                ...(raw.lines || []).map((l) => `<div>${l}</div>`),
                hint
            ].join("");
        },

        getUsageColor(idx) {
            return USAGE_COLORS[idx % USAGE_COLORS.length];
        },
        handleResize() {
            if (this.flowChart) {
                this.flowChart.resize();
                this.renderFlowChart();
            }
            if (this.trendChart) this.trendChart.resize();
        },
        tableRowClassName({ row }) {
            return row.isSum ? 'sum-row' : '';
        },
        async loadData() {
            this.loading = true;
            try {
                const res = await fetchProjectFundData({
                    projectId: this.projectId,
                    mockMode: this.mockMode
                });
                this.projectName = res.projectName || '';
                this.nodes = res.nodes || [];
                this.edges = res.edges || [];
                this.flowTable = res.flowTable || [];
                this.warnings = res.warnings || { total: 0, contractorPending: [], ownerHandled: [] };
                this.execution = res.execution || this.execution;
                this.contractorUsage = res.contractorUsage || [];
                this.subcontractorUsage = res.subcontractorUsage || [];
                this.monthlyTrend = res.monthlyTrend || [];
                this.nodeDetails = res.nodeDetails || {};

                this.$nextTick(() => {
                    this.renderFlowChart();
                    this.renderTrendChart();
                });
            } catch (e) {
                this.$message.error('加载项目资金链数据失败');
                this.nodes = [];
            } finally {
                this.loading = false;
            }
        },

                // 1. ECharts 资金流向树状图（固定最大6级 · 横向自适应宽与字号 · 仅右侧竖向滚动条）
        renderFlowChart() {
            if (!this.nodes || !this.nodes.length || !this.$refs.flowChartEl) {
                if (this.flowChart) {
                    this.flowChart.dispose();
                    this.flowChart = null;
                }
                return;
            }

            if (!this.flowChart) {
                this.flowChart = echarts.init(this.$refs.flowChartEl);
                this.flowChart.on("click", (params) => {
                    const d = params.data && params.data.raw;
                    if (!d || d.isEllipsis) return;
                    const targetName = params.event && params.event.target && params.event.target.name;
                    if (targetName === "detailBadge" && d.detailKey) {
                        this.openNodeDetail(d.detailKey);
                        return;
                    }
                    if (d.warnKey) {
                        this.openWarnByKey(d.warnKey);
                    } else if (d.detailKey) {
                        this.openNodeDetail(d.detailKey);
                    }
                });
            }

            const cfg = FLOW_CHART_CONFIG;
            const { displayNodes, displayEdges, actualMaxLv, totalHeight } = this.buildCollapsedFlowData();

            const rowStride = (cfg.nodeHeight || 76) + (cfg.rowGapY || 18);
            const viewHeight = (cfg.visibleRows || 3.2) * rowStride;
            const needScroll = totalHeight > viewHeight + 4;
            const maxColLv = Math.max(actualMaxLv, cfg.maxLevels || 6);

            const nodeMap = {};
            displayNodes.forEach((n) => {
                nodeMap[n.id] = n;
            });

            // 根据单列槽位宽动态缩放卡片宽度与内部字号
            const getBoxMetrics = (api) => {
                const slotW = api.size([1, 0])[0];
                const boxW = Math.max(
                    cfg.nodeMinWidth,
                    Math.min(cfg.nodeMaxWidth, slotW * (cfg.nodeWidthRatio || 0.62))
                );
                const scale = Math.max(0.76, Math.min(1, boxW / 138));
                return { boxW, scale };
            };

            const option = {
                animationDuration: 300,
                tooltip: {
                    trigger: "item",
                    confine: true,
                    backgroundColor: "rgba(31, 70, 52, 0.96)",
                    borderColor: "#1f4634",
                    textStyle: { color: "#fff", fontSize: 12 },
                    formatter: this.formatFlowTooltip
                },
                grid: { left: 10, right: needScroll ? 24 : 10, top: 8, bottom: 26 },
                // X 轴固定按 1 ~ 6 级自适应铺满整幅容器宽度（绝不出现横向滚动条）
                xAxis: { type: "value", min: 0.58, max: maxColLv + 0.42, show: false },
                // Y 轴采用动态子树总高度，超出 visibleRows 时开启右侧竖向滚动条
                yAxis: {
                    type: "value",
                    min: 0,
                    max: Math.max(viewHeight, totalHeight),
                    inverse: true,
                    show: false
                },
                dataZoom: needScroll
                    ? [
                        {
                            type: "slider",
                            yAxisIndex: 0,
                            right: 4,
                            top: 10,
                            bottom: 26,
                            width: 10,
                            startValue: 0,
                            endValue: viewHeight,
                            zoomLock: true,
                            showDetail: false,
                            brushSelect: false,
                            filterMode: "none",
                            borderColor: "#dde5e0",
                            fillerColor: "rgba(45, 90, 67, 0.35)"
                        },
                        {
                            type: "inside",
                            yAxisIndex: 0,
                            zoomOnMouseWheel: false,
                            moveOnMouseWheel: true,
                            filterMode: "none"
                        }
                    ]
                    : [],
                graphic: [
                    {
                        type: "text",
                        left: 14,
                        bottom: 5,
                        style: {
                            text: "已拨付 ＝ 建设单位支付给施工单位（总包）＝ 726.26 万元；累计支付 ＝ 施工单位向下游支付 ＝ 1017.13 万元；两者差额 290.87 万元为施工单位垫款。",
                            fill: "#6f7d76",
                            font: '10.5px "Microsoft YaHei", sans-serif'
                        }
                    }
                ],
                series: [
                    this.buildFlowEdgeSeries(displayEdges, nodeMap, getBoxMetrics),
                    this.buildFlowNodeSeries(displayNodes, getBoxMetrics)
                ]
            };
            this.flowChart.setOption(option, true);
        },

        // 辅助方法 C：构建连线系列（坐标绑定 _lv 与动态 _y）
        buildFlowEdgeSeries(displayEdges, nodeMap, getBoxMetrics) {
            const edgeSeriesData = displayEdges.map((e, idx) => ({ value: [idx, 0], raw: e }));
            return {
                type: "custom",
                coordinateSystem: "cartesian2d",
                silent: true,
                clip: true,
                z: 1,
                renderItem: (params, api) => {
                    const e = edgeSeriesData[params.dataIndex].raw;
                    const src = nodeMap[e.source];
                    const tgt = nodeMap[e.target];
                    if (!src || !tgt) return null;

                    const p1 = api.coord([src._lv, src._y]);
                    const p2 = api.coord([tgt._lv, tgt._y]);
                    const { boxW, scale } = getBoxMetrics(api);

                    const x1 = p1[0] + boxW / 2;
                    const y1 = p1[1];
                    const x2 = p2[0] - boxW / 2 - 2;
                    const y2 = p2[1];
                    const mx = (x1 + x2) / 2;
                    const my = (y1 + y2) / 2;
                    const cpOffset = Math.max(16, (x2 - x1) * 0.42);
                    const edgeFs = Math.max(8, Number((9.2 * scale).toFixed(1)));

                    return {
                        type: "group",
                        children: [
                            {
                                type: "bezierCurve",
                                shape: { x1, y1, x2: x2 - 4, y2, cpx1: x1 + cpOffset, cpy1: y1, cpx2: x2 - cpOffset, cpy2: y2 },
                                style: { stroke: "#a9cbb8", lineWidth: 1.8, fill: "none" }
                            },
                            {
                                type: "polygon",
                                shape: { points: [[x2, y2], [x2 - 6, y2 - 3.5], [x2 - 6, y2 + 3.5]] },
                                style: { fill: "#a8c3b4" }
                            },
                            {
                                type: "text",
                                style: {
                                    text: e.labelTop,
                                    x: mx,
                                    y: my - 12 * scale,
                                    textAlign: "center",
                                    fill: "#8a9a90",
                                    font: `${edgeFs}px "Microsoft YaHei", sans-serif`
                                }
                            },
                            {
                                type: "text",
                                style: {
                                    text: e.labelBottom,
                                    x: mx,
                                    y: my - 1,
                                    textAlign: "center",
                                    fill: "#1f7a46",
                                    font: `bold ${edgeFs}px "Microsoft YaHei", sans-serif`
                                }
                            }
                        ]
                    };
                },
                data: edgeSeriesData
            };
        },

            // 构建单张卡片内部的文字行与角标元素
    buildNodeInnerChildren(n, center, x, y, boxW, boxH, scale, sty) {
      const cx = center[0];
      const rows = Array.isArray(n.lines) ? n.lines : [];
      const totalLines = 1 + rows.length;
      const padY = 8;
      const lineStep = (boxH - padY * 2) / totalLines;

      const titleFs = Number(((n.isEllipsis ? 14 : 11) * scale).toFixed(1));
      const lineFs = Math.max(8, Number((9.4 * scale).toFixed(1)));
      const amtFs = Math.max(8.5, Number((10 * scale).toFixed(1)));

      const badgeW = Math.round(30 * scale);
      const titleX = cx - (n.detailKey ? badgeW * 0.36 : 0);
      const maxTitleChars = Math.max(4, Math.floor((boxW - (n.detailKey ? badgeW + 10 : 12)) / titleFs));
      const rawTitle = String(n.title || '');
      const displayTitle =
        !n.isEllipsis && rawTitle.length > maxTitleChars
          ? rawTitle.slice(0, maxTitleChars) + '…'
          : rawTitle;

      const children = [
        {
          type: 'text',
          style: {
            text: displayTitle,
            x: titleX,
            y: y + padY + lineStep * 0.55,
            textAlign: 'center',
            fill: sty.title,
            font: `bold ${titleFs}px "Microsoft YaHei", sans-serif`
          }
        }
      ];

      rows.forEach((txt, rIdx) => {
        const isLast = rIdx === rows.length - 1;
        children.push({
          type: 'text',
          style: {
            text: txt,
            x: cx,
            y: y + padY + lineStep * (rIdx + 1.55),
            textAlign: 'center',
            fill: isLast && !n.isEllipsis ? sty.amt : sty.sub,
            font:
              isLast && !n.isEllipsis
                ? `bold ${amtFs}px "Microsoft YaHei", sans-serif`
                : `${lineFs}px "Microsoft YaHei", sans-serif`
          }
        });
      });

      if (n.detailKey) {
        const bh = 14;
        const bx = x + boxW - badgeW - 5;
        const by = y + 4;
        const badgeFs = Math.max(8, Number((8.5 * scale).toFixed(1)));
        children.push(
          {
            type: 'rect',
            name: 'detailBadge',
            shape: { x: bx, y: by, width: badgeW, height: bh, r: 7 },
            style: { fill: '#2d5a43', stroke: '#ffffff', lineWidth: 0.8 }
          },
          {
            type: 'text',
            name: 'detailBadge',
            style: {
              text: '详情›',
              x: bx + badgeW / 2,
              y: by + 10.5,
              textAlign: 'center',
              fill: '#ffffff',
              font: `bold ${badgeFs}px "Microsoft YaHei", sans-serif`
            }
          }
        );
      }

      if (n.warnCount) {
        const cxBadge = x + boxW + 4;
        const cyBadge = y + 4;
        children.push(
          {
            type: 'circle',
            shape: { cx: cxBadge, cy: cyBadge, r: 9.5 },
            style: { fill: '#c0503d', stroke: '#ffffff', lineWidth: 1.5 }
          },
          {
            type: 'text',
            style: {
              text: String(n.warnCount),
              x: cxBadge,
              y: cyBadge + 3.2,
              textAlign: 'center',
              fill: '#ffffff',
              font: 'bold 9.5px "Microsoft YaHei", sans-serif'
            }
          }
        );
      }

      return children;
    },

        // 构建单张节点卡片的完整图形组
    createFlowNodeGraphic(n, center, boxW, scale) {
      const cfg = FLOW_CHART_CONFIG;
      const LEVEL_STYLE = {
        root: { fill: '#2d5a43', stroke: '#1f4634', sw: 1.4, title: '#ffffff', sub: 'rgba(255,255,255,0.85)', amt: '#ffd98a' },
        l1: { fill: '#d7ecdf', stroke: '#8fbfa3', sw: 1.3, title: '#1f4634', sub: '#5f7d6c', amt: '#1f7a46' },
        l2: { fill: '#e6f3ea', stroke: '#8fbfa3', sw: 1.3, title: '#1f4634', sub: '#5f7d6c', amt: '#1f7a46' },
        l3: { fill: '#eaf5ee', stroke: '#a3c8b2', sw: 1.2, title: '#1f4634', sub: '#5f7d6c', amt: '#1f7a46' },
        l4: { fill: '#f3faf5', stroke: '#b7d4c2', sw: 1.2, title: '#1f4634', sub: '#6f7d76', amt: '#1f7a46' },
        l5: { fill: '#f3faf5', stroke: '#b7d4c2', sw: 1.2, title: '#1f4634', sub: '#6f7d76', amt: '#1f7a46' }
      };

      const boxH = cfg.nodeHeight || 76;
      const x = center[0] - boxW / 2;
      const y = center[1] - boxH / 2;
      const fallbackKey = `l${Math.min(5, Math.max(1, (n._lv || 2) - 1))}`;
      const sty = LEVEL_STYLE[n.level] || LEVEL_STYLE[fallbackKey] || LEVEL_STYLE.l2;
      const isAlert = Boolean(n.isAlert);

      const rectShape = {
        type: 'rect',
        shape: { x, y, width: boxW, height: boxH, r: cfg.nodeRadius },
        style: {
          fill: n.isEllipsis ? '#f7faf8' : isAlert ? '#fdf0ec' : sty.fill,
          stroke: isAlert ? '#a8501f' : sty.stroke,
          lineWidth: isAlert ? 2 : sty.sw,
          lineDash: n.dashed ? [5, 4] : null,
          shadowBlur: 4,
          shadowOffsetY: 1.5,
          shadowColor: 'rgba(31, 70, 52, 0.1)'
        },
        emphasis: { style: { lineWidth: 2.5 } }
      };

      const innerChildren = this.buildNodeInnerChildren(n, center, x, y, boxW, boxH, scale, sty);
      return {
        type: 'group',
        children: [rectShape, ...innerChildren]
      };
    },
    // 构建节点卡片系列
    buildFlowNodeSeries(displayNodes, getBoxMetrics) {
      const nodeSeriesData = displayNodes.map((n) => ({
        value: [n._lv, n._y],
        raw: n
      }));

      return {
        type: 'custom',
        coordinateSystem: 'cartesian2d',
        clip: true,
        z: 2,
        renderItem: (params, api) => {
          const item = nodeSeriesData[params.dataIndex];
          if (!item || !item.raw) return null;
          const n = item.raw;
          const center = api.coord([n._lv, n._y]);
          const { boxW, scale } = getBoxMetrics(api);
          return this.createFlowNodeGraphic(n, center, boxW, scale);
        },
        data: nodeSeriesData
      };
    },


        // 2. ECharts 月度支付趋势双柱图
        renderTrendChart() {
            if (!this.monthlyTrend || !this.monthlyTrend.length || !this.$refs.trendChartEl) {
                if (this.trendChart) {
                    this.trendChart.dispose();
                    this.trendChart = null;
                }
                return;
            }

            if (!this.trendChart) {
                this.trendChart = echarts.init(this.$refs.trendChartEl);
            }

            const months = this.monthlyTrend.map((d) => d.month);
            const wageData = this.monthlyTrend.map((d) => Number(d.wage || 0));
            const projData = this.monthlyTrend.map((d) => Number(d.project || 0));
            const needScroll = months.length > 8;

            const option = {
                animationDuration: 350,
                tooltip: {
                    trigger: 'axis',
                    axisPointer: { type: 'shadow' },
                    backgroundColor: 'rgba(31, 70, 52, 0.95)',
                    borderColor: '#1f4634',
                    textStyle: { color: '#fff', fontSize: 12 },
                    formatter: (params) => {
                        if (!params || !params.length) return '';
                        const idx = params[0].dataIndex;
                        const d = this.monthlyTrend[idx];
                        const total = (Number(d.wage) + Number(d.project)).toFixed(2);
                        return [
                            `<div style="font-weight:bold;margin-bottom:4px;">${d.month} 支付明细</div>`,
                            `<div>农民工工资专户：<b>${Number(d.wage).toFixed(2)} 万元</b></div>`,
                            `<div>工程资金专户：<b>${Number(d.project).toFixed(2)} 万元</b></div>`,
                            `<div style="border-top:1px dashed rgba(255,255,255,0.3);margin-top:4px;padding-top:4px;">当月合计：<b>${total} 万元</b></div>`
                        ].join('');
                    }
                },
                legend: {
                    right: 10,
                    top: 4,
                    itemWidth: 11,
                    itemHeight: 11,
                    textStyle: { color: '#6f7d76', fontSize: 11 }
                },
                grid: {
                    left: 44,
                    right: 14,
                    top: 34,
                    bottom: needScroll ? 54 : 38
                },
                dataZoom: needScroll
                    ? [
                        {
                            type: 'slider',
                            xAxisIndex: 0,
                            bottom: 4,
                            height: 12,
                            startValue: 0,
                            endValue: 7,
                            zoomLock: true,
                            showDetail: false,
                            brushSelect: false,
                            borderColor: '#dde5e0',
                            fillerColor: 'rgba(45, 90, 67, 0.25)'
                        }
                    ]
                    : [],
                xAxis: {
                    type: 'category',
                    data: months,
                    axisLine: { lineStyle: { color: '#dde5e0' } },
                    axisTick: { show: false },
                    axisLabel: {
                        color: '#6f7d76',
                        fontSize: 11,
                        lineHeight: 14,
                        formatter: (val, idx) => {
                            const d = this.monthlyTrend[idx];
                            if (!d) return val;
                            const sum = (Number(d.wage) + Number(d.project)).toFixed(2);
                            return `${val}\n{sum|合 ${sum}}`;
                        },
                        rich: {
                            sum: { color: '#9db3a7', fontSize: 9.5 }
                        }
                    }
                },
                yAxis: {
                    type: 'value',
                    axisLine: { show: false },
                    axisTick: { show: false },
                    axisLabel: { color: '#9db3a7', fontSize: 10.5 },
                    splitLine: { lineStyle: { color: '#eef3ef' } }
                },
                series: [
                    {
                        name: '农民工工资',
                        type: 'bar',
                        barMaxWidth: 20,
                        barGap: '20%',
                        itemStyle: { color: '#98bfa4', borderRadius: [3, 3, 0, 0] },
                        label: {
                            show: true,
                            position: 'top',
                            fontSize: 9.5,
                            fontWeight: 'bold',
                            color: '#1f7a46',
                            formatter: (p) => Number(p.value).toFixed(1)
                        },
                        data: wageData
                    },
                    {
                        name: '工程款',
                        type: 'bar',
                        barMaxWidth: 20,
                        itemStyle: { color: '#2b4738', borderRadius: [3, 3, 0, 0] },
                        label: {
                            show: true,
                            position: 'top',
                            fontSize: 9.5,
                            fontWeight: 'bold',
                            color: '#5f7d6c',
                            formatter: (p) => Number(p.value).toFixed(1)
                        },
                        data: projData
                    }
                ]
            };

            this.trendChart.setOption(option, true);
        },

        // 将二维数组转换为 el-table 所需对象行
        buildTableRows(rows, summaryRow) {
            const list = (rows || []).map((r) => {
                const obj = { isSum: false };
                r.forEach((cell, idx) => {
                    obj[`col_${idx}`] = cell;
                });
                return obj;
            });
            if (summaryRow && summaryRow.length) {
                const sumObj = { isSum: true };
                summaryRow.forEach((cell, idx) => {
                    sumObj[`col_${idx}`] = cell;
                });
                list.push(sumObj);
            }
            return list;
        },

        // 点击节点「详情›」徽章
        openNodeDetail(key) {
            const detail = this.nodeDetails[key];
            if (!detail) return;
            this.modalMode = 'table';
            this.modalTitle = detail.title;
            this.modalSub = detail.subtitle || '';
            this.modalNote = detail.note || '';
            this.modalTableCols = detail.columns || [];
            this.modalTableData = this.buildTableRows(detail.rows, detail.summary);
            this.dialogVisible = true;
        },

        // 点击节点触发预警明细
        openWarnByKey(warnKey) {
            if (warnKey === 'subwarn') {
                const detail = this.nodeDetails.subwarn;
                if (!detail) return;
                this.modalMode = 'table';
                this.modalTitle = detail.title;
                this.modalSub = detail.subtitle || '';
                this.modalNote = detail.note || '';
                this.modalTableCols = [];
                this.modalTableData = [];
                this.dialogVisible = true;
                return;
            }

            if (warnKey === 'lotwarn') {
                this.modalMode = 'warn';
                this.modalTitle = `预警详情（${this.projectId} 标段 · 建设单位）`;
                this.modalSub = `建设单位已处理预警 ${this.warnings.ownerHandled.length} 条 ｜ 当前无待处理预警`;
                this.modalNote = '';
                this.modalWarnGroups = [
                    { groupTitle: '建设单位已处理', items: this.warnings.ownerHandled }
                ];
                this.dialogVisible = true;
                return;
            }

            this.openWarnSummaryModal();
        },

        // 顶部「预警汇总」按钮
        openWarnSummaryModal() {
            const pending = this.warnings.contractorPending || [];
            const handled = this.warnings.ownerHandled || [];
            this.modalMode = 'warn';
            this.modalTitle = `项目预警汇总（${this.projectName || this.projectId}）`;
            this.modalSub = `累计预警 ${this.warnings.total} 条 ｜ 待施工单位反馈 ${pending.length} 条 ｜ 建设单位已处理 ${handled.length} 条`;
            this.modalNote = '';
            this.modalWarnGroups = [
                { groupTitle: '待施工单位反馈', items: pending },
                { groupTitle: '建设单位已处理', items: handled }
            ];
            this.dialogVisible = true;
        },

        // 顶部「详情」按钮：资金流向层级明细表
        openFlowTableModal() {
            this.modalMode = 'table';
            this.modalTitle = '资金流向明细';
            this.modalSub = `${this.projectName} · 单位：万元`;
            this.modalNote =
                '已拨付为建设单位支付给施工单位（总包）的金额＝726.26 万元；累计支付为施工单位向下游实际支付的金额＝1,017.13 万元，两者不必相等、差额 290.87 万元为施工单位垫款。';
            this.modalTableCols = ['层级', '合同额', '已拨付', '累计支付', '拨付率/支付率'];
            const rawRows = (this.flowTable || []).map((r) => [r.levelName, r.contract, r.paid, r.spent, r.rate]);
            this.modalTableData = this.buildTableRows(rawRows, ['合计', '1,940.90', '991.26', '1,017.13', '51.07%']);
            this.dialogVisible = true;
        },

        // 总包/分包资金用途分布「详情」
        openUsageModal(type) {
            const isContractor = type === 'contractor';
            const list = isContractor ? this.contractorUsage : this.subcontractorUsage;
            const sumQuota = list.reduce((a, d) => a + Number(d.quota || 0), 0);
            const sumPaid = list.reduce((a, d) => a + Number(d.paid || 0), 0);

            this.modalMode = 'table';
            this.modalTitle = isContractor ? '总包资金用途分布明细' : '分包资金用途分布明细';
            this.modalSub = isContractor
                ? `限制额度合计 ${sumQuota.toFixed(2)} 万元 · 已使用额度合计 ${sumPaid.toFixed(2)} 万元（已使用比例 ${sumQuota > 0 ? ((sumPaid / sumQuota) * 100).toFixed(1) + '%' : '—'}）｜ 单位：万元`
                : '本项目暂无分包合同（专业分包费限额 0 万元），各用途限制额度与已使用额度均为 0 ｜ 单位：万元';
            this.modalNote = '';
            this.modalTableCols = ['资金用途', '限制额度（万元）', '已使用额度（万元）', '已使用比例', '占总使用额度比例'];

            const rows = list.map((d) => [
                d.name,
                Number(d.quota).toFixed(2),
                Number(d.paid).toFixed(2),
                d.quota > 0 ? `${((d.paid / d.quota) * 100).toFixed(1)}%` : '—',
                sumPaid > 0 ? `${((d.paid / sumPaid) * 100).toFixed(1)}%` : '—'
            ]);
            const summary = [
                '合计',
                sumQuota.toFixed(2),
                sumPaid.toFixed(2),
                sumQuota > 0 ? `${((sumPaid / sumQuota) * 100).toFixed(1)}%` : '—',
                sumPaid > 0 ? '100.0%' : '—'
            ];
            this.modalTableData = this.buildTableRows(rows, summary);
            this.dialogVisible = true;
        }
    }
};
</script>

<style lang="less" scoped>
.project-fund-page {
  width: 100%;
  height: calc(100vh - 54px);
  min-height: 660px;
  padding: 12px 16px;
  box-sizing: border-box;
  background: #edf1ef;
  color: #3a3a3a;
  font-size: 13px;

  /* 左右双栏主网格：左列 1.28fr，右列 1fr */
  .dashboard-main-grid {
    display: grid;
    grid-template-columns: 1.28fr 1fr;
    gap: 12px;
    width: 100%;
    height: 100%;
  }

  /* 左侧列：上流向(1.32fr) + 下用途分布(1fr) */
  .left-column {
    display: grid;
    grid-template-rows: 1.32fr 1fr;
    gap: 12px;
    min-width: 0;
    min-height: 0;
  }

  /* 右侧列：上执行进度(1fr) + 下月度趋势(1.05fr) */
  .right-column {
    display: grid;
    grid-template-rows: 1fr 1.05fr;
    gap: 12px;
    min-width: 0;
    min-height: 0;
  }
}

.card {
  background: #ffffff;
  border: 1px solid #dde5e0;
  border-radius: 6px;
  padding: 12px 16px;
  box-shadow: 0 1px 3px rgba(31, 70, 52, 0.05);
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;

  h3,
  h4 {
    margin: 0;
    font-size: 14px;
    color: #1f4634;
    font-weight: bold;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;

    .note {
      font-size: 11px;
      color: #6f7d76;
      font-weight: normal;
      margin-left: 4px;
    }
  }
}

.head-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.legend {
  display: flex;
  gap: 10px;
  font-size: 11px;
  color: #6f7d76;
  align-items: center;

  i {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 4px;
    border-radius: 2px;
    vertical-align: -1px;
  }
}

.btn-detail {
  font-size: 12px;
  color: #4b5563;
  background: #f3f4f6;
  border: 1px solid #e5e7eb;
  border-radius: 4px;
  padding: 2px 10px;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s;

  &:hover {
    background: #2d5a43;
    border-color: #2d5a43;
    color: #ffffff;
  }
}

/* 1. 左上：资金流向图表容器 */
.flow-echarts-box {
  flex: 1;
  min-height: 0;
  width: 100%;
  margin-top: 8px;
  background: #f5f7f6;
  border-radius: 6px;
}

/* 2. 左下：总包 & 分包资金用途分布双卡片 */
.usage-bottom-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  min-width: 0;
  min-height: 0;

  .usage-card {
    .usage-total-line {
      font-size: 13px;
      color: #374151;
      margin-top: 8px;
      flex-shrink: 0;

      b {
        color: #1f2937;
        font-weight: 600;
      }
    }

    .usage-body {
      flex: 1;
      min-height: 0;
      display: flex;
      align-items: center;
      gap: 12px;
      margin-top: 4px;
    }

    .usage-legend-list {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 12px;
      color: #4b5563;

      .usage-legend-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;

        .u-name {
          flex: 1.3;
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          color: #374151;
        }

        .u-dot {
          display: inline-block;
          width: 9px;
          height: 9px;
          border-radius: 2px;
          margin-right: 6px;
          vertical-align: middle;
        }

        .u-pct {
          width: 42px;
          text-align: right;
          color: #6b7280;
          flex-shrink: 0;
        }

        .u-val {
          width: 72px;
          text-align: right;
          color: #1f2937;
          font-weight: 500;
          flex-shrink: 0;
        }
      }

      .empty-usage-tip {
        color: #9db3a7;
        font-size: 12px;
      }
    }
  }
}

/* 3. 右上：资金执行进度 */
.exec-card {
  .exec-tab-bar {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    margin-top: 10px;
    flex-shrink: 0;

    .exec-tab-btn {
      padding: 4px 16px;
      font-size: 12px;
      border-radius: 14px;
      background: #f3f4f6;
      color: #4b5563;
      cursor: pointer;
      transition: all 0.2s;

      &:hover {
        color: #1f4634;
      }

      &.is-active {
        background: #2b4738;
        color: #ffffff;
        font-weight: 500;
      }
    }
  }

  .section-note {
    font-size: 11.5px;
    color: #6f7d76;
    margin-top: 8px;
    line-height: 1.5;
    text-align: center;
    flex-shrink: 0;

    b {
      color: #2d5a43;
    }
  }

  .donut-row {
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: space-around;
    gap: 12px;
    margin-top: 6px;

    .donut-item {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;

      .d-title {
        font-size: 12.5px;
        color: #1f4634;
        font-weight: bold;
        margin-top: 6px;
      }

      .d-meta {
        font-size: 11px;
        color: #6f7d76;
        line-height: 1.55;
        margin-top: 3px;

        b {
          color: #374151;
        }
      }
    }
  }
}

/* 4. 右下：月度支付趋势 */
.trend-card {
  .trend-caption {
    font-size: 12px;
    color: #4b5563;

    b {
      color: #1f2937;
    }
  }

  .trend-echarts-box {
    flex: 1;
    min-height: 0;
    width: 100%;
    margin-top: 4px;
  }
}

/* 弹窗样式 */
.dialog-header {
  .d-title {
    font-size: 16px;
    font-weight: bold;
    color: #1f4634;
  }

  .d-sub {
    font-size: 12px;
    color: #6f7d76;
    margin-top: 4px;
  }
}

.modal-note-box {
  font-size: 12px;
  color: #6f7d76;
  margin-bottom: 12px;
  line-height: 1.7;
  background: #f7faf8;
  padding: 8px 12px;
  border-radius: 5px;
  border: 1px solid #dde5e0;
}

.warn-group {
  margin-bottom: 12px;

  .w-group-title {
    font-size: 12.5px;
    font-weight: bold;
    color: #1f4634;
    margin-bottom: 6px;
  }

  .warn-item {
    display: flex;
    align-items: center;
    gap: 10px;
    border: 1px solid #dde5e0;
    border-radius: 5px;
    padding: 8px 12px;
    margin-bottom: 7px;
    background: #fff;
    flex-wrap: wrap;

    .w-tag {
      flex: 0 0 48px;
      text-align: center;
      font-size: 10.5px;
      font-weight: bold;
      border-radius: 9px;
      padding: 2px 0;
      background: #fdecea;
      color: #c0503d;

      &.done {
        background: #e8f3ec;
        color: #2d5a43;
      }
    }

    .w-name {
      flex: 1;
      font-size: 13px;
      color: #1f4634;
      font-weight: bold;
      min-width: 180px;
    }

    .w-meta {
      font-size: 11px;
      color: #6f7d76;
    }
  }
}

.dialog-footer {
  text-align: center;

  .btn-close-modal {
    background: #2d5a43;
    color: #fff;
    border: none;
    padding: 6px 20px;
    letter-spacing: 2px;

    &:hover {
      background: #1f4634;
      color: #fff;
    }
  }
}

::v-deep .cockpit-table th {
  background: #e8f0eb !important;
  color: #1f4634 !important;
  font-weight: bold;
}

::v-deep .cockpit-table .sum-row td {
  background: #f7faf8 !important;
  font-weight: bold;
  color: #2d5a43;
}

@media (max-width: 1280px) {
  .project-fund-page {
    height: auto;

    .dashboard-main-grid {
      grid-template-columns: 1fr;
    }

    .left-column,
    .right-column {
      grid-template-rows: auto;
    }

    .flow-echarts-box {
      height: 360px;
    }

    .trend-echarts-box {
      height: 280px;
    }
  }
}
</style>
