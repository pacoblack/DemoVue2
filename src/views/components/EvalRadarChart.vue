<template>
  <div class="eval-radar-wrapper">
    <div v-if="!activeAxes || !activeAxes.length" class="radar-empty">暂无评分维度数据</div>

    <!-- 动态绑定 is-with-list 类名，根据开关自动切换布局 -->
    <div
      v-else
      class="radar-content-layout"
      :class="{ 'is-with-list': showList }"
      :style="{ height: chartHeight }"
    >
      <!-- 左侧列表：由 showList 控制显隐 -->
      <div v-if="showList" class="radar-side-list">
        <div
          v-for="(item, index) in listItems"
          :key="index"
          class="side-list-item"
          :class="{ 'is-active': isMultiMode && activeIndex === index }"
          @click="handleItemClick(index)"
          @mouseenter="!isMultiMode && highlightAxis(index)"
          @mouseleave="!isMultiMode && downplayAxis()"
        >
          <div class="item-left">
            <span
              class="item-dot"
              :style="{ backgroundColor: isMultiMode && activeIndex === index ? '#1f4634' : lineColor }"
            ></span>
            <span class="item-name" :title="item.name">{{ item.name }}</span>
          </div>
          <div class="item-right">
            <span class="item-value">{{ Number(item.value).toFixed(2) }}</span>
            <span class="item-unit">分</span>
          </div>
        </div>
      </div>

      <!-- 右侧（或居中）雷达图 -->
      <div
        ref="chartEl"
        class="radar-echarts-box"
        :class="{ 'with-list': showList }"
      ></div>
    </div>
  </div>
</template>
<script>
import * as echarts from 'echarts';

export default {
  name: 'EvalRadarChart',
  props: {
    axes: {
      type: Array,
      default: () => []
    },
    // 新增：支持多组切换的数据集合，结构如 [{ name: '建设单位', score: 92.87, axes: [...] }, ...]
    multiAxes: {
      type: Array,
      default: () => []
    },
    chartHeight: {
      type: String,
      default: '175px'
    },
    radius: {
      type: String,
      default: ''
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
    },
    // 控制左侧列表显隐的核心属性
    showList: {
      type: Boolean,
      default: false
    }
  },
  data() {
    return {
      chart: null,
      activeIndex: 0
    };
  },
  computed: {
    // 是否启用多组切换模式（showList开启 且 传入了 multiAxes）
    isMultiMode() {
      return Boolean(this.showList && this.multiAxes && this.multiAxes.length);
    },
    // 左侧列表展示的数据项
    listItems() {
      if (this.isMultiMode) {
        return this.multiAxes.map((group) => ({
          name: group.name,
          value: group.score !== undefined ? group.score : group.value || 0
        }));
      }
      return this.axes || [];
    },
    // 当前渲染雷达图所用的维度数据（无 showList 或无 multiAxes 时回退使用 axes）
    activeAxes() {
      if (this.isMultiMode) {
        const current = this.multiAxes[this.activeIndex] || this.multiAxes[0];
        return (current && current.axes) || [];
      }
      return this.axes || [];
    },
    computedRadius() {
      if (this.radius) return this.radius;
      return this.showList ? '52%' : '56%';
    }
  },
  watch: {
    axes: {
      deep: true,
      handler() {
        this.$nextTick(() => this.renderChart());
      }
    },
    multiAxes: {
      deep: true,
      handler(val) {
        if (this.activeIndex >= (val ? val.length : 0)) {
          this.activeIndex = 0;
        }
        this.$nextTick(() => {
          this.emitCurrentSelection();
          this.renderChart();
        });
      }
    },
    showList() {
      this.$nextTick(() => {
        if (this.chart) {
          this.chart.resize();
          this.renderChart();
        }
      });
    }
  },
  mounted() {
    this.emitCurrentSelection();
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
    emitCurrentSelection() {
      if (this.isMultiMode && this.multiAxes[this.activeIndex]) {
        this.$emit('select-change', {
          index: this.activeIndex,
          item: this.multiAxes[this.activeIndex]
        });
      }
    },
    handleItemClick(index) {
      if (!this.isMultiMode) return;
      this.activeIndex = index;
      this.emitCurrentSelection();
      this.$nextTick(() => {
        this.renderChart();
      });
    },
    highlightAxis() {
      if (!this.chart) return;
      this.chart.dispatchAction({
        type: 'showTip',
        seriesIndex: 0,
        dataIndex: 0
      });
    },
    downplayAxis() {
      if (!this.chart) return;
      this.chart.dispatchAction({
        type: 'hideTip'
      });
    },
    renderChart() {
      const currentAxes = this.activeAxes;
      if (!currentAxes || !currentAxes.length || !this.$refs.chartEl) {
        if (this.chart) {
          this.chart.dispose();
          this.chart = null;
        }
        return;
      }

      if (!this.chart) {
        this.chart = echarts.init(this.$refs.chartEl);
      }

      const indicators = currentAxes.map((item) => ({
        name: item.name,
        max: 100
      }));
      const values = currentAxes.map((item) => Number(item.value) || 0);
      const seriesTitle =
        this.isMultiMode && this.multiAxes[this.activeIndex]
          ? this.multiAxes[this.activeIndex].name
          : '综合评价';

      const option = {
        animationDuration: 350,
        tooltip: {
          trigger: 'item',
          confine: true,
          backgroundColor: 'rgba(31, 70, 52, 0.95)',
          borderColor: '#1f4634',
          textStyle: { color: '#fff', fontSize: 11.5 },
          formatter: () => {
            const header = `<div style="font-weight:bold;margin-bottom:4px;border-bottom:1px solid rgba(255,255,255,0.2);padding-bottom:2px;">${seriesTitle}</div>`;
            const rows = currentAxes.map(
              (a) =>
                `<div style="display:flex;justify-content:space-between;gap:14px;"><span>${a.name}：</span><b>${Number(a.value).toFixed(2)} 分</b></div>`
            );
            return header + rows.join('');
          }
        },
        radar: {
          center: ['50%', '52%'],
          radius: this.computedRadius,
          splitNumber: 4,
          startAngle: 90,
          clockwise: true,
          axisNameGap: 6,
          axisName: {
            color: '#6f7d76',
            fontSize: this.fontSize,
            fontFamily: '"Microsoft YaHei", "PingFang SC", sans-serif',
            formatter: (name) =>
              name && name.length > 6 ? `${name.slice(0, 5)}\n${name.slice(5)}` : name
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
                name: seriesTitle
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
  height: 100%;
}

/* 默认状态（不显示列表）：保持与原版完全一致的占满布局 */
.radar-content-layout {
  width: 100%;
}

/* 显示列表时的左右分栏状态 */
.radar-content-layout.is-with-list {
  display: flex;
  align-items: stretch;
  justify-content: space-between;
  gap: 10px;
  padding: 2px 4px;
  box-sizing: border-box;
}

.radar-side-list {
  flex: 0 0 43%;
  max-height: 100%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 5px;
  padding-right: 4px;
}

.radar-side-list::-webkit-scrollbar {
  width: 4px;
}
.radar-side-list::-webkit-scrollbar-thumb {
  background: #cfdcd4;
  border-radius: 2px;
}

.side-list-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 8px;
  background-color: #f3f7f5;
  border: 1px solid #e2ebe6;
  border-radius: 4px;
  font-size: 11.5px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.side-list-item:hover {
  background-color: #e6f1eb;
  border-color: #b8d3c4;
}

.side-list-item.is-active {
  background-color: #2d5a43;
  border-color: #1f4634;
  color: #ffffff;
  box-shadow: 0 1px 3px rgba(31, 70, 52, 0.18);
}

.side-list-item.is-active .item-name,
.side-list-item.is-active .item-value,
.side-list-item.is-active .item-unit {
  color: #ffffff;
}

.item-left {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.item-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.item-name {
  color: #4a5952;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.item-right {
  flex-shrink: 0;
  margin-left: 6px;
}

.item-value {
  font-weight: 600;
  color: #1f4634;
  font-size: 12px;
}

.item-unit {
  font-size: 10px;
  color: #7c8c84;
  margin-left: 2px;
}

.radar-echarts-box {
  width: 100%;
  height: 100%;
}

.radar-echarts-box.with-list {
  flex: 1;
  min-width: 0;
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
