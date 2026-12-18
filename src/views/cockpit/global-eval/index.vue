<template>
  <div v-loading="loading" class="global-eval-page">
    <empty-state
      v-if="!loading && (!unitCards || !unitCards.length)"
      text="当前数据范围暂无评价链数据"
      sub-text="可切换其他数据范围或检查考核评分任务状态"
      height="380px"
      :show-retry="true"
      @retry="loadData"
    />

    <template v-else>
      <!-- 上排 5 卡：项目综合评分 | 项目波段分布 | 扣分规则 | 加分规则 | 项目红黑榜 -->
      <div class="top-five-grid">
        <!-- 1. 项目综合评分卡 -->
        <div class="card">
          <div class="card-head">
            <h3>项目综合评分卡</h3>
          </div>
          <div class="score-header">
            <span class="big-score">{{ Number(overview.avgScore || 0).toFixed(2) }}</span>
            <span class="score-sub">分 · 全局平均</span>
            <span class="score-delta" :class="{ down: overview.isDown }">{{ overview.deltaText }}</span>
            <span class="score-warn">低于 90 分 {{ overview.below90Count }} 个</span>
          </div>
          <eval-radar-chart
            :axes="overview.axes"
            chart-height="175px"
            radius="58%"
            line-color="#2d5a43"
          />
        </div>

        <!-- 2. 项目波段分布情况 -->
        <div class="card">
          <div class="card-head">
            <h3>项目波段分布情况</h3>
            <button type="button" class="btn-detail" @click="openDistModal">详情 ▸</button>
          </div>
          <div ref="distChartEl" class="mini-echarts-box"></div>
        </div>

        <!-- 3. 扣分规则情况 -->
        <div class="card">
          <div class="card-head">
            <h3>扣分规则情况</h3>
            <div class="head-right">
              <div class="legend">
                <span><i style="background:#4a7c5d"></i>总扣分</span>
                <span><i style="background:#d9a34a"></i>平均</span>
              </div>
              <button type="button" class="btn-detail" @click="openDeductModal">详情 ▸</button>
            </div>
          </div>
          <div ref="deductChartEl" class="mini-echarts-box"></div>
        </div>

        <!-- 4. 加分规则情况 -->
        <div class="card">
          <div class="card-head">
            <h3>加分规则情况</h3>
            <div class="head-right">
              <div class="legend">
                <span><i style="background:#2d9d5f"></i>总加分</span>
                <span><i style="background:#d9a34a"></i>平均</span>
              </div>
              <button type="button" class="btn-detail" @click="openBonusModal">详情 ▸</button>
            </div>
          </div>
          <div ref="bonusChartEl" class="mini-echarts-box"></div>
        </div>

        <!-- 5. 项目红黑榜 -->
        <div class="card">
          <div class="card-head">
            <h3>项目红黑榜</h3>
          </div>
          <div class="rank-body">
            <div class="rank-group-title red">红榜 · 得分 TOP3</div>
            <div v-for="(item, idx) in redList" :key="`red-${idx}`" class="rank-row">
              <span class="tag red">TOP{{ idx + 1 }}</span>
              <span class="r-name" :title="item.name">{{ item.name }}</span>
              <span class="r-score red">{{ Number(item.score).toFixed(1) }}</span>
            </div>

            <div class="rank-group-title black">黑榜 · 得分末 3 位</div>
            <div v-for="(item, idx) in blackList" :key="`blk-${idx}`" class="rank-row">
              <span class="tag black">末{{ idx + 1 }}</span>
              <span class="r-name" :title="item.name">{{ item.name }}</span>
              <span class="r-score black">{{ Number(item.score).toFixed(1) }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 下排：七类单位评分卡 -->
      <div class="card" style="margin-top: 12px;">
        <div class="card-head">
          <h3>
            七类单位评分卡
            <span class="note">（点击各单位评分数值可查看该类单位评分规则汇总）</span>
          </h3>
        </div>
        <div class="unit-cards-grid">
          <div v-for="(u, idx) in unitCards" :key="u.name" class="u-card">
            <h4>{{ u.name }}评分卡</h4>
            <div
              class="u-score"
              :class="{ dn: Number(u.score) < 90 }"
              @click="openUnitRuleModal(u, idx)"
            >
              {{ Number(u.score).toFixed(2) }}
            </div>
            <div class="u-warn">累计预警 {{ Number(u.warnCount || 0).toLocaleString() }} 条</div>
            <eval-radar-chart
              :axes="u.axes"
              chart-height="155px"
              radius="52%"
              :font-size="9"
            />
          </div>
        </div>
      </div>
    </template>

    <!-- 详情下钻弹窗 -->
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

      <!-- 模式 A：常规汇总表格（波段分布 / 扣分规则 / 加分规则） -->
      <el-table
        v-if="modalType === 'table'"
        :data="modalTableRows"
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
          :align="cIdx === 0 || col.includes('规则') || col.includes('单位') ? 'left' : 'center'"
          min-width="95"
          show-overflow-tooltip
        />
      </el-table>

      <!-- 模式 B：单位评分规则汇总表（支持同维度纵向合并） -->
      <el-table
        v-else-if="modalType === 'unitRule'"
        :data="unitRuleRows"
        border
        size="small"
        max-height="460"
        :span-method="unitRuleSpanMethod"
        :row-class-name="tableRowClassName"
        class="cockpit-table"
      >
        <el-table-column prop="dim" label="评分维度" min-width="115" />
        <el-table-column prop="rule" label="评分规则" min-width="210" show-overflow-tooltip />
        <el-table-column prop="singleScoreText" label="单次评分" align="center" width="85" />
        <el-table-column prop="countText" label="全局发生次数" align="center" width="110" />
        <el-table-column prop="ruleTotalText" label="规则总评分" align="center" width="105">
          <template slot-scope="{ row }">
            <span :style="{ color: row.isSum ? '#2d5a43' : '#a8501f', fontWeight: 'bold' }">
              {{ row.ruleTotalText }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="dimTotalText" label="维度总评分" align="center" width="105">
          <template slot-scope="{ row }">
            <span style="color: #1f4634; font-weight: bold;">{{ row.dimTotalText }}</span>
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
import { fetchGlobalEvalData } from '@/api/cockpit';
import EmptyState from '@/components/cockpit/EmptyState.vue';
import EvalRadarChart from '@/components/cockpit/EvalRadarChart.vue';

export default {
  name: 'GlobalEvalPage',
  components: {
    EmptyState,
    EvalRadarChart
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
      overview: {
        avgScore: 0,
        deltaText: '',
        isDown: false,
        below90Count: 0,
        totalProj: 0,
        axes: []
      },
      scoreBuckets: [],
      deductRules: [],
      bonusRules: [],
      redList: [],
      blackList: [],
      unitCards: [],
      distChart: null,
      deductChart: null,
      bonusChart: null,
      // 弹窗状态
      dialogVisible: false,
      modalType: 'table', // 'table' | 'unitRule'
      modalTitle: '',
      modalSub: '',
      modalNote: '',
      modalTableCols: [],
      modalTableRows: [],
      unitRuleRows: []
    };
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
    this.disposeCharts();
  },
  methods: {
    disposeCharts() {
      ['distChart', 'deductChart', 'bonusChart'].forEach((key) => {
        if (this[key]) {
          this[key].dispose();
          this[key] = null;
        }
      });
    },
    handleResize() {
      ['distChart', 'deductChart', 'bonusChart'].forEach((key) => {
        if (this[key]) {
          this[key].resize();
        }
      });
    },
    tableRowClassName({ row }) {
      return row.isSum ? 'sum-row' : '';
    },
    async loadData() {
      this.loading = true;
      try {
        const res = await fetchGlobalEvalData({
          scope: this.scope,
          mockMode: this.mockMode
        });
        this.overview = res.overview || this.overview;
        this.scoreBuckets = res.scoreBuckets || [];
        this.deductRules = res.deductRules || [];
        this.bonusRules = res.bonusRules || [];
        this.redList = res.redList || [];
        this.blackList = res.blackList || [];
        this.unitCards = res.unitCards || [];

        this.$nextTick(() => {
          this.renderDistChart();
          this.renderDualRuleChart('deductChart', 'deductChartEl', this.deductRules.slice(0, 5), {
            leftName: '总扣分',
            leftColor: '#4a7c5d',
            leftTextColor: '#1f4634',
            rightName: '平均扣分'
          });
          this.renderDualRuleChart('bonusChart', 'bonusChartEl', this.bonusRules.slice(0, 5), {
            leftName: '总加分',
            leftColor: '#2d9d5f',
            leftTextColor: '#1f7a46',
            rightName: '平均加分'
          });
        });
      } catch (e) {
        this.$message.error('加载全局评价链数据失败');
        this.unitCards = [];
      } finally {
        this.loading = false;
      }
    },

    // 1. 项目波段分布情况（ECharts 柱状图）
    renderDistChart() {
      if (!this.scoreBuckets || !this.scoreBuckets.length || !this.$refs.distChartEl) {
        if (this.distChart) {
          this.distChart.dispose();
          this.distChart = null;
        }
        return;
      }

      if (!this.distChart) {
        this.distChart = echarts.init(this.$refs.distChartEl);
      }

      const total = this.scoreBuckets.reduce((s, d) => s + Number(d.count || 0), 0) || 1;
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
            const p = params && params[0];
            if (!p) return '';
            const item = this.scoreBuckets[p.dataIndex];
            const pct = ((item.count / total) * 100).toFixed(1);
            return [
              `<div style="font-weight:bold;margin-bottom:3px;">${item.range} 分段</div>`,
              `<div>项目数量：<b>${item.count} 个</b>（占比 ${pct}%）</div>`,
              `<div>段内平均分：<b>${item.avg} 分</b></div>`
            ].join('');
          }
        },
        grid: {
          left: 30,
          right: 10,
          top: 24,
          bottom: 24
        },
        xAxis: {
          type: 'category',
          data: this.scoreBuckets.map((d) => d.range),
          axisLine: { lineStyle: { color: '#c9d6cd' } },
          axisTick: { show: false },
          axisLabel: { color: '#6f7d76', fontSize: 9.5, interval: 0 }
        },
        yAxis: {
          type: 'value',
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { color: '#9db3a7', fontSize: 9.5 },
          splitLine: { lineStyle: { color: '#f2f6f4' } }
        },
        series: [
          {
            type: 'bar',
            barMaxWidth: 26,
            data: this.scoreBuckets.map((d) => ({
              value: d.count,
              itemStyle: {
                color: d.color || '#2d5a43',
                borderRadius: [3, 3, 0, 0]
              }
            })),
            label: {
              show: true,
              position: 'top',
              fontSize: 10,
              fontWeight: 'bold',
              color: '#1f4634'
            }
          }
        ]
      };

      this.distChart.setOption(option, true);
    },

    // 2. 扣分/加分规则双轴柱状图（左轴总分 / 右轴平均分）
    renderDualRuleChart(chartKey, refName, list, cfg) {
      const el = this.$refs[refName];
      if (!list || !list.length || !el) {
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
            const item = list[params[0].dataIndex];
            if (!item) return '';
            return [
              `<div style="font-weight:bold;margin-bottom:3px;">${item.name}</div>`,
              `<div>涉及主体：<b>${item.unitText}</b></div>`,
              `<div>涉及项目数：<b>${item.projCount} 个</b></div>`,
              `<div>${cfg.leftName}：<b>${Number(item.total).toLocaleString()} 分</b></div>`,
              `<div>${cfg.rightName}：<b>${Number(item.avg).toFixed(1)} 分/项</b></div>`
            ].join('');
          }
        },
        grid: {
          left: 34,
          right: 30,
          top: 26,
          bottom: 36
        },
        xAxis: {
          type: 'category',
          data: list.map((d) => d.name),
          axisLine: { lineStyle: { color: '#dde5e0' } },
          axisTick: { show: false },
          axisLabel: {
            color: '#6f7d76',
            fontSize: 9,
            interval: 0,
            lineHeight: 11,
            formatter: (val) => (val && val.length > 6 ? `${val.slice(0, 6)}\n${val.slice(6, 12)}` : val)
          }
        },
        yAxis: [
          {
            type: 'value',
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: {
              color: '#9db3a7',
              fontSize: 9,
              formatter: (v) => (v >= 1000 ? `${v / 1000}k` : v)
            },
            splitLine: { lineStyle: { color: '#f2f6f4' } }
          },
          {
            type: 'value',
            name: '分/项',
            nameTextStyle: { color: '#8a5a12', fontSize: 8.5, padding: [0, 0, 0, 12] },
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: { color: '#8a5a12', fontSize: 9 },
            splitLine: { show: false }
          }
        ],
        series: [
          {
            name: cfg.leftName,
            type: 'bar',
            yAxisIndex: 0,
            barMaxWidth: 14,
            barGap: '20%',
            itemStyle: { color: cfg.leftColor, borderRadius: [2, 2, 0, 0] },
            label: {
              show: true,
              position: 'top',
              fontSize: 8.5,
              fontWeight: 'bold',
              color: cfg.leftTextColor,
              formatter: (p) => Number(p.value).toLocaleString()
            },
            data: list.map((d) => d.total)
          },
          {
            name: cfg.rightName,
            type: 'bar',
            yAxisIndex: 1,
            barMaxWidth: 14,
            itemStyle: { color: '#d9a34a', borderRadius: [2, 2, 0, 0] },
            label: {
              show: true,
              position: 'top',
              fontSize: 8.5,
              fontWeight: 'bold',
              color: '#8a5a12',
              formatter: (p) => Number(p.value).toFixed(1)
            },
            data: list.map((d) => d.avg)
          }
        ]
      };

      this[chartKey].setOption(option, true);
    },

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

    // 波段分布「详情」
    openDistModal() {
      const list = this.scoreBuckets || [];
      const total = list.reduce((s, d) => s + Number(d.count || 0), 0);
      this.modalType = 'table';
      this.modalTitle = '项目波段分布情况';
      this.modalSub = '';
      this.modalNote = '';
      this.modalTableCols = ['评分波段', '项目数', '占比', '段内平均分'];
      const rows = list.map((b) => [
        `${b.range} 分`,
        b.count,
        total > 0 ? `${((b.count / total) * 100).toFixed(1)}%` : '0.0%',
        Number(b.avg).toFixed(1)
      ]);
      this.modalTableRows = this.buildTableRows(rows, [
        '合计',
        total,
        total > 0 ? '100.0%' : '0.0%',
        Number(this.overview.avgScore || 0).toFixed(2)
      ]);
      this.dialogVisible = true;
    },

    // 扣分规则情况「详情」
    openDeductModal() {
      const list = this.deductRules || [];
      this.modalType = 'table';
      this.modalTitle = '扣分规则情况';
      this.modalSub = '按总扣分降序排列 ｜ 扣分单位按发生次数归集，同一规则可涉及多类单位';
      this.modalNote = '';
      this.modalTableCols = ['序号', '扣分单位', '扣分维度', '扣分规则', '涉及项目数', '总扣分（分）', '平均扣分（分/涉及项目）'];
      const rows = list.map((d, idx) => [
        idx + 1,
        d.unitText,
        d.dim,
        d.name,
        d.projCount,
        Number(d.total).toLocaleString(),
        Number(d.avg).toFixed(1)
      ]);
      this.modalTableRows = this.buildTableRows(rows);
      this.dialogVisible = true;
    },

    // 加分规则情况「详情」
    openBonusModal() {
      const list = this.bonusRules || [];
      this.modalType = 'table';
      this.modalTitle = '加分规则情况';
      this.modalSub = '按总加分降序排列 ｜ 加分单位按发生次数归集，同一规则可涉及多类单位';
      this.modalNote =
        '计分说明：总加分＝单次加分×累计次数；平均加分＝总加分÷涉及项目数。加分在各维度得分基础上累加，单单位月度封顶 10 分、总分封顶 100 分。';
      this.modalTableCols = ['序号', '加分单位', '加分维度', '加分规则', '涉及项目数', '总加分（分）', '平均加分（分/涉及项目）'];
      const rows = list.map((b, idx) => [
        idx + 1,
        b.unitText,
        b.dim,
        b.name,
        b.projCount,
        Number(b.total).toLocaleString(),
        Number(b.avg).toFixed(1)
      ]);
      this.modalTableRows = this.buildTableRows(rows);
      this.dialogVisible = true;
    },

    // 点击单位评分数字 -> 评分规则汇总（按维度分组合并单元格）
    openUnitRuleModal(unit) {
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

      const formatSigned = (v) => (v > 0 ? `+${v.toLocaleString()}` : v.toLocaleString());
      const rows = [];
      let allTotal = 0;

      dimOrder.forEach((dimName) => {
        const group = dimMap[dimName];
        const dimTotal = group.reduce((acc, r) => acc + Number(r.singleScore) * Number(r.count), 0);
        allTotal += dimTotal;

        group.forEach((r, rIdx) => {
          const ruleTotal = Number(r.singleScore) * Number(r.count);
          rows.push({
            dim: dimName,
            rule: r.rule,
            singleScoreText: String(r.singleScore),
            countText: Number(r.count).toLocaleString(),
            ruleTotalText: formatSigned(ruleTotal),
            dimTotalText: formatSigned(dimTotal),
            rowSpan: rIdx === 0 ? group.length : 0,
            isSum: false
          });
        });
      });

      rows.push({
        dim: '合计（只汇总所有维度总评分）',
        rule: '',
        singleScoreText: '',
        countText: '',
        ruleTotalText: '—',
        dimTotalText: formatSigned(allTotal),
        rowSpan: 1,
        isSum: true
      });

      this.modalType = 'unitRule';
      this.modalTitle = `${unit.name}评分卡 · 评分规则汇总`;
      this.modalSub = `全局平均 ${Number(unit.score).toFixed(2)} 分 ｜ 累计预警 ${Number(unit.warnCount || 0).toLocaleString()} 条 ｜ 单次评分为负值表示扣分`;
      this.modalNote = '';
      this.unitRuleRows = rows;
      this.dialogVisible = true;
    },

    unitRuleSpanMethod({ row, columnIndex }) {
      if (row.isSum) {
        if (columnIndex === 0) return;
        if (columnIndex >= 1 && columnIndex <= 3) return;
        return;
      }
      if (columnIndex === 0 || columnIndex === 5) {
        return row.rowSpan > 0 ? [row.rowSpan, 1] : [0, 0];
      }
      return;
    }
  }
};
</script>

<style scoped>
.global-eval-page {
  max-width: 1600px;
  margin: 0 auto;
  padding: 18px 22px 30px;
  background: #f4f7f5;
  color: #3a3a3a;
  font-size: 14px;
}
.top-five-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}
.card {
  background: #fff;
  border: 1px solid #dde5e0;
  border-radius: 6px;
  padding: 12px 14px 10px;
  box-shadow: 0 1px 3px rgba(31, 70, 52, 0.06);
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}
.card h3 {
  font-size: 13.5px;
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
  gap: 8px;
}
.legend {
  display: flex;
  gap: 8px;
  font-size: 10.5px;
  color: #6f7d76;
  align-items: center;
}
.legend i {
  display: inline-block;
  width: 9px;
  height: 9px;
  margin-right: 3px;
  border-radius: 2px;
  vertical-align: -1px;
}
.btn-detail {
  font-size: 11px;
  color: #fff;
  background: #2d5a43;
  border: none;
  border-radius: 4px;
  padding: 3px 9px;
  cursor: pointer;
  white-space: nowrap;
}
.btn-detail:hover {
  background: #1f4634;
}
.score-header {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 6px;
}
.big-score {
  font-size: 22px;
  font-weight: bold;
  color: #1f4634;
  line-height: 1.1;
}
.score-sub {
  font-size: 10.5px;
  color: #6f7d76;
}
.score-delta {
  font-size: 10px;
  font-weight: bold;
  color: #1f9d55;
}
.score-delta.down {
  color: #a8501f;
}
.score-warn {
  font-size: 10px;
  color: #a8501f;
  margin-left: auto;
}
.mini-echarts-box {
  width: 100%;
  height: 205px;
  margin-top: 4px;
}
.rank-body {
  margin-top: 6px;
}
.rank-group-title {
  font-size: 11px;
  font-weight: bold;
  margin: 6px 0 6px;
}
.rank-group-title.red {
  color: #2d5a43;
}
.rank-group-title.black {
  color: #a8501f;
  margin-top: 12px;
}
.rank-row {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 7px;
}
.rank-row .tag {
  flex: 0 0 auto;
  font-size: 10px;
  color: #fff;
  border-radius: 3px;
  padding: 2px 6px;
}
.rank-row .tag.red {
  background: #2d5a43;
}
.rank-row .tag.black {
  background: #a8501f;
}
.rank-row .r-name {
  font-size: 11.5px;
  color: #3a3a3a;
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rank-row .r-score {
  font-size: 12.5px;
  font-weight: bold;
}
.rank-row .r-score.red {
  color: #2d5a43;
}
.rank-row .r-score.black {
  color: #a8501f;
}
.unit-cards-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 10px;
  margin-top: 10px;
}
.u-card {
  border: 1px solid #dde5e0;
  border-radius: 5px;
  padding: 10px 6px 6px;
  background: #fcfdfc;
  text-align: center;
  min-width: 0;
}
.u-card h4 {
  font-size: 12.5px;
  color: #1f4634;
  margin-bottom: 3px;
}
.u-score {
  font-size: 17px;
  font-weight: bold;
  color: #2d5a43;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.u-score:hover {
  color: #d98e4a;
}
.u-score.dn {
  color: #d98e4a;
}
.u-warn {
  font-size: 10.5px;
  color: #6f7d76;
  margin: 2px 0 4px;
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
.modal-note {
  font-size: 11.5px;
  color: #6f7d76;
  margin-top: 10px;
  line-height: 1.7;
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
@media (max-width: 1360px) {
  .top-five-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .unit-cards-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (max-width: 900px) {
  .top-five-grid,
  .unit-cards-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
