<template>
  <div class="eval-radar-wrapper">
    <div v-if="!axes || !axes.length" class="radar-empty">暂无评分维度数据</div>
    <div v-else ref="chartEl" class="radar-echarts-box" :style="{ height: chartHeight }"></div>
  </div>
</template>

<script>
import * as echarts from 'echarts';

export default {
  name: 'EvalRadarChart',
  props: {
    // [{ name: '建设单位', value: 92.87 }, ...]
    axes: {
      type: Array,
      default: () => []
    },
    chartHeight: {
      type: String,
      default: '165px'
    },
    radius: {
      type: String,
      default: '56%'
    },
    lineColor: {
      type: String,
      default: '#2d9d5f'
    },
    areaColor: {
      type: String,
      default: 'rgba(74, 124, 93, 0.16)'
    },
    showPointValue: {
      type: Boolean,
      default: true
    },
    fontSize: {
      type: Number,
      default: 10
    }
  },
  data() {
    return {
      chart: null
    };
  },
  watch: {
    axes: {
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
    renderChart() {
      if (!this.axes || !this.axes.length || !this.$refs.chartEl) {
        if (this.chart) {
          this.chart.dispose();
          this.chart = null;
        }
        return;
      }

      if (!this.chart) {
        this.chart = echarts.init(this.$refs.chartEl);
      }

      const indicators = this.axes.map((item) => ({
        name: item.name,
        max: 100
      }));
      const values = this.axes.map((item) => Number(item.value) || 0);

      const option = {
        animationDuration: 400,
        tooltip: {
          trigger: 'item',
          confine: true,
          backgroundColor: 'rgba(31, 70, 52, 0.95)',
          borderColor: '#1f4634',
          textStyle: { color: '#fff', fontSize: 11.5 },
          formatter: () => {
            const rows = this.axes.map(
              (a) => `<div style="display:flex;justify-content:space-between;gap:14px;"><span>${a.name}：</span><b>${Number(a.value).toFixed(2)} 分</b></div>`
            );
            return rows.join('');
          }
        },
        radar: {
          center: ['50%', '52%'],
          radius: this.radius,
          splitNumber: 4,
          startAngle: 90,
          clockwise: true,
          axisNameGap: 6,
          axisName: {
            color: '#6f7d76',
            fontSize: this.fontSize,
            fontFamily: '"Microsoft YaHei", "PingFang SC", sans-serif',
            formatter: (name) => (name && name.length > 6 ? `${name.slice(0, 5)}\n${name.slice(5)}` : name)
          },
          indicator: indicators,
          splitArea: {
            areaStyle: {
              color: ['#f2f7f4', '#ffffff', '#f7faf8', '#ffffff']
            }
          },
          splitLine: {
            lineStyle: { color: '#cfdcd4', width: 1 }
          },
          axisLine: {
            lineStyle: { color: '#cfdcd4', width: 1 }
          }
        },
        series: [
          {
            type: 'radar',
            symbol: 'circle',
            symbolSize: 4.5,
            itemStyle: {
              color: this.lineColor
            },
            lineStyle: {
              color: this.lineColor,
              width: 1.8
            },
            areaStyle: {
              color: this.areaColor
            },
            label: {
              show: this.showPointValue,
              fontSize: 9,
              fontWeight: 'bold',
              color: '#2d5a43',
              distance: 2,
              formatter: (params) => Number(params.value).toFixed(1)
            },
            data: [
              {
                value: values,
                name: '综合评价'
              }
            ]
          }
        ]
      };

      this.chart.setOption(option, true);
    }
  }
};
</script>

<style scoped>
.eval-radar-wrapper {
  width: 100%;
}
.radar-echarts-box {
  width: 100%;
}
.radar-empty {
  height: 140px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #9db3a7;
  font-size: 12px;
}
</style>
