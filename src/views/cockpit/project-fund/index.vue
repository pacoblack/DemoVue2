<template>
    <div v-loading="loading" class="project-fund-page">
        <!-- 1. 资金流向情况 -->
        <div class="card">
            <div class="card-head">
                <h3>
                    资金流向情况
                    <span class="note">（项目—标段—第三方服务企业/施工单位—农民工工资专户/工程资金专户—农民工/材料商/分包单位—材料商）</span>
                </h3>
                <div class="head-right">
                    <div class="legend">
                        <span><i style="background:#2d5a43"></i>资金正常</span>
                        <span><i style="background:#a8501f"></i>存在预警</span>
                    </div>
                    <button type="button" class="btn-detail" @click="openWarnSummaryModal">预警汇总 ▸</button>
                    <button type="button" class="btn-detail" @click="openFlowTableModal">详情 ▸</button>
                </div>
            </div>

            <empty-state v-if="!loading && (!nodes || !nodes.length)" text="当前项目暂无资金流向数据" sub-text="可切换项目或检查监管账户流水对接状态"
                height="360px" :show-retry="true" @retry="loadData" />
            <div v-else ref="flowChartEl" class="flow-echarts-box"></div>
        </div>

        <!-- 2. 资金执行进度 -->
        <div class="card" style="margin-top: 12px;">
            <div class="card-head">
                <h3>
                    资金执行进度
                    <span class="note">（施工单位（总包）/ 分包单位 ｜ 执行状态分档口径同全局偏差波段）</span>
                </h3>
                <div class="legend">
                    <span><i style="background:#3b6ea5"></i>超前</span>
                    <span><i style="background:#2d9d5f"></i>正常</span>
                    <span><i style="background:#d9a34a"></i>滞后</span>
                    <span><i style="background:#a8501f"></i>严重滞后</span>
                </div>
            </div>

            <empty-state v-if="!loading && (!nodes || !nodes.length)" text="暂无资金执行进度数据" height="260px" />
            <template v-else>
                <!-- 上排：总包/分包环形进度 | 月度支付趋势双柱图 -->
                <div class="exec-top-grid">
                    <div class="prog-panel">
                        <div class="sub-sec-title">施工单位（总包）资金执行进度</div>
                        <div class="donut-row">
                            <div class="donut-item">
                                <div class="d-title">资金拨付进度</div>
                                <ring-progress-chart mode="gauge" size="104px" :percent="contractorPayProg"
                                    :color="contractorBand.color" />
                                <div class="d-meta">
                                    拨付 <b>{{ execution.contractor.paid.toFixed(2) }}</b> ÷ 合同 <b>{{
                                        execution.contractor.contract.toFixed(2) }}</b> 万元<br>
                                    合同进度 <b>{{ execution.contractProgress.toFixed(1) }}%</b> ｜ 拨付进度偏差
                                    <b>{{ contractorDev > 0 ? '+' : '' }}{{ contractorDev.toFixed(1) }}</b> pt<br>
                                    判定：<b>{{ contractorBand.label }}</b>
                                </div>
                            </div>

                            <div class="donut-item">
                                <div class="d-title">专户资金支出进度</div>
                                <ring-progress-chart mode="gauge" size="104px" :percent="contractorOutProg"
                                    color="#4a7c5d" />
                                <div class="d-meta">
                                    支出 <b>{{ execution.contractor.out.toFixed(2) }}</b> ÷ 合同 <b>{{
                                        execution.contractor.contract.toFixed(2) }}</b> 万元<br>
                                    支付进度偏差
                                    <b>{{ contractorOutDev > 0 ? '+' : '' }}{{ contractorOutDev.toFixed(1) }}</b> pt
                                </div>
                            </div>
                        </div>
                        <div class="section-note">
                            总包专户收支差额为 <b>{{ execution.contractor.gapAmt.toFixed(2) }}</b> 万元（拨付
                            {{ execution.contractor.paid.toFixed(2) }} − 支出 {{ execution.contractor.out.toFixed(2)
                            }}），收支进度差为
                            <b>{{ execution.contractor.gapRate > 0 ? '+' : '' }}{{ Number(execution.contractor.gapRate
                                || 0).toFixed(1) }}%</b>。系施工单位垫款。
                        </div>

                        <div class="sub-sec-title" style="margin-top: 14px;">分包单位资金执行进度</div>
                        <div class="donut-row">
                            <div class="donut-item">
                                <div class="d-title">分包资金拨付进度</div>
                                <ring-progress-chart mode="gauge" size="104px" :percent="subPayProg" color="#9db3a7" />
                                <div class="d-meta">
                                    拨付 <b>{{ execution.subcontractor.paid.toFixed(2) }}</b> ÷ 合同 <b>{{
                                        execution.subcontractor.contract.toFixed(2) }}</b> 万元<br>
                                    拨付进度偏差 <b>—</b>
                                </div>
                            </div>
                            <div class="donut-item">
                                <div class="d-title">分包专户资金支出进度</div>
                                <ring-progress-chart mode="gauge" size="104px" :percent="subOutProg" color="#9db3a7" />
                                <div class="d-meta">
                                    支出 <b>{{ execution.subcontractor.out.toFixed(2) }}</b> ÷ 合同 <b>{{
                                        execution.subcontractor.contract.toFixed(2) }}</b> 万元<br>
                                    支付进度偏差 <b>—</b>
                                </div>
                            </div>
                        </div>
                        <div class="section-note">
                            分包专户收支差额为 <b>{{ execution.subcontractor.gapAmt }}</b> 万元，收支进度差为 <b>—</b>。本项目暂无分包合同（专业分包费限额 0
                            万元），系施工单位（总包）暂无对下拨付。
                        </div>
                    </div>

                    <!-- 右侧：月度支付趋势（ECharts 双柱图） -->
                    <div class="trend-panel">
                        <div class="trend-caption">
                            单位：万元 ｜ 合计 <b>{{ trendTotalAmount }}</b> 万元（农民工工资 / 工程款）
                        </div>
                        <div ref="trendChartEl" class="trend-echarts-box"></div>
                    </div>
                </div>

                <!-- 下排：总包/分包资金用途分布 -->
                <div class="usage-bottom-grid">
                    <div class="usage-box">
                        <div class="card-head">
                            <h4>总包资金用途分布（按资金用途）</h4>
                            <button type="button" class="btn-detail" @click="openUsageModal('contractor')">详情 ▸</button>
                        </div>
                        <div class="usage-body">
                            <ring-progress-chart mode="donut" size="132px" :items="contractorDonutItems"
                                center-title="总使用额度" :center-value="`${contractorUsageTotal.toFixed(2)} 万元`" />
                            <div class="usage-legend-list">
                                <div v-if="!contractorActiveUsage.length" class="empty-usage-tip">
                                    本项目暂无该类支付，各用途已使用额度为 0
                                </div>
                                <div v-for="(item, idx) in contractorActiveUsage" :key="item.name"
                                    class="usage-legend-row">
                                    <span>
                                        <i class="u-dot" :style="{ background: getUsageColor(idx) }"></i>
                                        {{ item.name }}
                                    </span>
                                    <span class="u-val">
                                        {{ ((item.paid / contractorUsageTotal) * 100).toFixed(1) }}% {{
                                        item.paid.toFixed(2) }} 万元
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="usage-box">
                        <div class="card-head">
                            <h4>分包资金用途分布（按资金用途）</h4>
                            <button type="button" class="btn-detail" @click="openUsageModal('subcontractor')">详情
                                ▸</button>
                        </div>
                        <div class="usage-body">
                            <ring-progress-chart mode="donut" size="132px" :items="subcontractorDonutItems"
                                center-title="总使用额度" :center-value="`${subcontractorUsageTotal.toFixed(2)} 万元`" />
                            <div class="usage-legend-list">
                                <div v-if="!subcontractorActiveUsage.length" class="empty-usage-tip">
                                    本项目暂无该类支付，各用途已使用额度为 0
                                </div>
                                <div v-for="(item, idx) in subcontractorActiveUsage" :key="item.name"
                                    class="usage-legend-row">
                                    <span>
                                        <i class="u-dot" :style="{ background: getUsageColor(idx) }"></i>
                                        {{ item.name }}
                                    </span>
                                    <span class="u-val">
                                        {{ ((item.paid / subcontractorUsageTotal) * 100).toFixed(1) }}% {{
                                        item.paid.toFixed(2) }} 万元
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </template>
        </div>
        <!-- 详情下钻弹窗 -->
        <el-dialog :visible.sync="dialogVisible" width="980px" top="5vh" custom-class="cockpit-dialog" append-to-body>
            <div slot="title" class="dialog-header">
                <div class="d-title">{{ modalTitle }}</div>
                <div v-if="modalSub" class="d-sub">{{ modalSub }}</div>
            </div>

            <div v-if="modalNote" class="modal-note-box">{{ modalNote }}</div>

            <!-- 模式 A：表格类明细（资金流向汇总表 / 节点流水 / 用途明细） -->
            <el-table v-if="modalMode === 'table'" :data="modalTableData" border size="small" max-height="460"
                :row-class-name="tableRowClassName" class="cockpit-table">
                <el-table-column v-for="(col, cIdx) in modalTableCols" :key="cIdx" :prop="`col_${cIdx}`" :label="col"
                    :align="cIdx === 0 ? 'left' : 'center'" min-width="110" show-overflow-tooltip />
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
    '#2d9d5f',
    '#4a7c5d',
    '#3b6ea5',
    '#d9a34a',
    '#a8501f',
    '#7ba88f',
    '#8c6bb1',
    '#c0503d'
];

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
        getUsageColor(idx) {
            return USAGE_COLORS[idx % USAGE_COLORS.length];
        },
        handleResize() {
            if (this.flowChart) this.flowChart.resize();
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

        // 1. ECharts 资金流向树状图（支持点击「详情›」徽章或节点下钻）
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
                this.flowChart.on('click', (params) => {
                    const d = params.data && params.data.raw;
                    if (!d) return;
                    // 优先判断点击子元素名称：点击右上角 detailBadge 打开资金详情，否则打开预警或默认详情
                    const targetName = params.event && params.event.target && params.event.target.name;
                    if (targetName === 'detailBadge' && d.detailKey) {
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

            const LEVEL_STYLE = {
                root: { fill: '#2d5a43', stroke: '#1f4634', sw: 1.4, title: '#ffffff', sub: 'rgba(255,255,255,0.85)', amt: '#ffd98a' },
                l1: { fill: '#d7ecdf', stroke: '#8fbfa3', sw: 1.3, title: '#1f4634', sub: '#5f7d6c', amt: '#1f7a46' },
                l2: { fill: '#e6f3ea', stroke: '#8fbfa3', sw: 1.3, title: '#1f4634', sub: '#5f7d6c', amt: '#1f7a46' },
                l3: { fill: '#eaf5ee', stroke: '#a3c8b2', sw: 1.2, title: '#1f4634', sub: '#5f7d6c', amt: '#1f7a46' },
                l4: { fill: '#f3faf5', stroke: '#b7d4c2', sw: 1.2, title: '#1f4634', sub: '#6f7d76', amt: '#1f7a46' },
                l5: { fill: '#f3faf5', stroke: '#b7d4c2', sw: 1.2, title: '#1f4634', sub: '#6f7d76', amt: '#1f7a46' }
            };

            const nodeMap = {};
            this.nodes.forEach((n) => {
                nodeMap[n.id] = n;
            });

            // 自定义连线系列数据（绘制贝塞尔曲线 + 箭头 + 双行口径标注）
            const edgeSeriesData = (this.edges || []).map((e, idx) => ({
                value: [idx, 0],
                raw: e
            }));

            // 自定义节点系列数据
            const nodeSeriesData = this.nodes.map((n) => ({
                value: [n.col, n.row],
                raw: n
            }));

            const option = {
                animationDuration: 350,
                tooltip: {
                    trigger: 'item',
                    confine: true,
                    backgroundColor: 'rgba(31, 70, 52, 0.95)',
                    borderColor: '#1f4634',
                    textStyle: { color: '#fff', fontSize: 12 },
                    formatter: (params) => {
                        const raw = params.data && params.data.raw;
                        if (!raw || raw.source) return '';
                        const hint = raw.warnKey || raw.detailKey ? '<div style="color:#ffd98a;margin-top:4px;">点击查看明细 / 预警详情</div>' : '';
                        return [`<div style="font-weight:bold;margin-bottom:3px;">${raw.title}</div>`, ...raw.lines.map((l) => `<div>${l}</div>`), hint].join('');
                    }
                },
                grid: {
                    left: 16,
                    right: 16,
                    top: 14,
                    bottom: 28
                },
                xAxis: { type: 'value', min: -0.45, max: 5.55, show: false },
                yAxis: { type: 'value', min: -0.5, max: 3.6, inverse: true, show: false },
                graphic: [
                    {
                        type: 'text',
                        left: 18,
                        bottom: 6,
                        style: {
                            text: '已拨付 ＝ 建设单位支付给施工单位（总包）＝ 726.26 万元；累计支付 ＝ 施工单位向下游支付 ＝ 1017.13 万元；两者差额 290.87 万元为施工单位垫款。',
                            fill: '#6f7d76',
                            font: '11px "Microsoft YaHei", sans-serif'
                        }
                    }
                ],
                series: [
                    // 系列 0：资金流向连线与金额标签
                    {
                        type: 'custom',
                        coordinateSystem: 'cartesian2d',
                        silent: true,
                        z: 1,
                        renderItem: (params, api) => {
                            const e = edgeSeriesData[params.dataIndex].raw;
                            const src = nodeMap[e.source];
                            const tgt = nodeMap[e.target];
                            if (!src || !tgt) return null;

                            const p1 = api.coord([src.col, src.row]);
                            const p2 = api.coord([tgt.col, tgt.row]);
                            const slotW = api.size([1, 0])[0];
                            const boxW = Math.max(122, Math.min(162, slotW * 0.66));

                            const x1 = p1[0] + boxW / 2;
                            const y1 = p1[1];
                            const x2 = p2[0] - boxW / 2 - 2;
                            const y2 = p2[1];
                            const mx = (x1 + x2) / 2;
                            const my = (y1 + y2) / 2;

                            return {
                                type: 'group',
                                children: [
                                    {
                                        type: 'bezierCurve',
                                        shape: {
                                            x1,
                                            y1,
                                            x2: x2 - 4,
                                            y2,
                                            cpx1: x1 + 38,
                                            cpy1: y1,
                                            cpx2: x2 - 38,
                                            cpy2: y2
                                        },
                                        style: { stroke: '#a9cbb8', lineWidth: 2, fill: 'none' }
                                    },
                                    {
                                        type: 'polygon',
                                        shape: {
                                            points: [
                                                [x2, y2],
                                                [x2 - 7, y2 - 4],
                                                [x2 - 7, y2 + 4]
                                            ]
                                        },
                                        style: { fill: '#a8c3b4' }
                                    },
                                    {
                                        type: 'text',
                                        style: {
                                            text: e.labelTop,
                                            x: mx,
                                            y: my - 15,
                                            textAlign: 'center',
                                            fill: '#8a9a90',
                                            font: '10px "Microsoft YaHei", sans-serif'
                                        }
                                    },
                                    {
                                        type: 'text',
                                        style: {
                                            text: e.labelBottom,
                                            x: mx,
                                            y: my - 2,
                                            textAlign: 'center',
                                            fill: '#1f7a46',
                                            font: 'bold 10.5px "Microsoft YaHei", sans-serif'
                                        }
                                    }
                                ]
                            };
                        },
                        data: edgeSeriesData
                    },
                    // 系列 1：资金节点圆角卡片
                    {
                        type: 'custom',
                        coordinateSystem: 'cartesian2d',
                        z: 2,
                        renderItem: (params, api) => {
                            const n = nodeSeriesData[params.dataIndex].raw;
                            const center = api.coord([n.col, n.row]);
                            const slotW = api.size([1, 0])[0];
                            const boxW = Math.max(122, Math.min(162, slotW * 0.66));
                            const boxH = 88;
                            const x = center[0] - boxW / 2;
                            const y = center[1] - boxH / 2;
                            const sty = LEVEL_STYLE[n.level] || LEVEL_STYLE.l2;
                            const isAlert = Boolean(n.isAlert);

                            const rows = n.lines || [];
                            const isThree = rows.length >= 3;
                            const gap = isThree ? 16.5 : 19;
                            const titleX = center[0] - (n.detailKey ? 12 : 0);

                            const children = [
                                {
                                    type: 'rect',
                                    shape: { x, y, width: boxW, height: boxH, r: 22 },
                                    style: {
                                        fill: isAlert ? '#fdf0ec' : sty.fill,
                                        stroke: isAlert ? '#a8501f' : sty.stroke,
                                        lineWidth: isAlert ? 2 : sty.sw,
                                        lineDash: n.dashed ? [5, 4] : null,
                                        shadowBlur: 4,
                                        shadowOffsetY: 1.5,
                                        shadowColor: 'rgba(31, 70, 52, 0.1)'
                                    },
                                    emphasis: {
                                        style: { lineWidth: 2.5 }
                                    }
                                },
                                {
                                    type: 'text',
                                    style: {
                                        text: n.title,
                                        x: titleX,
                                        y: y + (isThree ? 22 : 25),
                                        textAlign: 'center',
                                        fill: sty.title,
                                        font: 'bold 11.5px "Microsoft YaHei", sans-serif'
                                    }
                                }
                            ];

                            rows.forEach((txt, rIdx) => {
                                const isLast = rIdx === rows.length - 1;
                                children.push({
                                    type: 'text',
                                    style: {
                                        text: txt,
                                        x: center[0],
                                        y: y + (isThree ? 41 : 46) + rIdx * gap,
                                        textAlign: 'center',
                                        fill: isLast ? sty.amt : sty.sub,
                                        font: isLast ? 'bold 10.5px "Microsoft YaHei", sans-serif' : '10px "Microsoft YaHei", sans-serif'
                                    }
                                });
                            });
                            // 右上角「详情›」徽章
                            if (n.detailKey) {
                                const bw = 34;
                                const bh = 15;
                                const bx = x + boxW - bw - 6;
                                const by = y + 6;
                                children.push(
                                    {
                                        type: 'rect',
                                        name: 'detailBadge',
                                        shape: { x: bx, y: by, width: bw, height: bh, r: 7.5 },
                                        style: { fill: '#2d5a43', stroke: '#ffffff', lineWidth: 0.8 }
                                    },
                                    {
                                        type: 'text',
                                        name: 'detailBadge',
                                        style: {
                                            text: '详情›',
                                            x: bx + bw / 2,
                                            y: by + 11,
                                            textAlign: 'center',
                                            fill: '#ffffff',
                                            font: 'bold 9px "Microsoft YaHei", sans-serif'
                                        }
                                    }
                                );
                            }
                            // 外挂红色预警数字角标
                            if (n.warnCount) {
                                const cxBadge = x + boxW + 5;
                                const cyBadge = y + 5;
                                children.push(
                                    {
                                        type: 'circle',
                                        shape: { cx: cxBadge, cy: cyBadge, r: 10.5 },
                                        style: { fill: '#c0503d', stroke: '#ffffff', lineWidth: 1.5 }
                                    },
                                    {
                                        type: 'text',
                                        style: {
                                            text: String(n.warnCount),
                                            x: cxBadge,
                                            y: cyBadge + 3.5,
                                            textAlign: 'center',
                                            fill: '#ffffff',
                                            font: 'bold 10px "Microsoft YaHei", sans-serif'
                                        }
                                    }
                                );
                            }
                            return { type: 'group', children };
                        },
                        data: nodeSeriesData
                    }
                ]
            };
            this.flowChart.setOption(option, true);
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
                        itemStyle: { color: '#2d9d5f', borderRadius: [3, 3, 0, 0] },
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
                        itemStyle: { color: '#7ba88f', borderRadius: [3, 3, 0, 0] },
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

<style scoped>
.project-fund-page {
    max-width: 1600px;
    margin: 0 auto;
    padding: 18px 22px 30px;
    background: #f4f7f5;
    color: #3a3a3a;
    font-size: 14px;
}

.card {
    background: #fff;
    border: 1px solid #dde5e0;
    border-radius: 6px;
    padding: 13px 16px 12px;
    box-shadow: 0 1px 3px rgba(31, 70, 52, 0.06);
    display: flex;
    flex-direction: column;
}

.card-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
}

.card h3 {
    font-size: 14px;
    color: #1f4634;
    font-weight: bold;
}

.card h3 .note {
    font-size: 11px;
    color: #6f7d76;
    font-weight: normal;
    margin-left: 6px;
}

.head-right {
    display: flex;
    align-items: center;
    gap: 10px;
}

.legend {
    display: flex;
    gap: 12px;
    font-size: 11px;
    color: #6f7d76;
    align-items: center;
    flex-wrap: wrap;
}

.legend i {
    display: inline-block;
    width: 11px;
    height: 11px;
    margin-right: 4px;
    border-radius: 2px;
    vertical-align: -1px;
}

.btn-detail {
    font-size: 11.5px;
    color: #fff;
    background: #2d5a43;
    border: none;
    border-radius: 4px;
    padding: 4px 11px;
    cursor: pointer;
    letter-spacing: 0.5px;
    white-space: nowrap;
}

.btn-detail:hover {
    background: #1f4634;
}

.flow-echarts-box {
    width: 100%;
    height: 500px;
    margin-top: 8px;
    background: linear-gradient(180deg, #fbfdfc 0%, #f4faf6 100%);
    border-radius: 10px;
}

.exec-top-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 16px;
    align-items: start;
    margin-top: 8px;
}

.sub-sec-title {
    font-size: 12.5px;
    color: #1f4634;
    font-weight: bold;
}

.donut-row {
    display: flex;
    gap: 12px;
    justify-content: space-around;
    margin-top: 8px;
    flex-wrap: wrap;
}

.donut-item {
    flex: 1;
    min-width: 160px;
    text-align: center;
}

.donut-item .d-title {
    font-size: 13px;
    color: #1f4634;
    font-weight: bold;
    margin-bottom: 4px;
}

.donut-item .d-meta {
    font-size: 11px;
    color: #6f7d76;
    line-height: 1.7;
    margin-top: 4px;
}

.donut-item .d-meta b {
    color: #3a3a3a;
}

.section-note {
    font-size: 12px;
    color: #6f7d76;
    margin-top: 6px;
    line-height: 1.7;
}

.section-note b {
    color: #2d5a43;
}

.trend-panel {
    display: flex;
    flex-direction: column;
}

.trend-caption {
    font-size: 11.5px;
    color: #6f7d76;
    margin-top: 6px;
}

.trend-caption b {
    color: #1f4634;
}

.trend-echarts-box {
    width: 100%;
    height: 310px;
    margin-top: 4px;
}

.usage-bottom-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px;
    margin-top: 14px;
}

.usage-box {
    border: 1px solid #dde5e0;
    border-radius: 6px;
    padding: 10px 12px 10px;
}

.usage-box h4 {
    font-size: 13px;
    color: #1f4634;
    font-weight: bold;
}

.usage-body {
    display: flex;
    gap: 14px;
    align-items: center;
    margin-top: 8px;
}

.usage-legend-list {
    flex: 1;
    min-width: 0;
    font-size: 11.5px;
    color: #6f7d76;
    line-height: 2;
}

.usage-legend-row {
    display: flex;
    justify-content: space-between;
    gap: 10px;
}

.u-dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 2px;
    margin-right: 5px;
}

.u-val {
    color: #2d5a43;
    font-weight: bold;
    white-space: nowrap;
}

.empty-usage-tip {
    color: #9db3a7;
}

.dialog-header .d-title {
    font-size: 16px;
    font-weight: bold;
    color: #1f4634;
}

.dialog-header .d-sub {
    font-size: 12px;
    color: #6f7d76;
    margin-top: 4px;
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
}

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
}

.w-tag {
    flex: 0 0 48px;
    text-align: center;
    font-size: 10.5px;
    font-weight: bold;
    border-radius: 9px;
    padding: 2px 0;
    background: #fdecea;
    color: #c0503d;
}

.w-tag.done {
    background: #e8f3ec;
    color: #2d5a43;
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

.dialog-footer {
    text-align: center;
}

.btn-close-modal {
    background: #2d5a43;
    color: #fff;
    border: none;
    padding: 6px 20px;
    letter-spacing: 2px;
}

.btn-close-modal:hover {
    background: #1f4634;
    color: #fff;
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

@media (max-width: 1080px) {

    .exec-top-grid,
    .usage-bottom-grid {
        grid-template-columns: 1fr;
    }
}
</style>