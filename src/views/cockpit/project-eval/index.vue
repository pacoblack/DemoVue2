<template>
  <div v-loading="loading" class="project-eval-page">
    <div class="page-title">项目态势-评价链 · {{ projectName || `${projectId}工程` }}</div>

    <empty-state
      v-if="!loading && (!unitCards || !unitCards.length)"
      text="当前项目暂无评价链数据"
      sub-text="可切换其他项目或检查考核评分数据同步状态"
      height="380px"
      :show-retry="true"
      @retry="loadData"
    />

    <!-- 三卡片布局：左上扣分规则 + 左下加分规则 + 右侧七类单位评分卡（上下与左右对齐） -->
    <div v-else class="three-card-layout">
      <!-- 1. 左上：扣分规则情况 -->
      <div class="card area-deduct">
        <div class="card-head">
          <h4>扣分规则情况</h4>
          <button type="button" class="btn-mini" @click="openDeductRuleModal">详情 ▸</button>
        </div>
        <div class="note">（汇总全部单位扣分事件，按该事件总扣分分值从多到少取前 5 条）</div>
        <div ref="deductChartEl" class="rule-echarts-box"></div>
      </div>

      <!-- 2. 左下：加分规则情况 -->
      <div class="card area-bonus">
        <div class="card-head">
          <h4>加分规则情况</h4>
          <button type="button" class="btn-mini" @click="openBonusDetailModal">详情 ▸</button>
        </div>
        <div class="note">
          （本项目累计加分 +{{ bonusTotalPoints }} 分；取前 5 条规则；加分与扣分对称计入综合评分，月度封顶 10 分、总分封顶 100 分）
        </div>
        <div ref="bonusChartEl" class="rule-echarts-box"></div>
      </div>

      <!-- 3. 右侧跨两行：七类单位评分卡（上沿对齐扣分规则，下沿对齐加分规则） -->
      <div class="card area-unit">
        <div class="card-head">
          <h4>
            七类单位评分卡
            <span v-if="activeUnit && !activeUnit.isCombo" class="warn-tag">
              需处理预警 {{ activeUnit.warnCount }} 条
            </span>
            <span v-else-if="activeUnit && activeUnit.isCombo" class="combo-tag">
              四方单位评分之和 ÷ 4
            </span>
          </h4>
          <button
            v-if="activeUnit && !activeUnit.isCombo"
            type="button"
            class="btn-mini"
            @click="openUnitScoreModal(activeUnit)"
          >
            {{ activeUnit.name.replace('评分卡', '') }}规则汇总 ▸
          </button>
        </div>
        <div class="note">
          （点击左侧各单位卡片切换查看多维评分雷达图；选中单类单位后可点击右上角查看具体扣分明细）
        </div>
        <div class="unit-radar-body">
          <eval-radar-chart
            :show-list="true"
            :multi-axes="sevenUnitCards"
            chart-height="100%"
            radius="62%"
            :font-size="11"
            line-color="#2d5a43"
            @select-change="handleUnitSelect"
          />
        </div>
      </div>
    </div>

    <!-- 弹窗 1：单类单位评分规则汇总 -->
    <el-dialog
      :visible.sync="unitDialogVisible"
      width="780px"
      top="6vh"
      custom-class="cockpit-dialog"
      append-to-body
    >
      <div slot="title" class="dialog-header">
        <div class="d-title">评分规则汇总</div>
        <div class="d-sub">{{ unitModalSub }}</div>
      </div>

      <el-table
        :data="unitRuleRows"
        border
        size="small"
        max-height="460"
        :span-method="unitRuleSpanMethod"
        :row-class-name="tableRowClassName"
        class="cockpit-table"
      >
        <el-table-column prop="dim" label="评分维度" min-width="115" />
        <el-table-column prop="rule" label="评分规则" min-width="195" show-overflow-tooltip />
        <el-table-column prop="singleScore" label="单次评分" align="center" width="85">
          <template slot-scope="{ row }">
            <span class="val-red">{{ row.singleScore }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="count" label="该项目发生次数" align="center" width="115" />
        <el-table-column prop="ruleTotalText" label="规则总评分" align="center" width="105">
          <template slot-scope="{ row }">
            <span :class="row.isSum ? '' : 'val-red'">{{ row.ruleTotalText }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="dimTotalText" label="维度总评分" align="center" width="110">
          <template slot-scope="{ row }">
            <span :class="row.isSum ? '' : 'val-red'" style="font-weight: bold;">{{ row.dimTotalText }}</span>
          </template>
        </el-table-column>
      </el-table>

      <div slot="footer" class="dialog-footer">
        <el-button size="small" class="btn-close-modal" @click="unitDialogVisible = false">关闭本页</el-button>
      </div>
    </el-dialog>

    <!-- 弹窗 2：扣分 / 加分规则明细弹窗 -->
    <el-dialog
      :visible.sync="ruleDialogVisible"
      width="820px"
      top="6vh"
      custom-class="cockpit-dialog"
      append-to-body
    >
      <div slot="title" class="dialog-header">
        <div class="d-title">{{ ruleModalTitle }}</div>
        <div class="d-sub">{{ ruleModalSub }}</div>
      </div>

      <el-table
        :data="ruleModalRows"
        border
        size="small"
        max-height="460"
        :row-class-name="tableRowClassName"
        class="cockpit-table"
      >
        <el-table-column prop="index" label="序号" align="center" width="60" />
        <el-table-column prop="unit" :label="ruleModalType === 'deduct' ? '扣分单位' : '加分单位'" width="110" />
        <el-table-column prop="dim" :label="ruleModalType === 'deduct' ? '扣分维度' : '加分维度'" width="115" />
        <el-table-column prop="rule" :label="ruleModalType === 'deduct' ? '扣分规则' : '加分规则'" min-width="200" show-overflow-tooltip />
        <el-table-column prop="scoreText" :label="ruleModalType === 'deduct' ? '扣分分值' : '加分分值'" align="center" width="85">
          <template slot-scope="{ row }">
            <span :class="ruleModalType === 'deduct' ? 'val-red' : 'val-green'">{{ row.scoreText }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="count" :label="ruleModalType === 'deduct' ? '扣分次数' : '加分次数'" align="center" width="85" />
        <el-table-column prop="totalText" :label="ruleModalType === 'deduct' ? '总扣分（分）' : '总加分（分）'" align="center" width="105">
          <template slot-scope="{ row }">
            <b>{{ row.totalText }}</b>
          </template>
        </el-table-column>
      </el-table>

      <div slot="footer" class="dialog-footer">
        <el-button size="small" class="btn-close-modal" @click="ruleDialogVisible = false">关闭本页</el-button>
      </div>
    </el-dialog>
  </div>
</template>
<script>
import * as echarts from 'echarts';
import { fetchProjectEvalData } from '@/api/cockpit';
import EmptyState from '@/components/cockpit/EmptyState.vue';
import EvalRadarChart from '@/components/cockpit/EvalRadarChart.vue';

export default {
  name: 'ProjectEvalPage',
  components: {
    EmptyState,
    EvalRadarChart
  },
  props: {
    projectId: {
      type: String,
      default: '11060331'
    },
    mockMode: {
      type: String,
      default: 'normal'
    }
  },
  data() {
    return {
      loading: false,
      projectName: '',
      unitCards: [],
      activeUnitIndex: 0,
      deductChartList: [],
      bonusList: [],
      deductChart: null,
      bonusChart: null,
      // 单位评分规则弹窗
      unitDialogVisible: false,
      unitModalSub: '',
      unitRuleRows: [],
      // 扣分/加分规则明细弹窗
      ruleDialogVisible: false,
      ruleModalType: 'deduct',
      ruleModalTitle: '',
      ruleModalSub: '',
      ruleModalRows: []
    };
  },
  computed: {
    bonusTotalPoints() {
      return (this.bonusList || []).reduce((acc, d) => acc + Number(d.total || 0), 0);
    },
    // 过滤掉项目综合评分卡，仅保留七类参建单位
    sevenUnitCards() {
      return (this.unitCards || []).filter((u) => !u.isCombo);
    },
    activeUnit() {
      if (!this.sevenUnitCards.length) return null;
      return this.sevenUnitCards[this.activeUnitIndex] || this.sevenUnitCards[0];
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
    if (this.deductChart) {
      this.deductChart.dispose();
      this.deductChart = null;
    }
    if (this.bonusChart) {
      this.bonusChart.dispose();
      this.bonusChart = null;
    }
  },
  methods: {
    handleUnitSelect({ index }) {
      this.activeUnitIndex = index;
    },
    handleResize() {
      if (this.deductChart) this.deductChart.resize();
      if (this.bonusChart) this.bonusChart.resize();
    },
    tableRowClassName({ row }) {
      return row.isSum ? 'sum-row' : '';
    },
    async loadData() {
      this.loading = true;
      try {
        const res = await fetchProjectEvalData({
          projectId: this.projectId,
          mockMode: this.mockMode
        });
        this.projectName = res.projectName || '';
        this.unitCards = res.unitCards || [];
        this.activeUnitIndex = 0;
        this.deductChartList = res.deductChartList || [];
        this.bonusList = res.bonusList || [];

        this.$nextTick(() => {
          this.renderCompareChart('deductChart', 'deductChartEl', {
            yName: '扣分分值（分）',
            leftLegend: '该事件在所有项目中的平均扣分分值',
            rightLegend: '该事件在该项目中的总扣分分值',
            items: (this.deductChartList || []).map((d) => ({
              label: d.name,
              fullTitle: d.name,
              allAvg: Number(d.allAvg || 0),
              projTotal: Number(d.projectTotal || 0)
            }))
          });

          this.renderCompareChart('bonusChart', 'bonusChartEl', {
            yName: '加分分值（分）',
            leftLegend: '该规则在所有项目中的平均加分分值',
            rightLegend: '该规则在该项目中的总加分分值',
            items: (this.bonusList || []).map((d) => ({
              label: d.label,
              fullTitle: d.full,
              allAvg: Number(d.allAvg || 0),
              projTotal: Number(d.total || 0)
            }))
          });
        });
      } catch (e) {
        this.$message.error('加载项目评价链数据失败');
        this.unitCards = [];
      } finally {
        this.loading = false;
      }
    },

    wrapRuleLabel(str, perLine = 6) {
      if (!str) return '';
      const out = [];
      let i = 0;
      while (i < str.length) {
        let cut = Math.min(perLine, str.length - i);
        if (i + cut < str.length && /\d/.test(str.charAt(i + cut - 1)) && /\d/.test(str.charAt(i + cut))) {
          cut -= 1;
        }
        out.push(str.substr(i, cut));
        i += cut;
      }
      if (out.length > 1 && out[out.length - 1].length <= 2) {
        const last = out.pop();
        const prev = out.pop();
        const take = Math.ceil((prev.length + last.length) / 2);
        out.push(prev.substr(0, take), prev.substr(take) + last);
      }
      return out.join('\n');
    },

    renderCompareChart(chartKey, refName, cfg) {
      const el = this.$refs[refName];
      const items = cfg.items || [];
      if (!items.length || !el) {
        if (this[chartKey]) {
          this[chartKey].dispose();
          this[chartKey] = null;
        }
        return;
      }

      if (!this[chartKey]) {
        this[chartKey] = echarts.init(el);
      }

      const option = {
        animationDuration: 350,
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
          confine: true,
          backgroundColor: 'rgba(31, 70, 52, 0.95)',
          borderColor: '#1f4634',
          textStyle: { color: '#fff', fontSize: 11.5 },
          formatter: (params) => {
            if (!params || !params.length) return '';
            const item = items[params[0].dataIndex];
            if (!item) return '';
            return [
              `<div style="font-weight:bold;margin-bottom:4px;max-width:260px;white-space:normal;">${item.fullTitle}</div>`,
              `<div>所有项目平均分值：<b>${item.allAvg} 分</b></div>`,
              `<div>本项目累计分值：<b>${item.projTotal} 分</b></div>`
            ].join('');
          }
        },
        legend: {
          bottom: 2,
          left: 'center',
          orient: 'vertical',
          itemWidth: 9,
          itemHeight: 9,
          itemGap: 4,
          textStyle: { color: '#6f7d76', fontSize: 9.5 },
          data: [cfg.leftLegend, cfg.rightLegend]
        },
        grid: {
          left: 44,
          right: 14,
          top: 22,
          bottom: 84
        },
        xAxis: {
          type: 'category',
          data: items.map((d) => d.label),
          axisLine: { lineStyle: { color: '#e5eae7' } },
          axisTick: { show: false },
          axisLabel: {
            color: '#6f7d76',
            fontSize: 9.5,
            interval: 0,
            lineHeight: 12,
            formatter: (val) => this.wrapRuleLabel(val, 6)
          }
        },
        yAxis: {
          type: 'value',
          name: cfg.yName,
          nameLocation: 'middle',
          nameGap: 30,
          nameTextStyle: { color: '#6f7d76', fontSize: 10 },
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { color: '#6f7d76', fontSize: 10 },
          splitLine: { lineStyle: { color: '#e5eae7', type: 'dashed' } }
        },
        series: [
          {
            name: cfg.leftLegend,
            type: 'bar',
            barMaxWidth: 18,
            barGap: '20%',
            itemStyle: { color: '#4a7c5d', borderRadius: [3, 3, 0, 0] },
            label: {
              show: true,
              position: 'top',
              fontSize: 9.5,
              fontWeight: 'bold',
              color: '#1f4634'
            },
            data: items.map((d) => d.allAvg)
          },
          {
            name: cfg.rightLegend,
            type: 'bar',
            barMaxWidth: 18,
            itemStyle: { color: '#d9a34a', borderRadius: [3, 3, 0, 0] },
            label: {
              show: true,
              position: 'top',
              fontSize: 9.5,
              fontWeight: 'bold',
              color: '#8a5a12'
            },
            data: items.map((d) => d.projTotal)
          }
        ]
      };

      this[chartKey].setOption(option, true);
    },
    // 1. 查看选中单位评分规则汇总
    openUnitScoreModal(unit) {
      if (!unit || !unit.rules) return;
      const dimOrder = [];
      const dimMap = {};
      unit.rules.forEach((r) => {
        if (!dimMap[r.dim]) {
          dimMap[r.dim] = [];
          dimOrder.push(r.dim);
        }
        dimMap[r.dim].push(r);
      });

      const rows = [];
      let allTotal = 0;

      dimOrder.forEach((dimName) => {
        const group = dimMap[dimName];
        const dimTotal = group.reduce(
          (acc, r) => acc + Math.abs(Number(r.singleScore)) * Number(r.count || 1),
          0
        );
        allTotal += dimTotal;

        group.forEach((r, rIdx) => {
          const ruleTotal = Math.abs(Number(r.singleScore)) * Number(r.count || 1);
          rows.push({
            dim: dimName,
            rule: r.rule,
            singleScore: String(r.singleScore),
            count: Number(r.count || 1),
            ruleTotalText: `−${ruleTotal}`,
            dimTotalText: `−${dimTotal}`,
            rowSpan: rIdx === 0 ? group.length : 0,
            isSum: false
          });
        });
      });

      rows.push({
        dim: '合计（按全部维度）',
        rule: '',
        singleScore: '',
        count: '',
        ruleTotalText: '—',
        dimTotalText: `−${allTotal}`,
        rowSpan: 1,
        isSum: true
      });

      this.unitModalSub = `${unit.name.replace('评分卡', '')} · 当前评分 ${unit.score} 分 · 评分规则汇总如下`;
      this.unitRuleRows = rows;
      this.unitDialogVisible = true;
    },

    unitRuleSpanMethod({ row, columnIndex }) {
      if (row.isSum) {
        if (columnIndex === 0) return;
        if (columnIndex >= 1 && columnIndex <= 3) return [0, 0];
        return [1, 1];
      }
      if (columnIndex === 0 || columnIndex === 5) {
        return row.rowSpan > 0 ? [row.rowSpan, 1] : [0, 0];
      }
      return;
    },

    // 2. 扣分规则情况「详情」
    openDeductRuleModal() {
      const flat = [];
      (this.unitCards || []).forEach((u) => {
        if (u.isCombo || !u.rules) return;
        u.rules.forEach((r) => {
          const cnt = Number(r.count || 1);
          const tot = Math.abs(Number(r.singleScore)) * cnt;
          flat.push({
            unit: u.name.replace('评分卡', ''),
            dim: r.dim,
            rule: r.rule,
            scoreText: String(r.singleScore),
            count: cnt,
            total: tot,
            totalText: String(tot)
          });
        });
      });

      flat.sort((a, b) => b.total - a.total);
      const top5 = flat.slice(0, 5).map((item, idx) => ({
        ...item,
        index: idx + 1,
        isSum: false
      }));

      const sumTotal = top5.reduce((acc, item) => acc + item.total, 0);
      top5.push({
        index: '合计',
        unit: '（前 5 条）',
        dim: '',
        rule: '',
        scoreText: '',
        count: '',
        totalText: String(sumTotal),
        isSum: true
      });

      this.ruleModalType = 'deduct';
      this.ruleModalTitle = '扣分规则情况明细';
      this.ruleModalSub = '本项目扣分总分最高的前 5 条规则及扣分单位 · 从高到低排序';
      this.ruleModalRows = top5;
      this.ruleDialogVisible = true;
    },

    // 3. 加分规则情况「详情」
    openBonusDetailModal() {
      const sorted = [...(this.bonusList || [])]
        .sort((a, b) => Number(b.total || 0) - Number(a.total || 0))
        .slice(0, 5);

      const rows = sorted.map((d, idx) => ({
        index: idx + 1,
        unit: d.unit,
        dim: d.dim,
        rule: d.full,
        scoreText: `+${d.pts}`,
        count: d.cnt,
        totalText: `+${d.total}`,
        isSum: false
      }));

      const sumTotal = sorted.reduce((acc, d) => acc + Number(d.total || 0), 0);
      rows.push({
        index: '合计',
        unit: '（前 5 条）',
        dim: '',
        rule: '',
        scoreText: '',
        count: '',
        totalText: `+${sumTotal}`,
        isSum: true
      });

      this.ruleModalType = 'bonus';
      this.ruleModalTitle = '加分规则情况明细';
      this.ruleModalSub = '本项目加分分值最高的前 5 条规则及加分单位 · 从高到低排序';
      this.ruleModalRows = rows;
      this.ruleDialogVisible = true;
    }
  }
};
</script>
<style scoped>
.project-eval-page {
  width: 100%;
  padding: 20px 28px 26px;
  background: #f4f7f5;
  color: #3a3a3a;
  font-size: 14px;
}

.page-title {
  font-size: 20px;
  font-weight: bold;
  color: #1f4634;
  margin-bottom: 16px;
}

/* 三卡片网格：左上扣分、左下加分、右侧跨两行严格对齐 */
.three-card-layout {
  display: grid;
  grid-template-columns: 440px minmax(0, 1fr);
  grid-template-rows: 1fr 1fr;
  grid-template-areas:
    "deduct unit"
    "bonus  unit";
  gap: 16px;
  align-items: stretch;
}

.area-deduct {
  grid-area: deduct;
}

.area-bonus {
  grid-area: bonus;
}

.area-unit {
  grid-area: unit;
}

.card {
  background: #fff;
  border: 1px solid #dde5e0;
  border-radius: 6px;
  box-shadow: 0 1px 3px rgba(31, 70, 52, 0.06);
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
  flex-shrink: 0;
}

.card-head h4 {
  font-size: 14.5px;
  color: #1f4634;
  font-weight: bold;
  display: flex;
  align-items: center;
  gap: 8px;
}

.warn-tag {
  font-size: 11px;
  font-weight: normal;
  color: #a8501f;
  background: #fdf3ed;
  border: 1px solid #f4d6c4;
  padding: 1px 7px;
  border-radius: 3px;
}

.combo-tag {
  font-size: 11px;
  font-weight: normal;
  color: #2d5a43;
  background: #eef5f1;
  border: 1px solid #cfe0d6;
  padding: 1px 7px;
  border-radius: 3px;
}

.note {
  font-size: 11px;
  color: #6f7d76;
  margin-bottom: 6px;
  line-height: 1.5;
  flex-shrink: 0;
}

.btn-mini {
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

.btn-mini:hover {
  background: #1f4634;
}

.rule-echarts-box {
  width: 100%;
  flex: 1;
  min-height: 245px;
}

.unit-radar-body {
  flex: 1;
  min-height: 0;
  margin-top: 4px;
  display: flex;
  flex-direction: column;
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

.val-red {
  color: #a8501f;
  font-weight: bold;
}

.val-green {
  color: #1f7a46;
  font-weight: bold;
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
  background: #1f4634 !important;
  color: #ffffff !important;
  font-weight: normal;
}

::v-deep .cockpit-table .sum-row td {
  background: #eef5f0 !important;
  font-weight: bold;
  color: #2d5a43;
}

@media (max-width: 1150px) {
  .three-card-layout {
    grid-template-columns: 1fr;
    grid-template-rows: auto;
    grid-template-areas:
      "deduct"
      "bonus"
      "unit";
  }
  .unit-radar-body {
    height: 380px;
  }
}
</style>
