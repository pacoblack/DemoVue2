<template>
  <div class="p-biz">
    <Spin size="large" fix v-if="loading"></Spin>

    <!-- 上半区：左侧项目信息（38%） + 右侧工程项目预警情况（62%） -->
    <div class="top-row">
      <!-- 1. 项目信息单表（内部滚动） -->
      <SectionBlock type="project" title="项目信息" class="panel-card">
        <div class="info-scroll-wrap">
          <table class="info-table">
            <tbody>
              <tr>
                <td class="label">项目名称</td>
                <td>{{ info.name }}</td>
              </tr>
              <tr>
                <td class="label">建设地点</td>
                <td>{{ info.loc }}</td>
              </tr>
              <tr>
                <td class="label">建设单位</td>
                <td>{{ info.build }}</td>
              </tr>
              <tr>
                <td class="label">施工单位</td>
                <td>{{ info.construct }}</td>
              </tr>
              <tr>
                <td class="label">营运单位</td>
                <td>{{ info.operate }}</td>
              </tr>
              <tr>
                <td class="label">第三方服务企业</td>
                <td>{{ info.third }}</td>
              </tr>
              <tr>
                <td class="label">投资总额/合同总额/<br />累计拨付/拨付率</td>
                <td>
                  {{ fmt(stats.inv) }} / {{ fmt(stats.c) }} /
                  {{ fmt(stats.paid) }} / {{ fmt(stats.pct) }}
                </td>
              </tr>
              <tr>
                <td class="label">累计支付/余额</td>
                <td>
                  {{ fmt(stats.spentTotal) }}（农民工工资专户
                  {{ fmt(stats.spentWage) }} / 工程资金专户
                  {{ fmt(stats.spentFund) }}）/
                  {{ fmt(stats.balTotal) }}（农民工工资专户
                  {{ fmt(stats.balWage) }} / 工程资金专户
                  {{ fmt(stats.balFund) }}）
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </SectionBlock>

      <!-- 2. 工程项目预警情况（左：多Tab环图，右：趋势折线图） -->
      <SectionBlock
        type="risk"
        title="工程项目预警情况"
        :sub-title="warnSubTitle"
        class="panel-card p-biz-warn"
      >
        <template #titleExtra>
          <button
            v-if="warnTabIndex === 0"
            class="btn-detail"
            type="button"
            @click="catVisible = true"
          >
            详情 ▸
          </button>
        </template>

        <div class="warn-split-body">
          <!-- 左侧：多 Tab 切换环图 -->
          <div class="warn-pane">
            <div class="pane-sub-head">
              <span class="bar-title">累计预警分布</span>
            </div>
            <div class="pie-flex-box">
              <PieChart
                donut
                :multi-data="warnMultiData"
                legend-position="right"
                unit="条"
                height="100%"
                @tab-change="onWarnTabChange"
              />
            </div>
          </div>

          <!-- 右侧：近半年趋势折线图 -->
          <div class="warn-pane">
            <div class="pane-sub-head">
              <span class="bar-title">累计预警分布</span>
            </div>
            <div class="chart-flex-box">
              <LineChart
                :x-axis-data="warnTrendLabels"
                :values="warnTrendValues"
                name="累计预警"
                unit="条"
                smooth
                :area="true"
                color="#4a7c5d"
                height="100%"
              />
            </div>
            <div class="chart-note">
              累计预警 5 月 4 条 → 10 月 15 条（当月月末值）
            </div>
          </div>
        </div>
      </SectionBlock>
    </div>

    <!-- 下半区：四图一行（Flex 自适应填充剩余高度） -->
    <div class="bottom-row">
      <!-- 1. 工程项目进度情况 -->
      <SectionBlock type="project" title="工程项目进度情况" class="panel-card">
        <div class="legend-row center">
          <span><i class="dot plan"></i>计划进度</span>
          <span><i class="dot act"></i>实际进度</span>
        </div>
        <div class="chart-flex-box">
          <GanttChart :data="gantt" height="100%" />
        </div>
        <div class="chart-note">
          整体：计划 2025-05-01~2026-09-30 ｜ 实际 2025-05-20~2026-10-24
        </div>
      </SectionBlock>

      <!-- 2. 项目资金支付进度情况 -->
      <SectionBlock type="fund" title="项目资金支付进度情况" class="panel-card">
        <div class="chart-flex-box">
          <BarChart
            horizontal
            :x-axis-data="payLabels"
            :series="[
              { name: '合同金额', data: payC },
              { name: '已拨付', data: payP },
            ]"
            unit="万元"
            :decimals="1"
            height="100%"
          />
        </div>
        <div class="chart-note">{{ paySummary }}</div>
      </SectionBlock>

      <!-- 3. 分包单位响应项目情况 -->
      <SectionBlock type="subject" title="分包单位响应项目情况" class="panel-card">
        <template #titleExtra>
          <button class="btn-detail" type="button" @click="subVisible = true">
            详情 ▸
          </button>
        </template>
        <div class="chart-flex-box">
          <BarChart
            :x-axis-data="subLabels"
            :series="[
              { name: '历史供应项目数', data: subH },
              { name: '当前供应在建项目数', data: subC },
            ]"
            unit="个"
            height="100%"
          />
        </div>
        <div class="chart-note">
          5 家重点分包单位（当前供应 TOP5）｜ 虚线—当前平均水平
          {{ subAvgCurrent }} 个
        </div>
      </SectionBlock>

      <!-- 4. 进材价格走势 -->
      <SectionBlock type="project" title="进材价格走势" class="panel-card">
        <template #titleExtra>
          <div class="title-tools">
            <label class="mat-pick">
              <span>品类：</span>
              <select v-model="matIdx">
                <option :value="i" v-for="(m, i) in materials" :key="i">
                  {{ m.n }}
                </option>
              </select>
            </label>
            <button
              class="btn-detail"
              type="button"
              @click="matVisible = true"
            >
              详情 ▸
            </button>
          </div>
        </template>
        <div class="chart-flex-box">
          <LineChart
            :x-axis-data="matMonths"
            :series="[
              { name: '市场价格', data: matMkt, color: '#3b6ea5' },
              { name: '采购价格', data: matBuy, color: '#a8501f' },
            ]"
            :unit="matUnit"
            height="100%"
          />
        </div>
        <div class="chart-note">{{ matNote }}</div>
      </SectionBlock>

    </div>
    <!-- 弹窗 1：分包供应明细弹窗 -->
    <CockpitDialog
      :visible.sync="subVisible"
      title="分包供应明细"
      :sub-title="
        '按关联在建项目数从高到低排序 ｜ 本项目共 5 家重点分包单位 ｜ 当前平均 ' +
        subAvgCurrent +
        ' 个 · 历史平均 ' +
        subAvgHistory +
        ' 个'
      "
      wide
    >
      <div class="dt-wrap">
        <CockpitTable :columns="subColumns" :rows="subDetailRows" />
        <div class="dt-row-sum">
          当前平均 {{ fmt(subAvgCurrent) }} 个 ｜ 历史平均
          {{ fmt(subAvgHistory) }} 个
        </div>
      </div>
    </CockpitDialog>

    <!-- 弹窗 2：按预警大类（累计）明细弹窗 -->
    <CockpitDialog
      :visible.sync="catVisible"
      title="按预警大类（累计）"
      :sub-title="
        info.name +
        ' · 累计 ' +
        stats.warnCum +
        ' 条 ｜ 已处理 7 条 ｜ 当前待处理 8 条'
      "
      wide
    >
      <div class="dt-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>预警大类</th>
              <th>预警类型</th>
              <th>累计条数</th>
              <th>占比</th>
              <th>已处理条数</th>
              <th>当前待处理</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="(grp, gi) in warnCatDetail">
              <tr v-for="(row, ri) in grp.rows" :key="gi + '-' + ri">
                <td
                  v-if="ri === 0"
                  class="l"
                  :rowspan="grp.rows.length"
                  style="
                    font-weight: bold;
                    white-space: nowrap;
                    vertical-align: middle;
                    background: #fbfdfc;
                  "
                >
                  {{ grp.g }}<br /><span
                    style="font-size: 11px; font-weight: normal; color: #6f7d76"
                    >{{ grp.rows.length }} 类 ·
                    {{ fmt(grpTotal(grp)) }} 条</span
                  >
                </td>
                <td class="l">{{ row[0] }}</td>
                <td>{{ fmt(row[1]) }}</td>
                <td>{{ pct(row[1], stats.warnCum) }}%</td>
                <td>{{ fmt(row[2]) }}</td>
                <td style="color: #a8501f; font-weight: bold">
                  {{ fmt(row[1] - row[2]) }}
                </td>
              </tr>
            </template>
          </tbody>
          <tfoot>
            <tr>
              <td class="l" colspan="2">合计 20 类</td>
              <td>{{ fmt(stats.warnCum) }}</td>
              <td>100.0%</td>
              <td>7</td>
              <td>8</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </CockpitDialog>

    <!-- 弹窗 3：进材价格走势明细弹窗 -->
    <CockpitDialog
      :visible.sync="matVisible"
      :title="'进材价格明细 - ' + currentMatName"
      :sub-title="matNote"
      wide
    >
      <div class="dt-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>月份</th>
              <th>市场价格（{{ currentMatUnitRaw }}）</th>
              <th>采购价格（{{ currentMatUnitRaw }}）</th>
              <th>价差（采购 - 市场）</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(m, idx) in matMonths" :key="idx">
              <td>{{ m }}</td>
              <td>{{ fmt(matMkt[idx]) }}</td>
              <td>{{ fmt(matBuy[idx]) }}</td>
              <td
                :style="{
                  color:
                    matBuy[idx] - matMkt[idx] > 0 ? '#a8501f' : '#2d5a43',
                  fontWeight: 'bold',
                }"
              >
                {{
                  matBuy[idx] != null && matMkt[idx] != null
                    ? (matBuy[idx] - matMkt[idx] >= 0 ? "+" : "") +
                      fmt(matBuy[idx] - matMkt[idx])
                    : "-"
                }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </CockpitDialog>
  </div>
</template>
<script>
import {
  SectionBlock,
  CockpitTable,
  CockpitDialog,
  PieChart,
  BarChart,
  LineChart,
  GanttChart,
} from "../../components";
import { getA058185ZB, getCockpitModuleData } from "@/api/cockpitData";
import { formatNum, formatNumberFixed } from "@/libs/tools";
import BigNumber from "bignumber.js";

const INIT = getA058185ZB("project");

export default {
  name: "CockpitProjectBiz",
  components: {
    SectionBlock,
    CockpitTable,
    CockpitDialog,
    PieChart,
    BarChart,
    LineChart,
    GanttChart,
  },
  props: {
    project: { type: Object, default: null },
    scope: { type: String, default: "" },
  },
  data() {
    return {
      loading: false,
      info: { ...INIT.projInfo },
      stats: { ...INIT.projStats },
      gantt: INIT.gantt.map((g) => ({ ...g })),
      payLabels: [...INIT.payLabels],
      payC: [...INIT.payC],
      payP: [...INIT.payP],
      paySummary: INIT.paySummary,
      subLabels: [...INIT.subLabels],
      subH: [...INIT.subH],
      subC: [...INIT.subC],
      subAvgCurrent: INIT.subAvgCurrent,
      subAvgHistory: INIT.subAvgHistory,
      subDetail: INIT.subDetail.map((s) => ({ ...s, psText: s.ps.join("、") })),
      matMonths: [...INIT.matMonths],
      materials: INIT.materials.map((m) => ({ ...m })),
      matIdx: 0,
      warnCat: INIT.warnCat.map((w) => ({ ...w })),
      warnLevel: INIT.warnLevel.map((w) => ({ ...w })),
      warnSubj: INIT.warnSubj.map((w) => ({ ...w })),
      warnTrendLabels: [...INIT.warnTrendLabels],
      warnTrendValues: [...INIT.warnTrendValues],
      warnCatDetail: INIT.warnCatDetail,
      warnTabIndex: 0,
      subVisible: false,
      catVisible: false,
      matVisible: false,
      subColumns: [
        { title: "#", key: "idx", width: "40px" },
        {
          title: "分包单位名称",
          key: "n",
          align: "left",
          width: "130px",
          render: ({ value }) => ({ text: value, bold: true }),
        },
        {
          title: "关联在建项目数",
          key: "v",
          width: "110px",
          render: ({ value }) => ({
            text: String(value),
            color: "#2d5a43",
            bold: true,
          }),
        },
        { title: "关联在建项目名称", key: "psText", align: "left" },
        { title: "关联建设单位名称", key: "bu", align: "left", width: "170px" },
      ],
    };
  },
  computed: {
    warnMultiData() {
      return [
        {
          tab: "按预警大类",
          data: this.warnCat,
          unit: "条",
        },
        {
          tab: "按风险等级",
          data: this.warnLevel,
          unit: "条",
        },
        {
          tab: "按主体数量",
          data: this.warnSubj,
          unit: "条",
        },
      ];
    },
    warnSubTitle() {
      return `（累计 ${this.fmt(this.stats.warnCum)} 条 · 当前 ${this.fmt(
        this.stats.warnCur
      )} 条 · 已处理 7 条 · 待提级处理 0 条）`;
    },
    currentMatName() {
      const m = this.materials[this.matIdx];
      return m ? m.n : "";
    },
    currentMatUnitRaw() {
      const m = this.materials[this.matIdx];
      return m ? m.u : "";
    },
    matMkt() {
      return (
        (this.materials[this.matIdx] && this.materials[this.matIdx].mkt) || []
      );
    },
    matBuy() {
      return (
        (this.materials[this.matIdx] && this.materials[this.matIdx].buy) || []
      );
    },
    matUnit() {
      const m = this.materials[this.matIdx];
      return m ? m.u.replace("元/", "") : "";
    },
    matNote() {
      const m = this.materials[this.matIdx];
      if (!m || !m.mkt || !m.buy || !m.mkt.length || !m.buy.length) return "";
      const em = m.mkt.slice(-1)[0];
      const eb = m.buy.slice(-1)[0];
      const gv = eb - em;
      const sign = gv >= 0 ? "高" : "低";
      return (
        "单位：" +
        m.u +
        " ｜ 本月采购价较市场价" +
        sign +
        " " +
        Math.abs(gv) +
        " " +
        m.u.replace("元/", "") +
        "（" +
        formatNumberFixed(BigNumber(Math.abs(gv)).div(em).times(100), 1) +
        "%）"
      );
    },
    subDetailRows() {
      return this.subDetail.map((d, i) => ({ ...d, idx: i + 1 }));
    },
  },
  mounted() {
    this.loadBiz();
  },
  methods: {
    onWarnTabChange({ index }) {
      this.warnTabIndex = index;
    },
    fmt(value) {
      return formatNum(value);
    },
    grpTotal(grp) {
      return grp.rows.reduce((a, r) => a + r[1], 0);
    },
    pct(v, total) {
      const denom = BigNumber(total);
      if (!total || denom.isNaN() || denom.isZero()) return "-";
      return formatNumberFixed(BigNumber(v).div(denom).times(100), 1);
    },
    loadBiz() {
      const projectName =
        (this.project && (this.project.name || this.project.id)) || "";
      const proj = projectName || this.info.name;
      this.loading = true;
      const mods = [
        {
          module: "contractProgress",
          key: "contract",
          opts: { pagetype: "project", scope: this.scope, project: proj },
        },
        {
          module: "subSupply",
          key: "sub",
          opts: { pagetype: "project", scope: this.scope, project: proj },
        },
        {
          module: "project.warnRoll",
          key: "warn",
          opts: { pagetype: "project", scope: this.scope, project: proj },
        },
        {
          module: "project.warnEff",
          key: "eff",
          opts: { pagetype: "project", scope: this.scope, project: proj },
        },
      ];
      Promise.all(
        mods.map((it) =>
          getCockpitModuleData(it.module, it.opts)
            .then((r) => ({
              key: it.key,
              data: (r && r.data) || {},
              mock: !(
                r &&
                r.data &&
                typeof r.data === "object" &&
                Object.keys(r.data).length
              ),
            }))
            .catch(() => ({ key: it.key, data: {}, mock: true }))
        )
      )
        .then((res) => {
          const map = {};
          res.forEach((r) => {
            map[r.key] = r;
          });
          this.applyModules(map);
        })
        .finally(() => {
          this.loading = false;
        });
    },
    applyModules(map) {
      const apply = (key, fields) => {
        const r = map && map[key];
        if (r && !r.mock && r.data && typeof r.data === "object") {
          fields.forEach((f) => {
            if (r.data[f] != null) this[f] = r.data[f];
          });
        }
      };
      apply("contract", ["gantt", "payLabels", "payC", "payP", "paySummary"]);
      apply("sub", [
        "subLabels",
        "subH",
        "subC",
        "subAvgCurrent",
        "subAvgHistory",
        "subDetail",
      ]);
      apply("warn", [
        "warnCat",
        "warnLevel",
        "warnSubj",
        "warnTrendLabels",
        "warnTrendValues",
      ]);
      apply("eff", ["warnCatDetail"]);
    },
  },
};
</script>
<style lang="less" scoped>
.p-biz {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  box-sizing: border-box;
  overflow: hidden; /* 锁死整页不出现滚动条，滚动限制在子节点内部 */
}

/* 精准命中 <SectionBlock class="panel-card"> 自身（即 .sec-block.panel-card） */
.panel-card.sec-block {
  height: 100%;
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  margin-bottom: 0;
  overflow: hidden;

  ::v-deep .section-title {
    flex-shrink: 0;
  }
}

/* ================= 上半区：左项目信息 + 右预警情况 ================= */
.top-row {
  flex: 48 1 0;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 38fr) minmax(0, 62fr);
  gap: 10px;
}

/* 左侧项目信息：强制锁死高度并触发内部滚动条 */
.info-scroll-wrap {
  flex: 1 1 0;
  height: 0;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding-right: 2px;

  &::-webkit-scrollbar {
    width: 4px;
  }
  &::-webkit-scrollbar-thumb {
    background: #c7d4cd;
    border-radius: 2px;
  }
}

.info-table {
  background: #fff;
  border: 1px solid #dde5e0;
  border-collapse: collapse;
  width: 100%;
  table-layout: fixed;

  td {
    border: 1px solid #dde5e0;
    padding: 5px 10px;
    font-size: 12px;
    line-height: 1.45;
    color: #3a3a3a;
    word-break: break-all;
  }

  td.label {
    width: 124px;
    background: #e8f0eb;
    color: #1f4634;
    font-weight: bold;
    text-align: center;
    font-size: 11.5px;
    line-height: 1.35;
  }
}

/* 右侧预警区标题副文案 */
.p-biz-warn {
  ::v-deep .section-title small {
    color: #4b5563;
    font-weight: 500;
  }
}

/* 右侧预警双子面板 */
.warn-split-body {
  flex: 1 1 0;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
  gap: 14px;
  padding-top: 2px;
}

.warn-pane {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;

  /* 调整 PieChart 内部样式使其更契合单屏紧凑高度 */
  ::v-deep .cockpit-pie-wrapper {
    .pie-tabs-header {
      margin-bottom: 6px;
      padding: 2px;
      .pie-tab-item {
        padding: 2px 10px;
        font-size: 11.5px;
      }
    }
    .pie-content-body.legend-right {
      gap: 8px;
      .pie-chart-box {
        width: 46%;
      }
      .pie-legend-box {
        width: 54%;
        gap: 6px;
        .legend-row {
          padding: 2px 4px;
          font-size: 12px;
        }
      }
    }
  }
}

.pane-sub-head {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  margin-bottom: 6px;

  .bar-title {
    position: relative;
    padding-left: 8px;
    font-size: 12.5px;
    font-weight: bold;
    color: #1f4634;
    line-height: 16px;

    &::before {
      content: "";
      position: absolute;
      left: 0;
      top: 2px;
      bottom: 2px;
      width: 3px;
      border-radius: 2px;
      background: #2d5a43;
    }
  }
}

/* ================= 下半区：四图一行 ================= */
.bottom-row {
  flex: 52 1 0;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

/* 饼图专用弹性容器（保留 PieChart 自身内部 flex 布局） */
.pie-flex-box {
  flex: 1 1 0;
  height: 0;
  min-height: 0;
  width: 100%;
  position: relative;
}

/* 折线图 / 柱状图 / 甘特图专用弹性容器 */
.chart-flex-box {
  flex: 1 1 0;
  height: 0;
  min-height: 0;
  width: 100%;
  position: relative;
  display: flex;
  flex-direction: column;

  ::v-deep > div {
    flex: 1 1 0;
    height: 100% !important;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
}

.legend-row {
  flex-shrink: 0;
  display: flex;
  gap: 14px;
  font-size: 11px;
  color: #6f7d76;
  margin-bottom: 4px;

  &.center {
    justify-content: center;
  }

  span {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .dot {
    width: 10px;
    height: 10px;
    border-radius: 2px;
    display: inline-block;
    &.plan {
      background: #7ba88f;
    }
    &.act {
      background: #2d5a43;
    }
    &.contract {
      background: #4a7c5d;
    }
    &.paid {
      background: #3b6ea5;
    }
  }
}

/* 右上角工具栏（品类下拉 + 详情按钮）同行排列 */
.title-tools {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.mat-pick {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  color: #4b5563;

  select {
    font-size: 11.5px;
    padding: 2px 8px;
    border: 1px solid #cfdcd4;
    border-radius: 4px;
    background: #fff;
    color: #1f4634;
    outline: none;
    cursor: pointer;
  }
}

.chart-note {
  flex-shrink: 0;
  font-size: 10.5px;
  color: #6f7d76;
  line-height: 1.4;
  margin-top: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* SectionBlock 右上角详情按钮 */
.btn-detail {
  font-size: 11px;
  color: #2d5a43;
  background: #f2f6f4;
  border: 1px solid #cfdcd4;
  border-radius: 4px;
  padding: 2px 8px;
  cursor: pointer;
  line-height: 16px;
  white-space: nowrap;
  transition: all 0.15s;

  &:hover {
    color: #fff;
    background: #2d5a43;
    border-color: #2d5a43;
  }
}

/* 弹窗内部表格样式 */
.dt-wrap {
  max-height: 60vh;
  overflow: auto;
}
.dt-row-sum {
  font-size: 12px;
  color: #2d5a43;
  font-weight: bold;
  margin-top: 8px;
}
.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  background: #fff;
  th,
  td {
    border: 1px solid #dde5e0;
    padding: 6px 8px;
    text-align: center;
  }
  td.l {
    text-align: left;
  }
  thead th {
    background: #1f4634;
    color: #fff;
    font-size: 12px;
  }
  tfoot td {
    background: #e3ede8;
    font-weight: 700;
    color: #1f4634;
    border-top: 2px solid #7ba88f;
  }
}
</style>