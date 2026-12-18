<template>
  <div class="ring-chart-wrapper">
    <div ref="chartEl" class="ring-echarts-box" :style="{ width: size, height: size }"></div>
  </div>
</template>

<script>
import * as echarts from 'echarts';

const DEFAULT_COLORS = [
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
  name: 'RingProgressChart',
  props: {
    // 'gauge' 单百分比进度环 | 'donut' 多项占比环
    mode: {
      type: String,
      default: 'gauge'
    },
    size: {
      type: String,
      default: '116px'
    },
    // mode='gauge' 时使用
    percent: {
      type: Number,
      default: 0
    },
    color: {
      type: String,
      default: '#2d9d5f'
    },
    // mode='donut' 时使用: [{ name, value }]
    items: {
      type: Array,
      default: () => []
    },
    centerTitle: {
      type: String,
      default: '总使用额度'
    },
    centerValue: {
      type: String,
      default: ''
    },
    emptyText: {
      type: String,
      default: '暂无使用'
    }
  },
  data() {
    return {
      chart: null
    };
  },
  watch: {
    percent() {
      this.$nextTick(() => this.renderChart());
    },
    color() {
      this.$nextTick(() => this.renderChart());
    },
    items: {
      deep: true,
      handler() {
        this.$nextTick(() => this.renderChart());
      }
    },
    centerValue() {
      this.$nextTick(() => this.renderChart());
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
    renderChart() {
      if (!this.$refs.chartEl) return;
      if (!this.chart) {
        this.chart = echarts.init(this.$refs.chartEl);
      }

      if (this.mode === 'gauge') {
        this.renderGauge();
      } else {
        this.renderDonut();
      }
    },
    renderGauge() {
      const safePct = Number.isFinite(Number(this.percent)) ? Math.max(0, Number(this.percent)) : 0;
      const clampedVal = Math.min(100, safePct);
      const restVal = Math.max(0, 100 - clampedVal);

      const option = {
        animationDuration: 450,
        title: {
          text: `${safePct.toFixed(1)}%`,
          left: 'center',
          top: 'center',
          textStyle: {
            fontSize: 15,
            fontWeight: 'bold',
            color: this.color
          }
        },
        series: [
          {
            type: 'pie',
            radius: ['66%', '92%'],
            center: ['50%', '50%'],
            silent: true,
            label: { show: false },
            data: [
              {
                value: clampedVal,
                itemStyle: { color: this.color }
              },
              {
                value: restVal,
                itemStyle: { color: '#e6ede8' }
              }
            ]
          }
        ]
      };

      this.chart.setOption(option, true);
    },
    renderDonut() {
      const validList = (this.items || []).filter((d) => Number(d.value) > 0);
      const total = validList.reduce((acc, d) => acc + Number(d.value), 0);

      if (!total) {
        this.chart.setOption(
          {
            title: {
              text: this.emptyText,
              left: 'center',
              top: 'center',
              textStyle: {
                fontSize: 12,
                color: '#9db3a7',
                fontWeight: 'normal'
              }
            },
            tooltip: { show: false },
            series: [
              {
                type: 'pie',
                radius: ['62%', '90%'],
                center: ['50%', '50%'],
                silent: true,
                label: { show: false },
                data: [{ value: 1, itemStyle: { color: '#e6ede8' } }]
              }
            ]
          },
          true
        );
        return;
      }

      const option = {
        animationDuration: 450,
        tooltip: {
          trigger: 'item',
          confine: true,
          backgroundColor: 'rgba(31, 70, 52, 0.94)',
          borderColor: '#1f4634',
          textStyle: { color: '#fff', fontSize: 11.5 },
          formatter: (p) => `${p.name}<br/>已使用：<b>${Number(p.value).toFixed(2)} 万元</b>（${p.percent}%）`
        },
        title: {
          text: this.centerTitle,
          subtext: this.centerValue || `${total.toFixed(2)} 万元`,
          left: 'center',
          top: '34%',
          itemGap: 3,
          textStyle: {
            fontSize: 10,
            color: '#6f7d76',
            fontWeight: 'normal'
          },
          subtextStyle: {
            fontSize: 11.5,
            color: '#1f4634',
            fontWeight: 'bold'
          }
        },
        series: [
          {
            type: 'pie',
            radius: ['62%', '90%'],
            center: ['50%', '50%'],
            avoidLabelOverlap: false,
            itemStyle: {
              borderColor: '#ffffff',
              borderWidth: 1.5
            },
            label: { show: false },
            data: validList.map((d, idx) => ({
              name: d.name,
              value: Number(d.value),
              itemStyle: {
                color: d.color || DEFAULT_COLORS[idx % DEFAULT_COLORS.length]
              }
            }))
          }
        ]
      };

      this.chart.setOption(option, true);
    }
  }
};
</script>

<style scoped>
.ring-chart-wrapper {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.ring-echarts-box {
  display: block;
}
</style>
