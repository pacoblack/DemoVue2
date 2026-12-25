<template>
  <div class="global-fund-tree">
    <div class="tree-canvas" ref="scrollWrap">
      <div class="tree-graph-inner" ref="container"></div>
    </div>
    <!-- 节点悬浮 tooltip（自定义 DOM，避免 G6 内置 Tooltip 插件受容器定位/裁剪影响） -->
    <div ref="tip" class="tree-tip"></div>
  </div>
</template>

<script>
import G6 from "@antv/g6";
import { formatNumberFixed } from "@/libs/tools";
import BigNumber from "bignumber.js";

// ==================== 1. 树状图交互与节点数量配置 ====================
const TREE_CONFIG = {
  enableDrag: false, // 是否允许拖拽移动画布
  enableZoom: false, // 是否允许滚轮放大/缩小画布
  maxBuCount: 3,    // 单个二级中心下三级节点（bu）最大展示数量（包含 "..." 节点本身）
  nodeGapX: 14,     // 同层相邻节点之间的最小横向间距（px）
  levelGapY: 76,    // 上下相邻层级之间的连线高度间距（px）
  nodePaddingY: 8,  // 节点内部文字上下留白（px）

  nodeSize: {
    hq: { w: 216, h: 64 },     // 一级：总部
    center: { w: 158, h: 79 }, // 二级：联勤保障中心
    bu: { w: 114, h: 94 },     // 三级：建设单位（以及省略号 "..." 节点）
    psum: { w: 114, h: 79 }    // 四级：项目汇总（以及省略号下方的汇聚节点）
  }
};

// 模块级标志：G6 4.x 无 G6.getNode，用该标志确保自定义节点/边只注册一次
let treeNodeRegistered = false;
let treeEdgeRegistered = false;
// 线宽分母 = 根节点 HQ 合同额（对齐 HTML maxC）。registerEdgeType 的 draw 内 `this` 为 g6 形状实例，启用模块级变量
let TREE_MAX_C = 241000;
// 悬停高亮三态：hover 当前节点高亮描边 / path 祖先链路液线填充 / dim 非链路元素淡出
const NODE_STATE = {
  HOVER: "hover",
  PATH: "path-light",
  DIM: "dim"
};

// 节点盒尺寸读取函数（中心原点，从 TREE_CONFIG 动态读取宽高）
const NODE_SIZE = (level) => {
  return TREE_CONFIG.nodeSize[level] || TREE_CONFIG.nodeSize.psum;
};

// 层级样式，对齐 HTML pg-g-fund 的 STY，level 对应的层级：
// hq=根节点（总部，第1层）/ center=二级节点（联勤保障中心）/ bu=三级节点（建设单位）/ psum=四级节点（项目汇总）
const LEVEL_STYLE = {
  hq: {
    fill: "#2d5a43",
    stroke: "#1f4634",
    title: "#ffffff",
    sub: "rgba(255,255,255,.9)",
    amt: "#ffd98a"
  },
  center: {
    fill: "#4a7c5d",
    stroke: "#3a6b50",
    title: "#ffffff",
    sub: "rgba(255,255,255,.82)",
    amt: "#eaf6ef"
  },
  bu: {
    fill: "#ffffff",
    stroke: "#7ba88f",
    title: "#1f4634",
    sub: "#6f7d76",
    amt: "#2d5a43"
  },
  psum: {
    fill: "#eef6f1",
    stroke: "#4a7c5d",
    title: "#1f4634",
    sub: "#6f7d76",
    amt: "#2d5a43"
  }
};

// 直接为边关键形状设置线宽/透明度（不改 path，避免正交折线被重算回退；不依赖 g6 状态增量，即时生效）
function hoverEdge(e, isPath) {
  if (e && typeof e.getKeyShape === "function") {
    const ks = e.getKeyShape();
    const baseLw = (e.getModel && e.getModel()._baseLw) || 1.1;
    const style = isPath
      ? { stroke: "#337050", lineWidth: baseLw + 2.4, opacity: 1 }
      : { stroke: "#b6c9be", lineWidth: baseLw, opacity: 0.9 };
    ks.attr(style);
  }
}

const fmtY = (w) => {
  const val = Number(w);
  return formatNumberFixed(BigNumber(Number.isFinite(val) ? val : 0).div(10000), 2) + "亿";
};

// 非链路节点 dim 时叠加的白色蒙版透明度（0~1：越接近 0 越透明，越接近 1 白纱效果越浓）
const MASK_OPACITY = 0.8;
export default {
  name: "CockpitGlobalFundTree",
  props: {
    data: { type: Object, default: () => null }
  },
  data() {
    return {
      graph: null,
      resizeObserver: null
    };
  },
  watch: {
    data: {
      deep: true,
      handler(d) {
        if (this.graph) {
          this.render(d);
        }
      }
    }
  },
  mounted() {
    this.$nextTick(() => {
      this.init();
      if (typeof ResizeObserver !== "undefined" && this.$el) {
        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(this.$el);
      }
    });
    this._onResize = () => this.resize();
    window.addEventListener("resize", this._onResize);
  },
  beforeDestroy() {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this._onResize) {
      window.removeEventListener("resize", this._onResize);
      this._onResize = null;
    }
    this.destroy();
  },
  methods: {
    // 计算横向适配宽度后的画布尺寸（宽度严丝合缝铺满父容器，高度按树实际内容高度展开以触发外层竖向滚动条）
    fitCanvasToParent(gData) {
      const wrap = this.$refs.scrollWrap;
      const el = this.$refs.container;
      if (!wrap || !el || !this.graph) return;

      const viewW = wrap.clientWidth || this.$el.clientWidth || 900;
      const viewH = wrap.clientHeight || this.$el.clientHeight || 440;
      const contentW = (gData && gData.W) || viewW;
      const contentH = (gData && gData.H) || viewH;

      const scale = Math.min(1, (viewW - 16) / contentW);
      const scaledH = Math.ceil(contentH * scale) + 24;
      const finalH = Math.max(viewH, scaledH);

      el.style.height = finalH + "px";
      this.graph.changeSize(viewW, finalH);

      const offsetX = Math.max(8, (viewW - contentW * scale) / 2);
      const group = this.graph.get("group");
      if (group) {
        group.resetMatrix();
        group.scale(scale, scale);
        group.translate(offsetX, 12);
      }
    },

    init() {
      const el = this.$refs.container;
      const wrap = this.$refs.scrollWrap;
      if (!el || !wrap) return;
      this.registerNodeType();
      this.registerEdgeType();
      const width = wrap.clientWidth || 900;
      const height = wrap.clientHeight || 440;

      const defaultModes = [];
      if (TREE_CONFIG.enableDrag) defaultModes.push("drag-canvas");
      if (TREE_CONFIG.enableZoom) defaultModes.push("zoom-canvas");

      this.graph = new G6.Graph({
        container: el,
        width,
        height,
        animate: false,
        modes: {
          default: defaultModes
        },
        defaultNode: { type: "tree-node" },
        defaultEdge: { type: "tree-edge" }
      });
      this.bindEvents();
      this.registerTooltip();
      this.render(this.data);
    },

    render(d) {
      if (!this.graph || !d) return;
      const g = this.buildData(d);
      this._lastGraphData = g;
      if (Number(d.c)) TREE_MAX_C = Number(d.c);
      this.clearHover();
      this.graph.changeData(g);
      this.graph.render();
      this.fitCanvasToParent(g);
    },

    resetLayout() {
      if (!this.graph) return;
      this.graph.render();
      this.fitCanvasToParent(this._lastGraphData);
    },

    resize() {
      if (!this.graph) return;
      this.fitCanvasToParent(this._lastGraphData);
    },

    destroy() {
      if (this.graph) {
        this.graph.destroy();
        this.graph = null;
      }
      const tip = this.$refs.tip;
      if (tip) {
        tip.style.display = "none";
        tip.innerHTML = "";
      }
    },
    // 节点悬浮 tooltip（支持普通节点、同父级折叠后的 "..." 节点及其汇聚的四级节点）
    registerTooltip() {
      const tip = this.$refs.tip;
      if (!tip) return;

      const content = (m) => {
        const b = (v) => fmtY(v || 0);

        // 1. 三级节点折叠后的 "..." 节点明细（仅同父级兄弟）
        if (m.isEllipsis && m.level === "bu" && Array.isArray(m.omittedList)) {
          const MAX_SHOW = 6;
          const showList = m.omittedList.slice(0, MAX_SHOW);
          const remainCount = m.omittedList.length - showList.length;

          const listHtml = showList
            .map((item) => {
              const rateStr = item.c
                ? formatNumberFixed(BigNumber(item.paid || 0).div(item.c).times(100), 1) + "%"
                : "-";
              return `<div style="padding:4px 0;border-bottom:1px dashed rgba(255,255,255,0.2);">
                <div style="font-weight:bold;color:#ffd98a;">${item.name || "未命名单位"}</div>
                <div style="font-size:11px;margin-top:2px;">投资 <b>${b(item.inv)}</b> ｜ 合同 <b>${b(item.c)}</b> ｜ 拨付 <b>${b(item.paid)}</b> (${rateStr})</div>
              </div>`;
            })
            .join("");

          const moreHtml =
            remainCount > 0
              ? `<div style="padding-top:4px;color:rgba(255,255,255,0.75);font-size:11px;">...其余 ${remainCount} 家单位已省略</div>`
              : "";

          return (
            `<div class="tt">${m.centerName ? m.centerName + " · " : ""}已折叠建设单位（共 ${m.omittedList.length} 家）</div>` +
            `<div class="ts">仅包含当前中心下同级折叠的建设单位</div>` +
            `<div style="margin-top:4px;">${listHtml}${moreHtml}</div>`
          );
        }

        // 2. 四级汇聚节点（由被折叠兄弟节点的子节点汇聚而成）
        if (m.isEllipsis && m.level === "psum") {
          const rate = m.c
            ? formatNumberFixed(BigNumber(m.paid || 0).div(m.c).times(100), 1) + "%"
            : "-";
          return (
            `<div class="tt">折叠单位项目汇总（共 ${m.n || 0} 个项目）</div>` +
            `<div class="ts">汇聚自其余 ${m.omittedCount || 0} 家建设单位的项目汇总</div>` +
            `<div class="tv">投资额 <b>${b(m.inv)}</b><br>合同额 <b>${b(m.c)}</b><br>拨付额 <b>${b(m.paid)}</b><br>拨付率 <b>${rate}</b></div>`
          );
        }

        // 3. 普通节点
        const rate = m.c
          ? formatNumberFixed(BigNumber(m.paid || 0).div(m.c).times(100), 1) + "%"
          : "-";
        const lvName =
          {
            hq: "总部",
            center: "联勤保障中心",
            bu: "建设单位",
            psum: "项目汇总"
          }[m.level] || "节点";
        let t = '<div class="tt">' + (m.name || "") + "</div>";
        t +=
          '<div class="ts">' +
          lvName +
          (m.war && m.level === "center" ? " · " + m.war : "") +
          "</div>";
        t +=
          '<div class="tv">投资额 <b>' +
          b(m.inv) +
          "</b><br>合同额 <b>" +
          b(m.c) +
          "</b><br>拨付额 <b>" +
          b(m.paid) +
          "</b><br>拨付率 <b>" +
          rate +
          "</b></div>";
        if (m.level === "psum")
          t +=
            '<div class="ts">该建设单位的项目汇总 · 点击查看项目明细（按单位展开）</div>';
        return t;
      };

      const position = (e, cx, cy) => {
        const rect = this.$el.getBoundingClientRect();
        let left = (typeof cx === "number" ? cx : e.clientX) - rect.left + 14;
        let top = (typeof cy === "number" ? cy : e.clientY) - rect.top + 12;
        const tipW = tip.offsetWidth || 190;
        const tipH = tip.offsetHeight || 150;
        if (left + tipW > rect.width - 8) left = left - tipW - 20;
        if (top + tipH > rect.height - 8) top = top - tipH - 16;
        tip.style.left = Math.max(4, Math.floor(left)) + "px";
        tip.style.top = (top < 4 ? 4 : Math.floor(top)) + "px";
      };

      this.graph.on("node:mouseenter", (e) => {
        const item = e && e.item;
        if (!item) return;
        const html = content(item.getModel());
        tip.innerHTML = html;
        tip.style.display = "block";
        position(e);
      });
      this.graph.on("node:mousemove", (e) => {
        position(e);
      });
      this.graph.on("node:mouseleave", () => {
        tip.style.display = "none";
        tip.innerHTML = "";
      });
    },

    registerNodeType() {
      if (treeNodeRegistered) return;
      function text(group, x, y, content, fontSize, fontWeight, fill) {
        group.addShape("text", {
          attrs: {
            x,
            y,
            text: String(content),
            fontSize,
            fontWeight,
            fill,
            textAlign: "center",
            textBaseline: "middle"
          }
        });
      }
      G6.registerNode(
        "tree-node",
        {
          draw(cfg, group) {
            const {
              level = "psum",
              name = "",
              war = "",
              n,
              inv,
              c,
              paid
            } = cfg;
            const st = LEVEL_STYLE[level] || LEVEL_STYLE.psum;
            const { w, h } = NODE_SIZE(level);

            const keyShape = group.addShape("rect", {
              attrs: {
                x: -w / 2,
                y: -h / 2,
                width: w,
                height: h,
                radius: 7,
                fill: cfg.isEllipsis
                  ? level === "bu"
                    ? "#f7faf8"
                    : "#eef6f1"
                  : st.fill,
                stroke: st.stroke,
                lineWidth: level === "hq" ? 2 : 1.2,
                lineDash: cfg.isEllipsis ? [4, 3] : null
              }
            });

            // 三级折叠节点 "..."
            if (cfg.isEllipsis && level === "bu") {
              text(group, 0, -h * 0.22, "...", 18, 700, st.title);
              text(
                group,
                0,
                h * 0.08,
                `其余 ${cfg.omittedCount || 0} 家单位`,
                9,
                500,
                st.sub
              );
              text(
                group,
                0,
                h * 0.28,
                "拨 " + fmtY(paid),
                8.5,
                600,
                st.amt
              );
              return keyShape;
            }

            // 普通节点 & 四级汇聚节点均复用统一样式排版
            const nameFs =
              level === "bu"
                ? name.length > 12
                  ? 8.5
                  : 10.5
                : level === "center"
                ? 11
                : 11;
            const rateTxt = c
              ? formatNumberFixed(BigNumber(paid).div(c).times(100), 1) + "%"
              : "-";

            const TITLE_MAX_LEN = Math.max(6, Math.floor((w - 16) / nameFs));
            const title =
              name.length > TITLE_MAX_LEN
                ? Array.from(name).slice(0, TITLE_MAX_LEN).join("") + "..."
                : name;

            const rows = [[title, nameFs, 700, st.title]];
            if (level === "hq") {
              rows.push([
                "投 " +
                  fmtY(inv) +
                  " ｜ 合 " +
                  fmtY(c) +
                  " ｜ 拨 " +
                  fmtY(paid),
                9,
                500,
                st.sub
              ]);
              rows.push(["拨付率 " + rateTxt, 8.5, 600, st.amt]);
            } else if (level === "center") {
              rows.push([war, 8.5, 400, st.sub]);
              rows.push(["投 " + fmtY(inv), 8.5, 500, st.sub]);
              rows.push([
                "合 " + fmtY(c) + " ｜ 拨 " + fmtY(paid),
                9.5,
                700,
                st.amt
              ]);
            } else if (level === "bu") {
              const subLine = (n || 0) + " 个项目";
              rows.push([subLine, 8.5, 400, st.sub]);
              rows.push(["投 " + fmtY(inv), 8.5, 500, st.sub]);
              rows.push(["合 " + fmtY(c), 8.5, 500, st.sub]);
              rows.push(["拨 " + fmtY(paid), 9.5, 700, st.amt]);
            } else {
              const subLine = (n || 0) + " 个项目";
              rows.push([subLine, 8.5, 400, st.sub]);
              rows.push(["投 " + fmtY(inv), 8.5, 500, st.sub]);
              rows.push([
                "合 " + fmtY(c) + " ｜ 拨 " + fmtY(paid),
                9.5,
                700,
                st.amt
              ]);
            }

            const pad = TREE_CONFIG.nodePaddingY || 8;
            const rowCount = rows.length || 1;
            const rowH = (h - pad * 2) / rowCount;
            const startY = -h / 2 + pad + rowH / 2;

            rows.forEach((row, i) => {
              text(
                group,
                0,
                startY + i * rowH,
                row[0],
                row[1],
                row[2],
                row[3]
              );
            });
            return keyShape;
          },
          setStateStyle() {
            return {};
          }
        },
        "single-node"
      );
      treeNodeRegistered = true;
    },

    registerEdgeType() {
      if (treeEdgeRegistered) return;
      const lwFn = (c, mx) => 1.05 + 2.25 * Math.sqrt(Math.max(0.02, c / mx));
      const coefOf = (level) =>
        level === "center" ? 1 : level === "bu" ? 0.8 : 0.9;
      G6.registerEdge(
        "tree-edge",
        {
          draw(cfg, group) {
            let sx, sy, ex, ey;
            let useModel = false;
            try {
              const s = cfg.sourceNode && cfg.sourceNode.getModel();
              const t = cfg.targetNode && cfg.targetNode.getModel();
              if (
                s &&
                t &&
                typeof s.x === "number" &&
                typeof t.x === "number"
              ) {
                sx = s.x;
                sy = s.y + NODE_SIZE(s.level).h / 2;
                ex = t.x;
                ey = t.y - NODE_SIZE(t.level).h / 2;
                useModel = true;
              }
            } catch (e) {}
            if (!useModel) {
              const sp = cfg.startPoint || { x: 0, y: 0 };
              const ep = cfg.endPoint || { x: sp.x, y: sp.y + 1 };
              sx = sp.x;
              sy = sp.y;
              ex = ep.x;
              ey = ep.y;
            }
            const my = sy + (ey - sy) / 2;
            const path = [
              ["M", sx, sy],
              ["L", sx, my],
              ["L", ex, my],
              ["L", ex, ey]
            ];
            let lw = 1.1;
            const tc = cfg.targetNode && cfg.targetNode.getModel();
            if (tc) {
              const c = Number(tc.c) || (tc && Number(tc.c)) || 1;
              lw = lwFn(c, TREE_MAX_C) * coefOf(tc.level);
            }
            cfg._baseLw = lw;
            return group.addShape("path", {
              attrs: {
                path,
                stroke: "#b6c9be",
                lineWidth: lw,
                lineCap: "round",
                opacity: 0.9,
                endArrow: false
              }
            });
          },
          getStateStyle() {
            return {};
          }
        },
        "single-edge"
      );
      treeEdgeRegistered = true;
    },

    // 按各自父节点独立局部折叠（maxBuCount 包含 "..."，且被折叠节点的四级子节点也同步汇聚为 1 个节点）
    buildData(src) {
      const nodes = [];
      const edges = [];

      // maxBuCount 包含 "..." 节点本身，最小为 2（至少保留 1 个真实节点 + 1 个 "..."）
      const maxBu = Math.max(2, Number(TREE_CONFIG.maxBuCount) || 3);
      const allDisplaySlots = [];
      const centerPlans = [];

      // 1. 遍历每个二级中心，独立处理其下属三级节点与四级子节点
      (src.children || []).forEach((cn) => {
        const cnChildren = cn.children || [];
        const needCollapse = cnChildren.length > maxBu;
        const keepCount = needCollapse ? maxBu - 1 : cnChildren.length;

        const keptList = cnChildren.slice(0, keepCount);
        const omittedList = needCollapse ? cnChildren.slice(keepCount) : [];

        const slots = [...keptList];
        let ellipsisBuNode = null;
        let ellipsisPsumNode = null;

        if (needCollapse) {
          const ellipsisBuId = `__bu_ellipsis_${cn.id}__`;
          const ellipsisPsumId = `__psum_ellipsis_${cn.id}__`;

          // 收集被折叠兄弟节点的所有四级子节点
          const omittedPsumList = [];
          omittedList.forEach((bu) => {
            if (Array.isArray(bu.children) && bu.children.length > 0) {
              omittedPsumList.push(...bu.children);
            }
          });

          // 构建三级 "..." 节点（聚合当前中心下被折叠的兄弟单位）
          ellipsisBuNode = {
            id: ellipsisBuId,
            level: "bu",
            name: "...",
            centerName: cn.name || "",
            n: omittedList.reduce((s, b) => s + Number(b.n || 0), 0),
            inv: omittedList.reduce((s, b) => s + Number(b.inv || 0), 0),
            c: omittedList.reduce((s, b) => s + Number(b.c || 0), 0),
            paid: omittedList.reduce((s, b) => s + Number(b.paid || 0), 0),
            isEllipsis: true,
            omittedCount: omittedList.length,
            omittedList
          };
          slots.push(ellipsisBuNode);

          // 构建汇聚后的四级子节点（聚合被折叠兄弟单位的所有子节点）
          if (omittedPsumList.length > 0) {
            ellipsisPsumNode = {
              id: ellipsisPsumId,
              level: "psum",
              name: "折叠项目汇总",
              n: omittedPsumList.reduce((s, p) => s + Number(p.n || 0), 0),
              inv: omittedPsumList.reduce((s, p) => s + Number(p.inv || 0), 0),
              c: omittedPsumList.reduce((s, p) => s + Number(p.c || 0), 0),
              paid: omittedPsumList.reduce((s, p) => s + Number(p.paid || 0), 0),
              isEllipsis: true,
              omittedCount: omittedList.length,
              omittedPsumList
            };
          }
        }

        const startSlotIdx = allDisplaySlots.length;
        slots.forEach((s) => allDisplaySlots.push(s));
        const endSlotIdx = allDisplaySlots.length - 1;

        centerPlans.push({
          center: cn,
          keptList,
          ellipsisBuNode,
          ellipsisPsumNode,
          startSlotIdx,
          endSlotIdx
        });
      });

      // 2. 根据全局展示槽位总数动态计算画布宽高与各层中心 Y 坐标
      const slotCount = allDisplaySlots.length || 1;
      const mx = 40;
      const myTop = 24;

      const maxColNodeW = Math.max(
        TREE_CONFIG.nodeSize.bu.w,
        TREE_CONFIG.nodeSize.psum.w
      );
      const minSlotW = maxColNodeW + (TREE_CONFIG.nodeGapX || 14);
      const W = Math.max(960, slotCount * minSlotW + mx * 2);

      const gapY = TREE_CONFIG.levelGapY || 76;
      const szHq = NODE_SIZE("hq");
      const szCtr = NODE_SIZE("center");
      const szBu = NODE_SIZE("bu");
      const szPsum = NODE_SIZE("psum");

      const Y = {
        hq: myTop + szHq.h / 2,
        ctr: myTop + szHq.h + gapY + szCtr.h / 2,
        bu: myTop + szHq.h + gapY + szCtr.h + gapY + szBu.h / 2,
        unt: myTop + szHq.h + gapY + szCtr.h + gapY + szBu.h + gapY + szPsum.h / 2
      };
      const H = Y.unt + szPsum.h / 2 + myTop;

      const slot = (W - mx * 2) / slotCount;
      const xOf = (gi) => mx + (gi + 0.5) * slot;
      const slotIndexMap = {};
      allDisplaySlots.forEach((item, gi) => {
        slotIndexMap[item.id] = gi;
      });

      const push = (m, x, y, extra = {}) => {
        nodes.push({
          id: m.id,
          level: m.level,
          name: m.name || "",
          war: m.war || "",
          n: m.n,
          inv: m.inv,
          c: m.c,
          paid: m.paid,
          x,
          y,
          ...extra
        });
      };

      // 3. 渲染根节点 (hq 总部)
      const rootId = src.id || "hq";
      push({ ...src, id: rootId }, W / 2, Y.hq);

      // 4. 逐个中心渲染二级、三级（含 "..."）、四级（含汇聚子节点）及连线
      centerPlans.forEach((plan) => {
        const {
          center: cn,
          keptList,
          ellipsisBuNode,
          ellipsisPsumNode,
          startSlotIdx,
          endSlotIdx
        } = plan;

        // 二级中心节点 X 坐标居中对齐自己名下的槽位
        const cx =
          endSlotIdx >= startSlotIdx
            ? (xOf(startSlotIdx) + xOf(endSlotIdx)) / 2
            : W / 2;

        push(cn, cx, Y.ctr);
        edges.push({ source: src.id || "hq", target: cn.id, type: "tree-edge" });

        // 4.1 渲染保留的真实三级节点及其四级子节点
        keptList.forEach((bu) => {
          const bx = xOf(slotIndexMap[bu.id]);
          push(bu, bx, Y.bu);
          edges.push({ source: cn.id, target: bu.id, type: "tree-edge" });

          if (bu.children && bu.children[0]) {
            push(bu.children[0], bx, Y.unt);
            edges.push({
              source: bu.id,
              target: bu.children[0].id,
              type: "tree-edge"
            });
          }
        });

        // 4.2 渲染该中心专属的 "..." 三级节点及其汇聚四级子节点
        if (ellipsisBuNode) {
          const ex = xOf(slotIndexMap[ellipsisBuNode.id]);
          push(ellipsisBuNode, ex, Y.bu, {
            isEllipsis: true,
            centerName: ellipsisBuNode.centerName,
            omittedCount: ellipsisBuNode.omittedCount,
            omittedList: ellipsisBuNode.omittedList
          });
          edges.push({
            source: cn.id,
            target: ellipsisBuNode.id,
            type: "tree-edge"
          });

          if (ellipsisPsumNode) {
            push(ellipsisPsumNode, ex, Y.unt, {
              isEllipsis: true,
              omittedCount: ellipsisPsumNode.omittedCount,
              omittedPsumList: ellipsisPsumNode.omittedPsumList
            });
            edges.push({
              source: ellipsisBuNode.id,
              target: ellipsisPsumNode.id,
              type: "tree-edge"
            });
          }
        }
      });

      return { nodes, edges, W, H };
    },

    bindEvents() {
      const g = this.graph;
      g.on("node:click", (evt) => {
        const item = evt.item;
        if (!item) return;
        const model = item.getModel();
        if (model && model.isEllipsis) return; // 省略节点不触发点击下钻
        this.$emit("node-click", model);
      });
      g.on("node:mouseenter", (evt) => this.hoverPath(evt.item));
      g.on("node:mouseleave", () => this.clearHover());
    },

    hoverPath(item) {
      if (!item) return;
      const g = this.graph;
      const nodes = g.getNodes();
      const edges = g.getEdges();
      this.clearHover();
      const target = item.getModel().id;
      const inEdgeOf = {};
      edges.forEach((e) => {
        const m = e.getModel();
        (inEdgeOf[m.target] = inEdgeOf[m.target] || []).push(e);
      });
      const pathNodes = new Set();
      const pathEdges = new Set();

      // 支持一条或多条入边（当 "..." 节点汇聚多个中心时，可同时高亮所有上游中心）
      const queue = [target];
      let guard = 0;
      while (queue.length && guard++ < nodes.length * 4) {
        const cur = queue.shift();
        pathNodes.add(cur);
        const parentEdges = inEdgeOf[cur] || [];
        parentEdges.forEach((pe) => {
          const pm = pe.getModel();
          pathEdges.add(pm.source + "->" + pm.target);
          if (!pathNodes.has(pm.source)) {
            queue.push(pm.source);
          }
        });
      }

      nodes.forEach((n) => {
        n.clearStates();
        if (pathNodes.has(n.getModel().id)) {
          g.setItemState(n, NODE_STATE.PATH, true);
        } else {
          g.setItemState(n, NODE_STATE.DIM, true);
          this.addMask(n);
        }
      });
      edges.forEach((e) => {
        e.clearStates();
        const m = e.getModel();
        const isPath = pathEdges.has(m.source + "->" + m.target);
        if (isPath) {
          hoverEdge(e, true);
          e.toFront();
        } else {
          hoverEdge(e, false);
        }
      });
    },

    clearHover() {
      const g = this.graph;
      if (!g) return;
      g.getNodes().forEach((n) => {
        n.clearStates();
        this.clearMask(n);
      });
      g.getEdges().forEach((e) => {
        e.clearStates();
        hoverEdge(e, false);
      });
    },

    getGroup(item) {
      if (item && item.getContainer) return item.getContainer();
      if (item && item.get) return item.get("group");
      return null;
    },

    addMask(item) {
      const group = this.getGroup(item);
      if (!group) return;
      const maskExists = (group.get("children") || []).some(
        (s) => s.get("name") === "tree-mask"
      );
      if (maskExists) return;
      const cfg = item.getModel();
      const { w, h } = NODE_SIZE(cfg.level || "psum");
      group.addShape("rect", {
        attrs: {
          x: -w / 2,
          y: -h / 2,
          width: w,
          height: h,
          radius: 7,
          fill: "rgba(255,255,255," + MASK_OPACITY + ")"
        },
        name: "tree-mask"
      });
    },

    clearMask(item) {
      const group = this.getGroup(item);
      if (!group) return;
      const masks = (group.get("children") || []).filter(
        (s) => s.get("name") === "tree-mask"
      );
      masks.forEach((s) => s.remove());
    },

    onReset() {
      this.resetLayout();
      this.$emit("reset");
    },

    onSum() {
      this.$emit("sum");
    },
  }
};
</script>

<style lang="less" scoped>
.global-fund-tree {
  width: 100%;
  height: 100%;
  position: relative;
  overflow: hidden;
}
.tree-canvas {
  width: 100%;
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
}
.tree-graph-inner {
  width: 100%;
}
.tree-tip {
  position: absolute;
  top: 0;
  left: 0;
  display: none;
  z-index: 30;
  background: rgba(31, 70, 52, 0.96);
  color: #fff;
  border-radius: 6px;
  padding: 8px 11px;
  font-size: 11.5px;
  line-height: 1.7;
  pointer-events: none;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.22);
  max-width: 300px;
}
/deep/ .tt {
  font-size: 12.5px;
  font-weight: bold;
  margin-bottom: 2px;
}
/deep/ .ts {
  color: rgba(255, 255, 255, 0.72);
  font-size: 10.5px;
}
/deep/ .tv {
  margin-top: 3px;
  b {
    color: #ffd98a;
  }
}
</style>