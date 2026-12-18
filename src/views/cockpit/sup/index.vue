<template>
  <div v-loading="loading" class="global-supervision-page">
    <!-- 1. 监督链 · 全局主链 -->
    <div class="card">
      <div class="card-head">
        <h3>
          监督链 · 全局主链
          <span class="note">点击任一环节查看该环节各单位审批明细（支持左右拖拽/滑动查看全部环节）</span>
        </h3>
      </div>

      <empty-state
        v-if="!loading && (!chain || !chain.length)"
        text="当前数据范围暂无监督主链数据"
        sub-text="可切换其他数据范围或检查业务数据接入状态"
        height="210px"
        :show-retry="true"
        @retry="loadData"
      />
      <div v-else ref="chainChartEl" class="chain-echarts-box"></div>
    </div>

    <!-- 2. 下排双栏：各环节审批情况 | 各单位审批情况 -->
    <div class="grid-two-col">
      <!-- 左栏：各环节审批情况 -->
      <div class="card">
        <div class="card-head">
          <h3>各环节审批情况</h3>
          <div class="head-right">
            <div class="legend">
              <span><i style="background:#f0cfc4"></i>超时率</span>
              <span>
                <i style="background:linear-gradient(90deg,#2d5a43 0 50%,#a8501f 50% 100%)"></i>
                审批偏离度（− 提前 / + 滞后）
              </span>
            </div>
            <button type="button" class="btn-detail" @click="openStepSummaryModal">详情 ▸</button>
          </div>
        </div>
        <deviation-bar-chart
          :list="stepChartList"
          chart-height="360px"
          :max-zoom-rows="11"
          @item-click="handleStepItemClick"
        />
      </div>

      <!-- 右栏：各单位审批情况 -->
      <div class="card">
        <div class="card-head">
          <h3>各单位审批情况</h3>
          <div class="head-right">
            <div class="legend">
              <span><i style="background:#f0cfc4"></i>超时率</span>
              <span>
                <i style="background:linear-gradient(90deg,#2d5a43 0 50%,#a8501f 50% 100%)"></i>
                审批偏离度（− 提前 / + 滞后）
              </span>
            </div>
            <button type="button" class="btn-detail" @click="openUnitSummaryModal">详情 ▸</button>
          </div>
        </div>
        <deviation-bar-chart
          :list="unitStats"
          chart-height="360px"
          :max-zoom-rows="8"
        />
      </div>
    </div>

    <!-- 明细下钻弹窗 -->
    <el-dialog
      :visible.sync="dialogVisible"
      width="920px"
      top="6vh"
      custom-class="cockpit-dialog"
      append-to-body
    >
      <div slot="title" class="dialog-header">
        <div class="d-title">{{ modalTitle }}</div>
        <div v-if="modalSub" class="d-sub">{{ modalSub }}</div>
      </div>

      <el-table
        :data="modalRows"
        border
        size="small"
        max-height="460"
        :row-class-name="tableRowClassName"
        class="cockpit-table"
      >
        <el-table-column prop="label" :label="modalFirstColLabel" min-width="140" show-overflow-tooltip>
          <template slot-scope="{ row }">
            <span :style="{ fontWeight: 'bold', color: row.isSum ? '#2d5a43' : '#1f4634' }">{{ row.label }}</span>
          </template>
        </el-table-column>

        <el-table-column prop="avgDuration" label="平均审批时长（天）" align="center" min-width="135">
          <template slot-scope="{ row }">
            <b>{{ Number(row.avgDuration).toFixed(1) }}</b>
          </template>
        </el-table-column>

        <el-table-column prop="limitDays" label="规定时限/合同约定时限（天）" align="center" min-width="175">
          <template slot-scope="{ row }">
            {{ row.isSum && modalType === 'unit' ? Number(row.limitDays).toFixed(2) : row.limitDays }}
          </template>
        </el-table-column>

        <el-table-column label="偏离度及较上月变化" align="center" min-width="150">
          <template slot-scope="{ row }">
            <div :style="{ color: row.deviation > 0 ? '#a8501f' : '#2d5a43', fontWeight: 'bold' }">
              {{ row.deviation > 0 ? '+' : '' }}{{ Number(row.deviation).toFixed(1) }}%
            </div>
            <div v-if="!row.isSum" class="delta-sub" :style="{ color: row.deviationDelta > 0 ? '#a8501f' : '#2d5a43' }">
              {{ formatDelta(row.deviationDelta) }}
            </div>
          </template>
        </el-table-column>

        <el-table-column label="超时率及较上月变化" align="center" min-width="145">
          <template slot-scope="{ row }">
            <div :style="{ color: row.lateRate > 10 && !row.isSum ? '#a8501f' : '#2d5a43', fontWeight: 'bold' }">
              {{ Number(row.lateRate).toFixed(1) }}%
            </div>
            <div v-if="!row.isSum" class="delta-sub" :style="{ color: row.lateDelta > 0 ? '#a8501f' : '#2d5a43' }">
              {{ formatDelta(row.lateDelta) }}
            </div>
          </template>
        </el-table-column>
      </el-table>

      <div v-if="modalNote" class="modal-note">{{ modalNote }}</div>

      <div slot="footer" class="dialog-footer">
        <el-button size="small" class="btn-close-modal" @click="dialogVisible = false">关闭本页</el-button>
      </div>
    </el-dialog>
  </div>
</template>
<script>
import * as echarts from 'echarts';
import { fetchGlobalSupervisionData } from '@/api/cockpit';
import EmptyState from '@/components/cockpit/EmptyState.vue';
import DeviationBarChart from '@/components/cockpit/DeviationBarChart.vue';

export default {
  name: 'GlobalSupervisionPage',
  components: {
    EmptyState,
    DeviationBarChart
  },
  props: {
    scope: {
      type: String,
      default: 'c0'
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
        totalProj: 0,
        buildingProj: 0,
        completedProj: 0,
        globalDev: 0,
        globalLate: 0,
        completedAvgDays: 0
      },
      chain: [],
      stepStats: [],
      unitStats: [],
      chainChart: null,
      // 弹窗状态
      dialogVisible: false,
      modalType: 'step',
      modalTitle: '',
      modalSub: '',
      modalFirstColLabel: '环节',
      modalRows: [],
      modalNote: ''
    };
  },
  computed: {
    stepChartList() {
      return (this.stepStats || []).map((item) => ({
        ...item,
        avgDuration: item.systemApprovalDays
      }));
    }
  },
  watch: {
    scope() {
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
    if (this.chainChart) {
      this.chainChart.dispose();
      this.chainChart = null;
    }
  },
  methods: {
    handleResize() {
      if (this.chainChart) {
        this.chainChart.resize();
      }
    },
    formatDays(d) {
      const n = Number(d) || 0;
      return n >= 100 ? `${Math.round(n)} 天` : `${n.toFixed(1)} 天`;
    },
    formatDelta(val) {
      const n = Number(val) || 0;
      if (n > 0) return `▲${n.toFixed(1)} pp`;
      if (n < 0) return `▼${Math.abs(n).toFixed(1)} pp`;
      return '—0.0 pp';
    },
    async loadData() {
      this.loading = true;
      try {
        const res = await fetchGlobalSupervisionData({
          scope: this.scope,
          mockMode: this.mockMode
        });
        this.summary = res.summary || {};
        this.chain = res.chain || [];
        this.stepStats = res.stepStats || [];
        this.unitStats = res.unitStats || [];
        this.$nextTick(() => {
          this.renderChainChart();
        });
      } catch (e) {
        this.$message.error('加载全局监督链数据失败');
        this.chain = [];
        this.stepStats = [];
        this.unitStats = [];
      } finally {
        this.loading = false;
      }
    },
    renderChainChart() {
      if (!this.chain || !this.chain.length || !this.$refs.chainChartEl) {
        if (this.chainChart) {
          this.chainChart.dispose();
          this.chainChart = null;
        }
        return;
      }

      if (!this.chainChart) {
        this.chainChart = echarts.init(this.$refs.chainChartEl);
        this.chainChart.on('click', (params) => {
          const item = params.data && params.data.raw;
          if (item && item.nodeType === 'step') {
            this.openStepDetailModal(item.stepData);
          }
        });
      }

      const nodes = [
        { nodeType: 'summary', summary: this.summary },
        ...this.chain.map((step) => ({ nodeType: 'step', stepData: step })),
        { nodeType: 'completed', summary: this.summary }
      ];

      const totalCount = nodes.length;
      const visibleCount = Math.min(totalCount, 13);

      const option = {
        animationDuration: 350,
        // 状态切换（hover/点击高亮）与重绘更新都不做补间，避免卡片边框出现“闪一下”的过渡
        stateAnimation: { duration: 0 },
        animationDurationUpdate: 0,
        tooltip: {
          trigger: 'item',
          confine: true,
          backgroundColor: 'rgba(31, 70, 52, 0.96)',
          borderColor: '#1f4634',
          textStyle: { color: '#fff', fontSize: 12 },
          formatter: (params) => {
            const raw = params.data && params.data.raw;
            if (!raw) return '';
            if (raw.nodeType === 'summary') {
              const s = raw.summary;
              return [
                '<div style="font-weight:bold;margin-bottom:4px;">全局项目监督概览</div>',
                `<div>全部项目：<b>${s.totalProj} 个</b>（在建 ${s.buildingProj} · 已完工 ${s.completedProj}）</div>`,
                `<div>全局审批偏离度：<b>${s.globalDev}%</b></div>`,
                `<div>全局超时率：<b>${s.globalLate}%</b></div>`
              ].join('');
            }
            if (raw.nodeType === 'completed') {
              const s = raw.summary;
              return [
                '<div style="font-weight:bold;margin-bottom:4px;">已完工项目汇总</div>',
                `<div>已完工项目：<b>${s.completedProj} 个</b></div>`,
                `<div>已历经全部环节，系统内平均 <b>${Number(s.completedAvgDays || 82).toFixed(1)} 天</b></div>`
              ].join('');
            }
            const d = raw.stepData;
            return [
              `<div style="font-weight:bold;margin-bottom:4px;">${d.name}（点击查看各单位明细）</div>`,
              `<div>审定/累计金额：<b>${d.amountText}</b></div>`,
              `<div>实际拨付：<b>${d.actualPayText}</b></div>`,
              `<div>本环节项目：<b>${d.projectCount} 个</b></div>`,
              `<div>系统内审批时长：<b>${this.formatDays(d.systemApprovalDays)}</b>（规定 ${d.limitDays} 天）</div>`,
              `<div>约定 / 实际累计拨付率：<b>${d.agreedRate} / ${d.actualRate}</b></div>`
            ].join('');
          }
        },
        grid: {
          left: 8,
          right: 8,
          top: 10,
          bottom: totalCount > 13 ? 28 : 8
        },
        dataZoom:
          totalCount > 13
            ? [
                {
                  type: 'slider',
                  xAxisIndex: 0,
                  bottom: 2,
                  height: 12,
                  startValue: 0,
                  endValue: visibleCount - 1,
                  zoomLock: true,
                  showDetail: false,
                  brushSelect: false,
                  borderColor: '#dde5e0',
                  fillerColor: 'rgba(45, 90, 67, 0.25)'
                },
                {
                  type: 'inside',
                  xAxisIndex: 0,
                  zoomOnMouseWheel: false,
                  moveOnMouseWheel: true
                }
              ]
            : [],
        xAxis: { type: 'value', min: -0.5, max: totalCount - 0.5, show: false },
        yAxis: { type: 'value', min: 0, max: 100, show: false },
        series: [
          {
            type: 'custom',
            coordinateSystem: 'cartesian2d',
            renderItem: (params, api) => {
              const idx = params.dataIndex;
              const raw = nodes[idx];
              const center = api.coord([idx, 50]);
              const slotW = api.size([1, 0])[0];
              // 节点间隙随槽位宽自适应：节点少时最大 MAX_GAP，节点多时最小 MIN_GAP；
              // 卡片宽 = 槽位宽 - 间隙，整条链横向仍正好铺满父容器
              const MIN_GAP = 16;
              const MAX_GAP = 50;
              const BASE_CARD_W = 110;
              const MIN_CARD_W = 78;
              const gap = Math.max(MIN_GAP, Math.min(MAX_GAP, slotW - BASE_CARD_W));
              const cardW = Math.max(MIN_CARD_W, slotW - gap);
              const cardH = 142;
              const x = center[0] - cardW / 2;
              const y = 10;
              const children = [];

              if (idx < totalCount - 1) {
                const nextCenter = api.coord([idx + 1, 50]);
                const x1 = x + cardW + 1;
                const x2 = nextCenter[0] - cardW / 2 - 2;
                const midY = y + cardH / 2;
                if (x2 > x1 + 2) {
                  children.push(
                    {
                      type: 'line',
                      silent: true,
                      shape: { x1, y1: midY, x2: x2 - 5, y2: midY },
                      style: { stroke: '#9db3a7', lineWidth: 1.3 }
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

              if (raw.nodeType === 'summary') {
                const s = raw.summary;
                children.push(
                  { type: 'rect', shape: { x, y, width: cardW, height: cardH, r: 7 }, style: { fill: '#1f4634' } },
                  { type: 'text', style: { text: '全部项目', x: center[0], y: y + 18, textAlign: 'center', fill: '#fff', font: 'bold 11.5px "Microsoft YaHei", sans-serif' } },
                  { type: 'text', style: { text: `${s.totalProj} 个`, x: center[0], y: y + 38, textAlign: 'center', fill: '#fff', font: 'bold 13px "Microsoft YaHei", sans-serif' } },
                  { type: 'text', style: { text: `在建 ${s.buildingProj} · 完工 ${s.completedProj}`, x: center[0], y: y + 57, textAlign: 'center', fill: 'rgba(255,255,255,0.85)', font: '9px "Microsoft YaHei", sans-serif' } },
                  { type: 'text', style: { text: '全局审批偏离度', x: center[0], y: y + 76, textAlign: 'center', fill: 'rgba(255,255,255,0.92)', font: '9.5px "Microsoft YaHei", sans-serif' } },
                  { type: 'text', style: { text: `${s.globalDev}%`, x: center[0], y: y + 92, textAlign: 'center', fill: '#ffd9a8', font: 'bold 11.5px "Microsoft YaHei", sans-serif' } },
                  { type: 'text', style: { text: '全局超时率', x: center[0], y: y + 112, textAlign: 'center', fill: 'rgba(255,255,255,0.92)', font: '9.5px "Microsoft YaHei", sans-serif' } },
                  { type: 'text', style: { text: `${s.globalLate}%`, x: center[0], y: y + 128, textAlign: 'center', fill: '#f6c3b3', font: 'bold 11.5px "Microsoft YaHei", sans-serif' } }
                );
                return { type: 'group', children };
              }

              if (raw.nodeType === 'completed') {
                const s = raw.summary;
                children.push(
                  { type: 'rect', shape: { x, y, width: cardW, height: cardH, r: 7 }, style: { fill: '#eef4f1', stroke: '#7ba88f', lineWidth: 1.2, lineDash: [4, 3] } },
                  { type: 'text', style: { text: '已完工', x: center[0], y: y + 20, textAlign: 'center', fill: '#1f4634', font: 'bold 11.5px "Microsoft YaHei", sans-serif' } },
                  { type: 'text', style: { text: `${s.completedProj} 个项目`, x: center[0], y: y + 44, textAlign: 'center', fill: '#2d5a43', font: '10.5px "Microsoft YaHei", sans-serif' } },
                  { type: 'line', shape: { x1: x + 14, y1: y + 72, x2: x + cardW - 14, y2: y + 72 }, style: { stroke: '#cfe0d6', lineWidth: 1 } },
                  { type: 'text', style: { text: '已历经全部环节', x: center[0], y: y + 94, textAlign: 'center', fill: '#4a7c5d', font: '9px "Microsoft YaHei", sans-serif' } },
                  { type: 'text', style: { text: `系统内平均 ${Number(s.completedAvgDays || 82).toFixed(1)} 天`, x: center[0], y: y + 112, textAlign: 'center', fill: '#9db3a7', font: '9px "Microsoft YaHei", sans-serif' } }
                );
                return { type: 'group', children };
              }

              const d = raw.stepData;
              children.push(
                {
                  type: 'rect',
                  shape: { x, y, width: cardW, height: cardH, r: 7 },
                  style: { fill: '#e8f3ec', stroke: '#7ba88f', lineWidth: 1.2 },
                  emphasis: { style: { stroke: '#2d5a43', lineWidth: 2, fill: '#dfeee5' } }
                },
                { type: 'text', style: { text: d.name, x: center[0], y: y + 20, textAlign: 'center', fill: '#1f4634', font: 'bold 11.5px "Microsoft YaHei", sans-serif' } },
                { type: 'text', style: { text: d.amountText, x: center[0], y: y + 40, textAlign: 'center', fill: '#2d5a43', font: '10px "Microsoft YaHei", sans-serif' } },
                { type: 'text', style: { text: `实际拨付 ${d.actualPayText}`, x: center[0], y: y + 58, textAlign: 'center', fill: '#4a7c5d', font: '9.5px "Microsoft YaHei", sans-serif' } },
                { type: 'line', shape: { x1: x + 14, y1: y + 73, x2: x + cardW - 14, y2: y + 73 }, style: { stroke: '#cfe0d6', lineWidth: 1 } },
                { type: 'text', style: { text: `本环节项目 ${d.projectCount} 个`, x: center[0], y: y + 92, textAlign: 'center', fill: '#4a7c5d', font: '9.5px "Microsoft YaHei", sans-serif' } },
                { type: 'text', style: { text: `系统内审批 ${this.formatDays(d.systemApprovalDays)}`, x: center[0], y: y + 110, textAlign: 'center', fill: '#9db3a7', font: '9px "Microsoft YaHei", sans-serif' } },
                { type: 'text', style: { text: `约定累计拨付率 ${d.agreedRate}`, x: center[0], y: y + cardH + 15, textAlign: 'center', fill: '#4a7c5d', font: '8.5px "Microsoft YaHei", sans-serif' } },
                { type: 'text', style: { text: `实际累计拨付率 ${d.actualRate}`, x: center[0], y: y + cardH + 29, textAlign: 'center', fill: '#2d5a43', font: '8.5px "Microsoft YaHei", sans-serif' } });
            return { type: 'group', children };
        },
        data: nodes.map((raw, idx) => ({ value: [idx, 50], raw }))
    }]
};
this.chainChart.setOption(option, true);
},
    tableRowClassName({ row }) {
      return row.isSum ? 'sum-row' : '';
    },

    handleStepItemClick(step) {
      this.openStepDetailModal(step);
    },

    openStepDetailModal(step) {
      if (!step) return;
      const list = step.unitDetails || [];
      const n = list.length || 1;
      const sumDur = list.reduce((a, b) => a + Number(b.avgDuration || 0), 0);
      const sumRate = list.reduce((a, b) => a + Number(b.lateRate || 0), 0);
      const avgDur = sumDur / n;
      const avgDev = step.limitDays > 0 ? (avgDur / step.limitDays - 1) * 100 : 0;

      this.modalType = 'stepDetail';
      this.modalTitle = `「${step.name}」环节 · 各单位审批明细`;
      this.modalSub = `当前规定时限/合同约定时限 ${step.limitDays} 天 ｜ 偏离度＝平均审批时长 ÷ 规定时限 − 1 ｜ 正处该环节项目 ${step.projectCount} 个`;
      this.modalFirstColLabel = '单位';
      this.modalNote =
        '平均审批时长为系统内「申请—审核—审批」时长（当月口径），单元格下方 ▲/▼ 为较上月变化量（pp＝百分点，▲ 上升 / ▼ 下降）。偏离度＞0 为超时，＜0 为提前；已完工项目已历经全部环节，不计入审批时长考核。';
      this.modalRows = [
        ...list.map((u) => ({
          label: u.unitName,
          avgDuration: u.avgDuration,
          limitDays: u.limitDays,
          deviation: u.deviation,
          deviationDelta: u.deviationDelta,
          lateRate: u.lateRate,
          lateDelta: u.lateDelta,
          isSum: false
        })),
        {
          label: '合计/均值',
          avgDuration: avgDur,
          limitDays: step.limitDays,
          deviation: avgDev,
          lateRate: sumRate / n,
          isSum: true
        }
      ];
      this.dialogVisible = true;
    },

    openStepSummaryModal() {
      const list = this.stepStats || [];
      if (!list.length) return;
      const sDur = list.reduce((a, b) => a + Number(b.systemApprovalDays || 0), 0);
      const sLim = list.reduce((a, b) => a + Number(b.limitDays || 0), 0);
      const sOver = list.reduce((a, b) => a + Number(b.lateRate || 0), 0);
      const wAll = sLim > 0 ? (sDur / sLim - 1) * 100 : 0;

      this.modalType = 'step';
      this.modalTitle = '各环节审批情况 · 明细';
      this.modalSub = `偏离度＝平均审批时长 ÷ 规定时限/合同约定时限 − 1；全局审批偏离度 ${this.summary.globalDev}%（${sDur.toFixed(1)} 天 / ${sLim.toFixed(1)} 天）｜ ▲/▼ 为较上月变化`;
      this.modalFirstColLabel = '环节';
      this.modalNote = '';
      this.modalRows = [
        ...list.map((d) => ({
          label: d.name,
          avgDuration: d.systemApprovalDays,
          limitDays: d.limitDays,
          deviation: d.deviation,
          deviationDelta: d.deviationDelta,
          lateRate: d.lateRate,
          lateDelta: d.lateDelta,
          isSum: false
        })),
        {
          label: '合计/均值（时长加权）',
          avgDuration: sDur,
          limitDays: sLim,
          deviation: wAll,
          lateRate: sOver / list.length,
          isSum: true
        }
      ];
      this.dialogVisible = true;
    },

    openUnitSummaryModal() {
      const list = this.unitStats || [];
      if (!list.length) return;
      const nU = list.length;
      const sumDur = list.reduce((a, b) => a + Number(b.avgDuration || 0), 0);
      const sumLim = list.reduce((a, b) => a + Number(b.limitDays || 0), 0);
      const sumOver = list.reduce((a, b) => a + Number(b.lateRate || 0), 0);
      const wDev = sumLim > 0 ? (sumDur / sumLim - 1) * 100 : 0;

      this.modalType = 'unit';
      this.modalTitle = '各单位审批情况 · 明细';
      this.modalSub = '偏离度＝平均审批时长 ÷ 规定时限/合同约定时限 − 1；＞0 滞后，＜0 提前；＞10% 视为审批效率异常 ｜ ▲/▼ 为较上月变化';
      this.modalFirstColLabel = '单位';
      this.modalNote = '';
      this.modalRows = [
        ...list.map((u) => ({
          label: u.name,
          avgDuration: u.avgDuration,
          limitDays: u.limitDays,
          deviation: u.deviation,
          deviationDelta: u.deviationDelta,
          lateRate: u.lateRate,
          lateDelta: u.lateDelta,
          isSum: false
        })),
        {
          label: '合计/均值',
          avgDuration: sumDur / nU,
          limitDays: sumLim / nU,
          deviation: wDev,
          lateRate: sumOver / nU,
          isSum: true
        }
      ];
      this.dialogVisible = true;
    }
  }
};
</script>

<style scoped>
.global-supervision-page {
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
  padding: 13px 16px 10px;
  box-shadow: 0 1px 3px rgba(31, 70, 52, 0.06);
  margin-bottom: 12px;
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
  white-space: nowrap;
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
  flex-shrink: 0;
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
.chain-echarts-box {
  width: 100%;
  height: 215px;
  margin-top: 6px;
}
.grid-two-col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.grid-two-col > .card {
  margin-bottom: 0;
  min-width: 0;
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
.delta-sub {
  font-size: 10.5px;
  font-weight: 600;
  margin-top: 2px;
}
.modal-note {
  font-size: 12px;
  color: #6f7d76;
  margin-top: 10px;
  line-height: 1.8;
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
@media (max-width: 1024px) {
  .grid-two-col {
    grid-template-columns: 1fr;
  }
}
</style>
