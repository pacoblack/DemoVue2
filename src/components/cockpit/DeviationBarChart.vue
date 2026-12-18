<template>
  <div class="deviation-chart-wrapper">
    <empty-state
      v-if="!list || !list.length"
      text="暂无审批统计数据"
      height="320px"
    />
    <div v-else ref="chartEl" class="echarts-box" :style="{ height: chartHeight }"></div>
  </div>
</template>

<script>
import * as echarts from 'echarts';
import EmptyState from './EmptyState.vue';

export default {
  name: 'DeviationBarChart',
  components: { EmptyState },
  props: {
    list: {
      type: Array,
      default: () => []
    },
    chartHeight: {
      type: String,
      default: '360px'
    },
    maxZoomRows: {
      type: Number,
      default: 11
    }
  },
  data() {
    return {
      chart: null
    };
  },
  watch: {
    list: {
      deep: true,
      handler() {
        this.$nextTick(() => this.renderChart());
      }
    }
  },
  mounted() {
    this.renderChart();
    window.addEventListener('resize', this.handleResize);
  },
  beforeDestroy() {
    window.removeEventListener('resize', this.handleResize);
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
    formatDelta(val) {
      const n = Number(val) || 0;
      if (n > 0) return `▲${n.toFixed(1)}pp`;
      if (n < 0) return `▼${Math.abs(n).toFixed(1)}pp`;
      return '—0.0pp';
    },
    renderChart() {
      if (!this.list || !this.list.length || !this.$refs.chartEl) {
        if (this.chart) {
          this.chart.dispose();
          this.chart = null;
        }
        return;
      }

      if (!this.chart) {
        this.chart = echarts.init(this.$refs.chartEl);
        this.chart.on('click', (params) => {
          const item = this.list[params.dataIndex];
          if (item) {
            this.$emit('item-click', item, params.dataIndex);
          }
        });
      }

      const names = this.list.map((d) => d.name);
      const devValues = this.list.map((d) => Number(d.deviation) || 0);
      const lateValues = this.list.map((d) => Number(d.lateRate) || 0);

      // 计算双向偏离度对称上限，避免极端数值溢出
      const maxAbsDev = Math.max(35, ...devValues.map((v) => Math.ceil(Math.abs(v) / 10) * 10));
      const maxLate = Math.max(40, ...lateValues.map((v) => Math.ceil(v / 10) * 10));
      const needScroll = this.list.length > this.maxZoomRows;
      const yIndexes = new Array(0, 1);
      const option = {
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
          backgroundColor: 'rgba(31, 70, 52, 0.95)',
          borderColor: '#1f4634',
          textStyle: { color: '#fff', fontSize: 12 },
          formatter: (params) => {
            if (!params || !params.length) return '';
            const idx = params[0].dataIndex;
            const d = this.list[idx];
            if (!d) return '';
            const devSign = d.deviation > 0 ? '+' : '';
            return [
              `<div style="font-weight:bold;margin-bottom:4px;">${d.name}</div>`,
              `<div>平均审批时长：<b>${d.avgDuration != null ? d.avgDuration : (d.systemApprovalDays != null ? d.systemApprovalDays : '—')} 天</b>（规定 ${d.limitDays != null ? d.limitDays : '—'} 天）</div>`,
              `<div>审批偏离度：<b>${devSign}${d.deviation}%</b>（较上月 ${this.formatDelta(d.deviationDelta)}）</div>`,
              `<div>审批超时率：<b>${d.lateRate}%</b>（较上月 ${this.formatDelta(d.lateDelta)}）</div>`
            ].join('');
          }
        },
        grid: [
          {
            left: 112,
            right: '38%',
            top: 30,
            bottom: 16
          },
          {
            left: '68%',
            right: 68,
            top: 30,
            bottom: 16
          }
        ],
        dataZoom: needScroll
          ? [
              {
                type: 'slider',
                yAxisIndex:yIndexes,
                right: 4,
                width: 10,
                startValue: 0,
                endValue: this.maxZoomRows - 1,
                zoomLock: true,
                showDetail: false,
                brushSelect: false,
                borderColor: '#dde5e0',
                fillerColor: 'rgba(45, 90, 67, 0.25)'
              },
              {
                type: 'inside',
                yAxisIndex:yIndexes,
                zoomOnMouseWheel: false,
                moveOnMouseWheel: true
              }
            ]
          : [],
        xAxis: [
          {
            type: 'value',
            gridIndex: 0,
            min: -maxAbsDev,
            max: maxAbsDev,
            name: '审批偏离度（− 提前 / + 滞后）',
            nameLocation: 'middle',
            nameGap: 18,
            nameTextStyle: { color: '#1f4634', fontWeight: 'bold', fontSize: 11 },
            position: 'top',
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: {
              color: '#9db3a7',
              fontSize: 10,
              formatter: (v) => (v > 0 ? `+${v}%` : `${v}%`)
            },
            splitLine: { lineStyle: { color: '#f2f6f4' } }
          },
          {
            type: 'value',
            gridIndex: 1,
            min: 0,
            max: maxLate,
            name: '超时率',
            nameLocation: 'middle',
            nameGap: 18,
            nameTextStyle: { color: '#9db3a7', fontSize: 11 },
            position: 'top',
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: { show: false },
            splitLine: { show: false }
          }
        ],
        yAxis: [
          {
            type: 'category',
            gridIndex: 0,
            inverse: true,
            data: names,
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: {
              color: '#1f4634',
              fontSize: 11.5,
              width: 98,
              overflow: 'truncate'
            }
          },
          {
            type: 'category',
            gridIndex: 1,
            inverse: true,
            data: names,
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: { show: false }
          }
        ],
        series: [
          {
            name: '审批偏离度',
            type: 'bar',
            xAxisIndex: 0,
            yAxisIndex: 0,
            barWidth: 13,
            data: this.list.map((d) => ({
              value: d.deviation,
              itemStyle: {
                color: d.deviation > 0 ? 'rgba(168, 80, 31, 0.85)' : 'rgba(45, 90, 67, 0.85)',
                borderRadius: d.deviation >= 0 ? [0, 3, 3, 0] : [3, 0, 0, 3]
              }
            })),
            markLine: {
              silent: true,
              symbol: 'none',
              lineStyle: { color: '#b7c6bd', width: 1.3, type: 'solid' },
              label: { show: false },
              data: [{ xAxis: 0 }]
            },
            label: {
              show: true,
              position: 'right',
              distance: 6,
              formatter: (params) => {
                const d = this.list[params.dataIndex];
                if (!d) return '';
                const sign = d.deviation > 0 ? '+' : '';
                const cls = d.deviation > 0 ? 'pos' : 'neg';
                return `{${cls}|${sign}${d.deviation.toFixed(1)}%} {chg|${this.formatDelta(d.deviationDelta)}}`;
              },
              rich: {
                pos: { color: '#a8501f', fontWeight: 'bold', fontSize: 10.5 },
                neg: { color: '#2d5a43', fontWeight: 'bold', fontSize: 10.5 },
                chg: { color: '#9db3a7', fontSize: 9.5 }
              }
            }
          },
          {
            name: '超时率',
            type: 'bar',
            xAxisIndex: 1,
            yAxisIndex: 1,
            barWidth: 13,
            showBackground: true,
            backgroundStyle: { color: '#f4f7f5', borderRadius: 3 },
            data: this.list.map((d) => ({
              value: d.lateRate,
              itemStyle: {
                color: '#f0cfc4',
                borderRadius: 3
              }
            })),
            label: {
              show: true,
              position: 'right',
              distance: 6,
              formatter: (params) => {
                const d = this.list[params.dataIndex];
                if (!d) return '';
                return `{val|${d.lateRate.toFixed(1)}%} {chg|${this.formatDelta(d.lateDelta)}}`;
              },
              rich: {
                val: { color: '#a8501f', fontWeight: 'bold', fontSize: 10.5 },
                chg: { color: '#9db3a7', fontSize: 9.5 }
              }
            }
          }
        ]
      };

      this.chart.setOption(option, true);
    }
  }
};
</script>

<style scoped>
.deviation-chart-wrapper {
  width: 100%;
}
.echarts-box {
  width: 100%;
}
</style>
