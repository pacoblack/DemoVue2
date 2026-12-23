<template>
    <div v-loading="loading" class="project-supervision-page">
        <div class="card">
            <div class="card-inner">
                <div class="card-head">
                    <div class="left">
                        <h3>监督链</h3>
                        <div class="stat">
                            合同额 <b>{{ summary.contractAmt }}</b> ｜ 已拨付 <b>{{ summary.paidAmt }}</b> ｜ 占合同额
                            <b>{{ summary.paidRate }}</b>
                        </div>
                    </div>
                    <div class="legend">
                        <span><i style="background:#e8f3ec;border:1px solid #7ba88f"></i>正常</span>
                        <span><i style="background:#e3e6e4;border:1px solid #c3cac6"></i>待审</span>
                        <span><i style="background:#fdf6ec;border:1px solid #d98e4a"></i>预警</span>
                    </div>
                </div>

                <empty-state v-if="!loading && (!mainChain || !mainChain.length)" text="当前项目暂无监督链流程数据"
                    sub-text="可切换其他项目或检查项目节点台账同步状态" height="420px" :show-retry="true" @retry="loadData" />
                <div v-else class="chart-scroll-wrap">
                    <div ref="chainChartEl" class="supervision-echarts-box" :style="{ height: chartContainerHeight }">
                    </div>
                </div>
            </div>
        </div>

        <!-- 节点审批流下钻弹窗（复用公共组件 ApprovalFlowSteps） -->
        <el-dialog :visible.sync="dialogVisible" width="1040px" top="7vh" custom-class="cockpit-dialog" append-to-body>
            <div slot="title" class="dialog-header">
                <span class="d-title">{{ activeModal.title }}</span>
                <span v-if="activeModal.badge" class="d-badge">{{ activeModal.badge }}</span>
            </div>

            <approval-flow-steps :subtitle="activeModal.subtitle" :apply-amt="activeModal.applyAmt"
                :contract-amt="activeModal.contractAmt" :steps="activeModal.steps" :notice-type="activeModal.noticeType"
                :notice-lines="activeModal.noticeLines" />

            <div slot="footer" class="dialog-footer">
                <el-button size="small" class="btn-close-modal" @click="dialogVisible = false">关闭本页</el-button>
            </div>
        </el-dialog>
    </div>
</template>
<script>
import * as echarts from 'echarts';
import { fetchProjectSupervisionData } from '@/api/cockpit';
import EmptyState from '@/components/cockpit/EmptyState.vue';
import ApprovalFlowSteps from '@/components/cockpit/ApprovalFlowSteps.vue';

// 节点宽度自适应：间隙有上下限，槽位越宽节点越宽，保证整条链铺满 x 轴且间隙不超过 MAX_NODE_GAP
const MIN_NODE_W = 82; // 节点最小宽度
const BASE_NODE_W = 106; // 常规宽度下的节点宽度
const MIN_NODE_GAP = 10; // 节点最小间隙
const MAX_NODE_GAP = 50; // 节点最大间隙

function calcNodeWidth(slotW) {
    const gap = Math.max(MIN_NODE_GAP, Math.min(MAX_NODE_GAP, slotW - BASE_NODE_W));
    return Math.max(MIN_NODE_W, slotW - gap);
}

const NODE_STYLE_MAP = {
    normal: {
        fill: '#e8f3ec',
        stroke: '#7ba88f',
        sw: 1.2,
        title: '#1f4634',
        sub: '#6f7d76',
        pct: '#2d5a43',
        cum: '#a8501f'
    },
    pending: {
        fill: '#e3e6e4',
        stroke: '#c3cac6',
        sw: 1.2,
        title: '#6f7d76',
        sub: '#98a39d',
        pct: '#8fa79b',
        cum: '#98a39d'
    },
    warn: {
        fill: '#fdf6ec',
        stroke: '#d98e4a',
        sw: 1.8,
        title: '#a8501f',
        sub: '#6f7d76',
        pct: '#a8501f',
        cum: '#a8501f'
    }
};

export default {
    name: 'ProjectSupervisionPage',
    components: {
        EmptyState,
        ApprovalFlowSteps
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
            summary: {
                contractAmt: '0万元',
                paidAmt: '0万元',
                paidRate: '0%'
            },
            mainChain: [],
            changeOrder: null,
            lanes: [],
            drillModals: {},
            chart: null,
            resizeObserver: null,
            // 下钻弹窗状态
            dialogVisible: false,
            activeModal: {
                title: '',
                badge: '',
                subtitle: '',
                applyAmt: '—',
                contractAmt: '—',
                noticeType: 'warn',
                noticeLines: [],
                steps: []
            }
        };
    },
    computed: {
        // 根据泳道数量动态计算画布高度（超出 7 条泳道时锁定最大高度并启用内部滚动）
        chartContainerHeight() {
            const laneCount = Math.min((this.lanes || []).length, 7);
            const height = 200 + Math.max(laneCount, 1) * 84;
            return `${height}px`;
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
        // 容器宽度变化（外层 max-width 调整、侧边栏收起等）时同步重绘，
        // 否则画布宽度滞后，图表会挤在左侧、右侧留白
        if (typeof ResizeObserver !== 'undefined' && this.$refs.chainChartEl) {
            this.resizeObserver = new ResizeObserver(this.handleResize);
            this.resizeObserver.observe(this.$refs.chainChartEl);
        }
    },
    beforeDestroy() {
        window.removeEventListener('resize', this.handleResize);
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
            this.resizeObserver = null;
        }
        if (this.chart) {
            this.chart.dispose();
            this.chart = null;
        }
    },
    methods: {
        handleResize() {
            if (this.chart) {
                this.chart.resize();
            }
        },
        async loadData() {
            this.loading = true;
            try {
                const res = await fetchProjectSupervisionData({
                    projectId: this.projectId,
                    mockMode: this.mockMode
                });
                this.summary = res.summary || this.summary;
                this.mainChain = res.mainChain || [];
                this.changeOrder = res.changeOrder || null;
                this.lanes = res.lanes || [];
                this.drillModals = res.drillModals || {};

                this.$nextTick(() => {
                    this.renderChart();
                });
            } catch (e) {
                this.$message.error('加载项目监督链数据失败');
                this.mainChain = [];
                this.lanes = [];
            } finally {
                this.loading = false;
            }
        },
        openDrillModal(modalKey) {
            const target = this.drillModals[modalKey];
            if (!target) return;
            this.activeModal = {
                title: target.title || '节点下钻详情',
                badge: target.badge || '',
                subtitle: target.subtitle || '',
                applyAmt: target.applyAmt || '—',
                contractAmt: target.contractAmt || '—',
                noticeType: target.noticeType || 'warn',
                noticeLines: target.noticeLines || [],
                steps: target.steps || []
            };
            this.dialogVisible = true;
        },
        renderChart() {
            if (!this.mainChain || !this.mainChain.length || !this.$refs.chainChartEl) {
                if (this.chart) {
                    this.chart.dispose();
                    this.chart = null;
                }
                return;
            }

            const mainItems = this.mainChain.map((item, idx) => ({
                value: [item.col, 105],
                raw: { kind: 'main', item, idx }
            }));

            const lanes = this.lanes || [];
            const laneBgItems = lanes.map((lane, idx) => ({
                value: [1, idx + 0.5],
                raw: { kind: 'laneBg', lane }
            }));

            const laneNodeItems = lanes.reduce((acc, lane, laneIdx) => {
                (lane.nodes || []).forEach((node) => {
                    acc.push({
                        value: [node.col, laneIdx + 0.5],
                        raw: { kind: 'laneNode', laneName: lane.name, laneIdx, node }
                    });
                });
                return acc;
            }, []);

            if (!this.chart) {
                this.chart = echarts.init(this.$refs.chainChartEl);
            }

            // 重新绑定点击事件，确保引用最新数据
            this.chart.off('click');
            this.chart.on('click', (params) => {
                if (params.seriesIndex === 2) {
                    const itemObj = laneNodeItems[params.dataIndex];
                    const raw = itemObj && itemObj.raw;
                    if (raw && raw.node && raw.node.modalKey) {
                        this.openDrillModal(raw.node.modalKey);
                    }
                }
            });

            const totalCols = Math.max(11, ...this.mainChain.map((d) => Number(d.col) || 1));
            const needLaneScroll = lanes.length > 7;

            const option = {
                animationDuration: 350,
                tooltip: {
                    trigger: 'item',
                    confine: true,
                    backgroundColor: 'rgba(31, 70, 52, 0.96)',
                    borderColor: '#1f4634',
                    textStyle: { color: '#fff', fontSize: 12 },
                    formatter: (params) => {
                        let raw = null;
                        if (params.seriesIndex === 0 && mainItems[params.dataIndex]) {
                            raw = mainItems[params.dataIndex].raw;
                        } else if (params.seriesIndex === 2 && laneNodeItems[params.dataIndex]) {
                            raw = laneNodeItems[params.dataIndex].raw;
                        }
                        if (!raw) return '';

                        if (raw.kind === 'main') {
                            const d = raw.item;
                            return [
                                `<div style="font-weight:bold;margin-bottom:4px;">${d.title}</div>`,
                                `<div>合同约定：<b>${d.planDate}</b></div>`,
                                `<div>实际完成：<b>${d.actualDate}</b></div>`,
                                `<div>阶段金额：<b>${d.amountText}</b></div>`,
                                `<div>约定 / 实际累计拨付率：<b>${d.agreedRate} / ${d.actualRate}</b></div>`
                            ].join('');
                        }
                        if (raw.kind === 'laneNode') {
                            const nd = raw.node;
                            const hint = nd.modalKey ? '<div style="color:#ffd98a;margin-top:4px;">点击查看审批流下钻详情</div>' : '';
                            return [
                                `<div style="font-weight:bold;margin-bottom:4px;">${raw.laneName} · ${nd.title}</div>`,
                                nd.sub1 && nd.sub1 !== '—' ? `<div>时间/状态：<b>${nd.sub1}</b></div>` : '',
                                nd.sub2 && nd.sub2 !== '—' ? `<div>金额信息：<b>${nd.sub2}</b></div>` : '',
                                `<div>本节点比例：<b>${nd.pct}</b>（${nd.cum}）</div>`,
                                hint
                            ].join('');
                        }
                        return '';
                    }
                },
                grid: [
                    {
                        left: 132,
                        right: needLaneScroll ? 24 : 12,
                        top: 8,
                        height: 180
                    },
                    {
                        left: 132,
                        right: needLaneScroll ? 24 : 12,
                        top: 192,
                        bottom: 8
                    }
                ],
                dataZoom: needLaneScroll
                    ? [
                        {
                            type: 'slider',
                            yAxisIndex: 1,
                            right: 4,
                            width: 10,
                            startValue: 0,
                            endValue: 6,
                            zoomLock: true,
                            showDetail: false,
                            brushSelect: false,
                            borderColor: '#dde5e0',
                            fillerColor: 'rgba(45, 90, 67, 0.25)'
                        },
                        {
                            type: 'inside',
                            yAxisIndex: 1,
                            zoomOnMouseWheel: false,
                            moveOnMouseWheel: true
                        }
                    ]
                    : [],
                xAxis: [
                    { type: 'value', gridIndex: 0, min: 0.5, max: totalCols + 0.5, show: false },
                    { type: 'value', gridIndex: 1, min: 0.5, max: totalCols + 0.5, show: false }
                ],
                yAxis: [
                    { type: 'value', gridIndex: 0, min: 0, max: 180, inverse: true, show: false },
                    { type: 'value', gridIndex: 1, min: 0, max: Math.max(lanes.length, 1), inverse: true, show: false }
                ],
                series: [
                    // Series 0：顶部主链（11 节点 + 挂接「变更与签证款」+ 约定/实际累计拨付率）
                    {
                        type: 'custom',
                        coordinateSystem: 'cartesian2d',
                        xAxisIndex: 0,
                        yAxisIndex: 0,
                        z: 2,
                        renderItem: (params, api) => {
                            const idx = params.dataIndex;
                            const d = this.mainChain[idx];
                            if (!d) return null;
                            const center = api.coord([d.col, 105]);
                            const nw = calcNodeWidth(api.size([1, 0])[0]);
                            const nh = 78;
                            const x = center[0] - nw / 2;
                            const y = 66;
                            const sty = NODE_STYLE_MAP[d.status] || NODE_STYLE_MAP.normal;
                            const children = [];

                            if (this.changeOrder && Number(this.changeOrder.attachCol) === Number(d.col)) {
                                const bw = 122;
                                const bh = 42;
                                const bx = center[0] - bw / 2;
                                const by = 8;
                                children.push(
                                    {
                                        type: 'line',
                                        silent: true,
                                        shape: { x1: center[0], y1: y, x2: center[0], y2: by + bh + 4 },
                                        style: { stroke: '#9db3a7', lineWidth: 1.4 }
                                    },
                                    {
                                        type: 'polygon',
                                        silent: true,
                                        shape: {
                                            points: [
                                                [center[0], by + bh],
                                                [center[0] - 4, by + bh + 6],
                                                [center[0] + 4, by + bh + 6]
                                            ]
                                        },
                                        style: { fill: '#9db3a7' }
                                    },
                                    {
                                        type: 'rect',
                                        silent: true,
                                        shape: { x: bx, y: by, width: bw, height: bh, r: 6 },
                                        style: {
                                            fill: '#e3e6e4',
                                            stroke: '#c3cac6',
                                            lineWidth: 1.2,
                                            lineDash: [4, 3]
                                        }
                                    },
                                    {
                                        type: 'text',
                                        silent: true,
                                        style: {
                                            text: this.changeOrder.title || '变更与签证款',
                                            x: center[0],
                                            y: by + 17,
                                            textAlign: 'center',
                                            fill: '#6f7d76',
                                            font: 'bold 11px "Microsoft YaHei", sans-serif'
                                        }
                                    },
                                    {
                                        type: 'text',
                                        silent: true,
                                        style: {
                                            text: this.changeOrder.statusText || '待审批',
                                            x: center[0],
                                            y: by + 33,
                                            textAlign: 'center',
                                            fill: '#98a39d',
                                            font: '9.5px "Microsoft YaHei", sans-serif'
                                        }
                                    }
                                );
                            }

                            children.push(
                                {
                                    type: 'rect',
                                    shape: { x, y, width: nw, height: nh, r: 6 },
                                    style: { fill: sty.fill, stroke: sty.stroke, lineWidth: sty.sw }
                                },
                                {
                                    type: 'text',
                                    style: {
                                        text: d.title,
                                        x: center[0],
                                        y: y + 14,
                                        textAlign: 'center',
                                        fill: sty.title,
                                        font: 'bold 11px "Microsoft YaHei", sans-serif'
                                    }
                                },
                                {
                                    type: 'text',
                                    style: {
                                        text: `合同约定 ${d.planDate}`,
                                        x: center[0],
                                        y: y + 29,
                                        textAlign: 'center',
                                        fill: sty.sub,
                                        font: '8.2px "Microsoft YaHei", sans-serif'
                                    }
                                },
                                {
                                    type: 'text',
                                    style: {
                                        text: `实际完成 ${d.actualDate}`,
                                        x: center[0],
                                        y: y + 42,
                                        textAlign: 'center',
                                        fill: sty.sub,
                                        font: '8.2px "Microsoft YaHei", sans-serif'
                                    }
                                },
                                {
                                    type: 'text',
                                    style: {
                                        text: d.amountText,
                                        x: center[0],
                                        y: y + 59,
                                        textAlign: 'center',
                                        fill: sty.pct,
                                        font: 'bold 9.2px "Microsoft YaHei", sans-serif'
                                    }
                                },
                                {
                                    type: 'text',
                                    style: {
                                        text: `约定累计 ${d.agreedRate} ｜ 拨付 ${d.cumAmount}`,
                                        x: center[0],
                                        y: y + nh + 14,
                                        textAlign: 'center',
                                        fill: '#9db3a7',
                                        font: '7.8px "Microsoft YaHei", sans-serif'
                                    }
                                },
                                {
                                    type: 'text',
                                    style: {
                                        text: `实际累计 ${d.actualRate}`,
                                        x: center[0],
                                        y: y + nh + 27,
                                        textAlign: 'center',
                                        fill: d.status === 'pending' ? '#a8b5ad' : '#a8501f',
                                        font: 'bold 10px "Microsoft YaHei", sans-serif'
                                    }
                                }
                            );
                            if (idx < this.mainChain.length - 1) {
                                const next = this.mainChain[idx + 1];
                                const nextCenter = api.coord([next.col, 105]);
                                const x1 = x + nw + 1;
                                const x2 = nextCenter[0] - nw / 2 - 2;
                                const midY = y + nh / 2;
                                if (x2 > x1 + 2) {
                                    children.push(
                                        {
                                            type: 'line',
                                            silent: true,
                                            shape: { x1, y1: midY, x2: x2 - 4, y2: midY },
                                            style: { stroke: '#9db3a7', lineWidth: 1.4 }
                                        },
                                        {
                                            type: 'polygon',
                                            silent: true,
                                            shape: {
                                                points: [
                                                    [x2, midY],
                                                    [x2 - 6, midY - 3.5],
                                                    [x2 - 6, midY + 3.5]
                                                ]
                                            },
                                            style: { fill: '#9db3a7' }
                                        }
                                    );
                                }
                            }
                            return { type: 'group', children };
                        },
                        data: mainItems
                    },          // Series 1：各单位泳道背景、左侧标题与连接箭头
                    {
                        type: 'custom',
                        coordinateSystem: 'cartesian2d',
                        xAxisIndex: 1,
                        yAxisIndex: 1,
                        silent: true,
                        z: 1,
                        renderItem: (params, api) => {
                            const laneIdx = params.dataIndex;
                            const lane = lanes[laneIdx];
                            if (!lane) return null;

                            const topLeft = api.coord([0.5, laneIdx]);
                            const bottomRight = api.coord([totalCols + 0.5, laneIdx + 1]);
                            const bandX = topLeft[0];
                            const bandY = topLeft[1];
                            const bandW = bottomRight[0] - topLeft[0];
                            const bandH = bottomRight[1] - topLeft[1];
                            const nw = calcNodeWidth(api.size([1, 0])[0]);

                            const children = [
                                {
                                    type: 'rect',
                                    shape: { x: bandX, y: bandY, width: bandW, height: bandH },
                                    style: { fill: laneIdx % 2 ? '#fbfdfc' : '#f7faf8' }
                                },
                                {
                                    type: 'rect',
                                    shape: { x: bandX, y: bandY, width: 3.5, height: bandH },
                                    style: { fill: lane.color || '#2d5a43' }
                                },
                                {
                                    type: 'line',
                                    shape: { x1: bandX, y1: bandY + bandH, x2: bandX + bandW, y2: bandY + bandH },
                                    style: { stroke: '#eef2ef', lineWidth: 1 }
                                },
                                {
                                    type: 'text',
                                    style: {
                                        text: lane.name,
                                        x: 10,
                                        y: bandY + 25,
                                        textAlign: 'left',
                                        fill: lane.color || '#1f4634',
                                        font: 'bold 12.5px "Microsoft YaHei", sans-serif'
                                    }
                                },
                                {
                                    type: 'text',
                                    style: {
                                        text: lane.contractText,
                                        x: 10,
                                        y: bandY + 41,
                                        textAlign: 'left',
                                        fill: '#8fa79b',
                                        font: '9px "Microsoft YaHei", sans-serif'
                                    }
                                },
                                {
                                    type: 'text',
                                    style: {
                                        text: lane.paidText,
                                        x: 10,
                                        y: bandY + 55,
                                        textAlign: 'left',
                                        fill: '#8fa79b',
                                        font: '9px "Microsoft YaHei", sans-serif'
                                    }
                                }
                            ];

                            const nodes = lane.nodes || [];
                            const midY = bandY + bandH / 2;
                            for (let k = 0; k < nodes.length - 1; k++) {
                                const a = nodes[k];
                                const b = nodes[k + 1];
                                const ca = api.coord([a.col, laneIdx + 0.5]);
                                const cb = api.coord([b.col, laneIdx + 0.5]);
                                const x1 = ca[0] + nw / 2 + 2;
                                const x2 = cb[0] - nw / 2 - 2;
                                const isLong = b.col - a.col > 1;
                                if (x2 > x1 + 2) {
                                    children.push(
                                        {
                                            type: 'line',
                                            shape: { x1, y1: midY, x2: x2 - 4, y2: midY },
                                            style: {
                                                stroke: '#9db3a7',
                                                lineWidth: 1.2,
                                                opacity: isLong ? 0.5 : 0.85,
                                                lineDash: isLong ? [4, 3] : null
                                            }
                                        },
                                        {
                                            type: 'polygon',
                                            shape: {
                                                points: [
                                                    [x2, midY],
                                                    [x2 - 6, midY - 3],
                                                    [x2 - 6, midY + 3]
                                                ]
                                            },
                                            style: { fill: '#b0c3b8' }
                                        }
                                    );
                                }
                            }

                            return { type: 'group', children };
                        },
                        data: laneBgItems
                    },
                    // Series 2：各单位泳道节点卡片（可点击下钻）
                    {
                        type: 'custom',
                        coordinateSystem: 'cartesian2d',
                        xAxisIndex: 1,
                        yAxisIndex: 1,
                        z: 3,
                        renderItem: (params, api) => {
                            const itemObj = laneNodeItems[params.dataIndex];
                            if (!itemObj || !itemObj.raw) return null;
                            const raw = itemObj.raw;
                            const nd = raw.node;
                            const center = api.coord([nd.col, raw.laneIdx + 0.5]);
                            const nw = calcNodeWidth(api.size([1, 0])[0]);
                            const nh = 70;
                            const x = center[0] - nw / 2;
                            const y = center[1] - nh / 2;
                            const sty = NODE_STYLE_MAP[nd.status] || NODE_STYLE_MAP.normal;
                            const isPending = nd.status === 'pending';
                            const clickable = Boolean(nd.modalKey);

                            const children = [
                                {
                                    type: 'rect',
                                    shape: { x, y, width: nw, height: nh, r: 6 },
                                    style: {
                                        fill: sty.fill,
                                        stroke: sty.stroke,
                                        lineWidth: sty.sw,
                                        lineDash: isPending ? [4, 3] : null
                                    },
                                    emphasis: clickable
                                        ? {
                                            style: {
                                                strokeWidth: 2.4,
                                                shadowBlur: 6,
                                                shadowColor: 'rgba(168, 80, 31, 0.25)'
                                            }
                                        }
                                        : {}
                                }
                            ];

                            if (clickable) {
                                children.push({
                                    type: 'text',
                                    style: {
                                        text: '详情',
                                        x: x + nw - 7,
                                        y: y + 12,
                                        textAlign: 'right',
                                        fill: sty.pct,
                                        font: 'bold 8.5px "Microsoft YaHei", sans-serif'
                                    }
                                });
                            }

                            children.push({
                                type: 'text',
                                style: {
                                    text: nd.title,
                                    x: center[0],
                                    y: y + 14,
                                    textAlign: 'center',
                                    fill: sty.title,
                                    font: 'bold 9.5px "Microsoft YaHei", sans-serif'
                                }
                            });

                            if (nd.sub1 && nd.sub1 !== '—') {
                                children.push({
                                    type: 'text',
                                    style: {
                                        text: nd.sub1,
                                        x: center[0],
                                        y: y + 26,
                                        textAlign: 'center',
                                        fill: sty.sub,
                                        font: '7.5px "Microsoft YaHei", sans-serif'
                                    }
                                });
                            }

                            if (nd.sub2 && nd.sub2 !== '—') {
                                children.push({
                                    type: 'text',
                                    style: {
                                        text: nd.sub2,
                                        x: center[0],
                                        y: y + 37,
                                        textAlign: 'center',
                                        fill: sty.sub,
                                        font: '7.5px "Microsoft YaHei", sans-serif'
                                    }
                                });
                            }

                            children.push(
                                {
                                    type: 'text',
                                    style: {
                                        text: nd.pct,
                                        x: center[0],
                                        y: y + 50,
                                        textAlign: 'center',
                                        fill: sty.pct,
                                        font: 'bold 10.5px "Microsoft YaHei", sans-serif'
                                    }
                                },
                                {
                                    type: 'text',
                                    style: {
                                        text: nd.cum,
                                        x: center[0],
                                        y: y + 61,
                                        textAlign: 'center',
                                        fill: sty.cum,
                                        font: 'bold 7.5px "Microsoft YaHei", sans-serif'
                                    }
                                }
                            );

                            return { type: 'group', children };
                        },
                        data: laneNodeItems
                    }
                ]
            };

            this.chart.setOption(option, true);
        }
    }
};
</script>

<style scoped>
.project-supervision-page {
    width: 100%;
    padding: 18px 24px 26px;
    background: #f4f7f5;
    color: #3a3a3a;
    font-size: 14px;
}

.card {
    background: #fff;
    border: 1px solid #dde5e0;
    border-radius: 6px;
    padding: 16px 22px 14px;
    box-shadow: 0 1px 3px rgba(31, 70, 52, 0.06);
}

.card-inner {
    width: 100%;
    max-width: 1440px;
    margin: 0 auto;
}

.card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 12px;
    margin-bottom: 10px;
    border-bottom: 1px solid #eef2ef;
    flex-wrap: wrap;
    gap: 10px;
}

.card-head .left {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 14px;
}

.card-head h3 {
    font-size: 16px;
    color: #1f4634;
    font-weight: bold;
}

.card-head .stat {
    font-size: 12px;
    color: #6f7d76;
}

.card-head .stat b {
    color: #2d5a43;
    font-size: 13px;
}

.legend {
    display: flex;
    gap: 14px;
    font-size: 12px;
    color: #6f7d76;
    align-items: center;
}

.legend i {
    display: inline-block;
    width: 12px;
    height: 12px;
    margin-right: 5px;
    border-radius: 2px;
    vertical-align: -1px;
}

.chart-scroll-wrap {
    width: 100%;
    overflow-x: auto;
}

.supervision-echarts-box {
    width: 100%;
    min-width: 1180px;
}

.dialog-header {
    display: flex;
    align-items: baseline;
    gap: 10px;
}

.dialog-header .d-title {
    font-size: 16px;
    font-weight: bold;
    color: #1f4634;
}

.dialog-header .d-badge {
    font-size: 12px;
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
</style>
