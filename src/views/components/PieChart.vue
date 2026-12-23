<template>
  <div class="cockpit-pie-wrapper" :style="{ height: height }">
    <!-- 顶部多 Tab 切换区 -->
    <div v-if="hasTabs" class="pie-tabs-header">
      <div
        v-for="(item, index) in multiData"
        :key="index"
        class="pie-tab-item"
        :class="{ 'is-active': activeTabIndex === index }"
        @click="handleTabChange(index)"
      >
        {{ item.tab }}
      </div>
    </div>

    <!-- 空数据占位 -->
    <div v-if="!currentList || currentList.length === 0" class="pie-empty">
      {{ emptyText }}
    </div>

    <!-- 图表与自定义图例主容器 -->
    <div
      v-else
      class="pie-content-body"
      :class="[
        `legend-${legendPosition}`,
        { 'is-big-type': bigType }
      ]"
    >
      <!-- 左侧/上方：ECharts 图形容器 -->
      <div class="pie-chart-box">
        <CockpitBaseChart
          ref="baseChart"
          :option="chartOption"
          height="100%"
          width="100%"
        />
      </div>

      <!-- 右侧/下方：自定义图例列表 -->
      <div
        v-if="legendPosition !== 'none'"
        class="pie-legend-box"
        :class="[
          `layout-${legendLayout}`,
          { 'is-bottom': legendPosition === 'bottom' }
        ]"
      >
        <div
          v-for="(item, idx) in formattedList"
          :key="idx"
          class="legend-row"
          :class="{ 'is-muted': hiddenIndexMap[idx] }"
          @click="toggleSeriesItem(idx)"
          @mouseenter="highlightPie(idx)"
          @mouseleave="downplayPie(idx)"
        >
          <!-- 颜色标识块 -->
          <span
            class="legend-marker"
            :style="{ backgroundColor: item.color }"
          ></span>

          <!-- 模式 A：三列对齐（名称 | 百分比 | 数值+单位） -->
          <template v-if="legendLayout === 'columns'">
            <span class="legend-name" :title="item.name">{{ item.name }}</span>
            <span class="legend-percent">{{ item.percent }}%</span>
            <span class="legend-value">{{ item.formattedValue }}{{ item.unit }}</span>
          </template>

          <!-- 模式 B：斜杠拼接（名称 / 数值 单位） -->
          <template v-else>
            <span class="legend-name" :title="item.name">{{ item.name }}</span>
            <span class="legend-separator">/</span>
            <span class="legend-value">{{ item.formattedValue }}{{ item.unit }}</span>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>
<script>
import CockpitBaseChart from './CockpitBaseChart.vue'

const DEFAULT_COLORS = [
  '#233D2C',
  '#D49B2A',
  '#4B7A47',
  '#5A9E6F',
  '#8FC36E',
  '#B84A39',
  '#3B6E8C'
]

export default {
  name: 'CockpitPieChart',
  components: {
    CockpitBaseChart
  },
  props: {
    // 数据 [{ tab: '', data: [], unit: '' }]
    multiData: { type: Array, default: () => [] },
    // 单组数据 [{ name: '', value: 0 }]
    data: { type: Array, default: () => [] },
    nameKey: { type: String, default: 'name' },
    valueKey: { type: String, default: 'value' },
    colors: { type: Array, default: () => [] },
    // 是否为环图
    donut: { type: Boolean, default: false },
    // 环中心显示的文字
    centerText: { type: String, default: '' },
    decimals: { type: Number, default: -1 },
    percentDecimals: { type: Number, default: 1 },
    // 定制单位
    unit: { type: String, default: '' },
    // right / bottom / none
    legendPosition: { type: String, default: 'bottom' },
    // columns (三列对齐) / inline (名称 / 数值)
    legendLayout: { type: String, default: 'inline' },
    // 是否在扇区内部显示百分比
    showInsideLabel: { type: Boolean, default: true },
    height: { type: String, default: '280px' },
    emptyText: { type: String, default: '暂无数据' },
    bigType: { type: Boolean, default: false }
  },
  data() {
    return {
      activeTabIndex: 0,
      hiddenIndexMap: {}
    }
  },
  computed: {
    hasTabs() {
      return Array.isArray(this.multiData) && this.multiData.length > 0
    },
    currentList() {
      if (this.hasTabs) {
        const currentTab = this.multiData[this.activeTabIndex]
        return (currentTab && currentTab.data) || []
      }
      return this.data || []
    },
    currentUnit() {
      if (this.hasTabs) {
        const currentTab = this.multiData[this.activeTabIndex]
        if (currentTab && currentTab.unit !== undefined) {
          return currentTab.unit
        }
      }
      return this.unit
    },
    palette() {
      return this.colors && this.colors.length > 0 ? this.colors : DEFAULT_COLORS
    },
    totalValue() {
      return this.currentList.reduce((sum, item, idx) => {
        if (this.hiddenIndexMap[idx]) return sum
        const val = Number(item[this.valueKey]) || 0
        return sum + val
      }, 0)
    },
    formattedList() {
      const total = this.totalValue
      return this.currentList.map((item, idx) => {
        const rawVal = Number(item[this.valueKey]) || 0
        const isHidden = !!this.hiddenIndexMap[idx]
        const percent =
          !isHidden && total > 0
            ? ((rawVal / total) * 100).toFixed(this.percentDecimals)
            : '0.0'

        const formattedValue =
          this.decimals >= 0
            ? rawVal.toFixed(this.decimals)
            : this.formatNumberWithCommas(rawVal)

        return {
          name: item[this.nameKey] || '',
          value: isHidden ? 0 : rawVal,
          rawValue: rawVal,
          formattedValue,
          percent,
          unit: item.unit !== undefined ? item.unit : this.currentUnit,
          color: this.palette[idx % this.palette.length]
        }
      })
    },
    chartOption() {
      const radius = this.donut ? ['52%', '84%'] : ['0%', '84%']

      return {
        color: this.palette,
        tooltip: {
          trigger: 'item',
          backgroundColor: 'rgba(255, 255, 255, 0.96)',
          borderColor: '#E5E7EB',
          borderWidth: 1,
          textStyle: { color: '#1F2937', fontSize: 12 },
          formatter: (params) => {
            const item = this.formattedList[params.dataIndex]
            if (!item) return ''
            return [
              '<div style="display:flex;align-items:center;gap:6px;">',
              `<span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${item.color};"></span>`,
              `<span>${item.name}：</span>`,
              `<strong>${item.formattedValue}${item.unit}</strong>`,
              `<span style="color:#6B7280;">(${item.percent}%)</span>`,
              '</div>'
            ].join('')
          }
        },
        title: this.centerText
          ? {
              text: this.centerText,
              left: 'center',
              top: 'center',
              textStyle: {
                fontSize: this.bigType ? 16 : 13,
                fontWeight: 600,
                color: '#374151',
                lineHeight: 20
              }
            }
          : undefined,
        series: [
          {
            type: 'pie',
            radius,
            center: ['50%', '50%'],
            avoidLabelOverlap: false,
            itemStyle: {
              borderWidth: 0
            },
            label: {
              show: this.showInsideLabel,
              position: 'inside',
              formatter: (params) => {
                if (params.percent < 5) return ''
                return `${params.percent.toFixed(this.percentDecimals)}%`
              },
              color: '#FFFFFF',
              fontSize: this.bigType ? 13 : 11,
              fontWeight: 500,
              textShadowColor: 'rgba(0, 0, 0, 0.35)',
              textShadowBlur: 3
            },
            labelLine: {
              show: false
            },
            emphasis: {
              scale: true,
              scaleSize: 5
            },
            data: this.formattedList.map((item) => ({
              name: item.name,
              value: item.value
            }))
          }
        ]
      }
    }
  },
  watch: {
    multiData() {
      this.activeTabIndex = 0
      this.hiddenIndexMap = {}
    },
    data() {
      this.hiddenIndexMap = {}
    }
  },
  methods: {
    handleTabChange(index) {
      if (this.activeTabIndex === index) return
      this.activeTabIndex = index
      this.hiddenIndexMap = {}
      this.$emit('tab-change', {
        index,
        tab: this.multiData[index]
      })
      this.$nextTick(() => {
        if (this.$refs.baseChart && this.$refs.baseChart.paint) {
          this.$refs.baseChart.paint()
        }
      })
    },
    toggleSeriesItem(idx) {
      this.$set(this.hiddenIndexMap, idx, !this.hiddenIndexMap[idx])
    },
    highlightPie(idx) {
      const chart = this.getChartInstance()
      if (chart) {
        chart.dispatchAction({ type: 'highlight', seriesIndex: 0, dataIndex: idx })
      }
    },
    downplayPie(idx) {
      const chart = this.getChartInstance()
      if (chart) {
        chart.dispatchAction({ type: 'downplay', seriesIndex: 0, dataIndex: idx })
      }
    },
    getChartInstance() {
      const base = this.$refs.baseChart
      return base && (base.chart || base.chartInstance || base.echart)
    },
    formatNumberWithCommas(num) {
      const parts = String(num).split('.')
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',')
      return parts.join('.')
    }
  }
}
</script>
<style lang="less" scoped>
.cockpit-pie-wrapper {
  display: flex;
  flex-direction: column;
  width: 100%;
  box-sizing: border-box;
  user-select: none;

  /* 顶部胶囊式 Tab 栏 */
  .pie-tabs-header {
    display: inline-flex;
    align-items: center;
    align-self: flex-start;
    background-color: #F3F4F6;
    border-radius: 16px;
    padding: 3px;
    margin-bottom: 12px;
    flex-shrink: 0;

    .pie-tab-item {
      padding: 4px 14px;
      font-size: 12px;
      line-height: 18px;
      color: #4B5563;
      border-radius: 14px;
      cursor: pointer;
      transition: all 0.2s ease;

      &:hover {
        color: #1F2937;
      }

      &.is-active {
        background-color: #2E4E3F;
        color: #FFFFFF;
        font-weight: 500;
      }
    }
  }

  .pie-empty {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #9CA3AF;
    font-size: 13px;
  }

  /* 内容主容器：支持右侧排列 & 底部排列 */
  .pie-content-body {
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;

    &.legend-right {
      flex-direction: row;

      .pie-chart-box {
        width: 46%;
        height: 100%;
      }

      .pie-legend-box {
        width: 54%;
        max-height: 100%;
        overflow-y: auto;
      }
    }

    &.legend-bottom {
      flex-direction: column;
      gap: 8px;

      .pie-chart-box {
        width: 100%;
        flex: 1;
        min-height: 140px;
      }

      .pie-legend-box {
        width: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        flex-shrink: 0;
      }
    }

    &.legend-none {
      .pie-chart-box {
        width: 100%;
        height: 100%;
      }
    }

    &.is-big-type {
      .pie-legend-box .legend-row {
        font-size: 14px;
        padding: 6px 8px;
      }
    }
  }

  .pie-chart-box {
    position: relative;
    min-width: 0;
  }

  /* 自定义图例区域 */
  .pie-legend-box {
    display: flex;
    flex-direction: column;
    gap: 8px;

    .legend-row {
      display: flex;
      align-items: center;
      font-size: 12px;
      line-height: 18px;
      color: #374151;
      cursor: pointer;
      padding: 3px 6px;
      border-radius: 4px;
      transition: background-color 0.15s;

      &:hover {
        background-color: rgba(0, 0, 0, 0.04);
      }

      &.is-muted {
        opacity: 0.4;
        text-decoration: line-through;
      }

      .legend-marker {
        width: 10px;
        height: 10px;
        border-radius: 2px;
        margin-right: 8px;
        flex-shrink: 0;
      }
    }

    /* 布局 A：三列对齐（名称 | 百分比 | 数值+单位） */
    &.layout-columns {
      .legend-row {
        .legend-name {
          flex: 1;
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          color: #374151;
        }

        .legend-percent {
          width: 54px;
          text-align: right;
          color: #4B5563;
          margin-left: 8px;
          flex-shrink: 0;
        }

        .legend-value {
          width: 82px;
          text-align: right;
          font-weight: 500;
          color: #1F2937;
          margin-left: 8px;
          flex-shrink: 0;
        }
      }
    }

    /* 布局 B：行内斜杠拼接（名称 / 数值 单位） */
    &.layout-inline {
      .legend-row {
        .legend-name {
          color: #374151;
          white-space: nowrap;
        }

        .legend-separator {
          margin: 0 6px;
          color: #9CA3AF;
        }

        .legend-value {
          font-weight: 500;
          color: #1F2937;
          white-space: nowrap;
        }
      }

      &.is-bottom {
        align-items: stretch;
        width: fit-content;
        max-width: 100%;
        margin: 0 auto;
      }
    }
  }
}
</style>
