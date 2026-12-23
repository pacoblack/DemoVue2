<template>
  <div class="global-fund-tree">
    <div
      class="tree-canvas"
      ref="container"
      :style="{ height: height + 'px' }"
    ></div>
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
  enableDrag: true, // 是否允许拖拽移动画布
  enableZoom: true, // 是否允许滚轮放大/缩小画布
  maxBuCount: 16,   // 三级节点（建设单位 bu）最大展示数量，超出后第 maxBuCount 个显示为 "..."
  nodeGapX: 14,     // 同层相邻节点之间的最小横向间距（px）
  levelGapY: 76,    // 上下相邻层级之间的连线高度间距（px）
  nodePaddingY: 8,  // 节点内部文字上下留白（px）

  // 各层级节点宽(w)高(h)配置（支持任意修改，文字行距与连线位置会自动适配）
  nodeSize: {
    hq: { w: 216, h: 64 },     // 一级：总部
    center: { w: 158, h: 79 }, // 二级：联勤保障中心
    bu: { w: 114, h: 94 },     // 三级：建设单位（以及省略号 "..." 节点）
    psum: { w: 114, h: 79 }    // 四级：项目汇总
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

const fmtY = (w) => formatNumberFixed(BigNumber(w).div(10000), 2) + "亿";

// 非链路节点 dim 时叠加的白色蒙版透明度（0~1：越接近 0 越透明，越接近 1 白纱效果越浓）
const MASK_OPACITY = 0.8;
export default {
  name: "CockpitGlobalFundTree",
  props: {
    data: { type: Object, default: () => null },
    height: { type: Number, default: 440 }
  },
  data() {
    return { graph: null };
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
    this.$nextTick(() => this.init());
    this._onResize = () => this.resize();
    window.addEventListener("resize", this._onResize);
  },
  beforeDestroy() {
    if (this._onResize) {
      window.removeEventListener("resize", this._onResize);
      this._onResize = null;
    }
    this.destroy();
  },
  methods: {
    init() {
      const el = this.$refs.container;
      if (!el) return;
      this.registerNodeType();
      this.registerEdgeType();
      const width = el.clientWidth || 900;
      const height = this.height || el.clientHeight || 440;

      // 根据配置决定是否允许拖拽移动与滚轮放大/缩小
      const defaultModes = [];
      if (TREE_CONFIG.enableDrag) defaultModes.push("drag-canvas");
      if (TREE_CONFIG.enableZoom) defaultModes.push("zoom-canvas");

      this.graph = new G6.Graph({
        container: el,
        width,
        height,
        fitView: true,
        fitViewPadding:[12, 16, 12, 16],
        animate: true,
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

    // 节点悬浮 tooltip（支持普通节点与三级节点折叠后的 "..." 汇总明细）
    registerTooltip() {
      const tip = this.$refs.tip;
      if (!tip) return;

      const content = (m) => {
        const b = (v) => fmtY(v || 0);

        // 若为三级节点折叠后的 "..." 节点，展示全部被省略的建设单位明细
        if (m.isEllipsis && Array.isArray(m.omittedList)) {
          const listHtml = m.omittedList
            .map((item) => {
              const rateStr = item.c
                ? formatNumberFixed(BigNumber(item.paid || 0).div(item.c).times(100), 1) + "%"
                : "-";
              return `<div style="padding:4px 0;border-bottom:1px dashed rgba(255,255,255,0.2);">
                <div style="font-weight:bold;color:#ffd98a;">${item.name || "未命名单位"} <span style="font-weight:normal;color:rgba(255,255,255,0.75);">(${item.centerName || ""})</span></div>
                <div style="font-size:11px;margin-top:2px;">投资 <b>${b(item.inv)}</b> ｜ 合同 <b>${b(item.c)}</b> ｜ 拨付 <b>${b(item.paid)}</b> (${rateStr})</div>
              </div>`;
            })
            .join("");

          return (
            `<div class="tt">已折叠建设单位（共 ${m.omittedList.length} 家）</div>` +
            `<div class="ts">以下三级节点已合并省略，数据计入上级汇总</div>` +
            `<div style="max-height:240px;overflow-y:auto;margin-top:4px;pointer-events:auto;">${listHtml}</div>`
          );
        }

        const rate = m.c
          ? formatNumberFixed(
              BigNumber(m.paid || 0)
                .div(m.c)
                .times(100),
              1
            ) + "%"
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
                fill: cfg.isEllipsis ? "#f7faf8" : st.fill,
                stroke: st.stroke,
                lineWidth: level === "hq" ? 2 : 1.2,
                lineDash: cfg.isEllipsis ? [4, 3] : null
              }
            });

            // 若为三级节点折叠后的 "..." 节点，按当前节点高度 h 的相对比例渲染
            if (cfg.isEllipsis) {
              text(group, 0, -h * 0.2, "...", 18, 700, st.title);
              text(
                group,
                0,
                h * 0.1,
                `其余 ${cfg.omittedCount || 0} 家单位`,
                9,
                500,
                st.sub
              );
              text(group, 0, h * 0.3, "悬停查看明细", 8.5, 600, st.amt);
              return keyShape;
            }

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

            // 标题最大截断字数根据当前节点宽度 w 自适应计算（左右留出 16px 内边距）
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
              const subLine = n + " 个项目";
              rows.push([subLine, 8.5, 400, st.sub]);
              rows.push(["投 " + fmtY(inv), 8.5, 500, st.sub]);
              rows.push(["合 " + fmtY(c), 8.5, 500, st.sub]);
              rows.push(["拨 " + fmtY(paid), 9.5, 700, st.amt]);
            } else {
              const subLine = n + " 个项目";
              rows.push([subLine, 8.5, 400, st.sub]);
              rows.push(["投 " + fmtY(inv), 8.5, 500, st.sub]);
              rows.push([
                "合 " + fmtY(c) + " ｜ 拨 " + fmtY(paid),
                9.5,
                700,
                st.amt
              ]);
            }

            // 根据当前节点自身高度 h 与实际行数 rows.length 动态均分垂直行距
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

    // 手动固定坐标布局（支持三级节点超出 maxBuCount 时折叠为 "..."）
        // 手动固定坐标布局（支持动态宽高配置、层级自动间距及三级节点超出 maxBuCount 折叠为 "..."）
    buildData(src) {
      const nodes = [];
      const edges = [];

      // 1. 收集全部三级节点（建设单位 bu），记录所属中心信息
      const rawAllBu = [];
      (src.children || []).forEach((cn) => {
        (cn.children || []).forEach((bu) => {
          rawAllBu.push({
            ...bu,
            centerId: cn.id,
            centerName: cn.name || ""
          });
        });
      });

      // 2. 判断是否超过最大三级节点数限制
      const maxBu = Math.max(2, Number(TREE_CONFIG.maxBuCount) || 16);
      const needCollapse = rawAllBu.length > maxBu;
      const keepCount = needCollapse ? maxBu - 1 : rawAllBu.length;

      const keptBuList = rawAllBu.slice(0, keepCount);
      const omittedBuList = needCollapse ? rawAllBu.slice(keepCount) : [];

      const displaySlots = [...keptBuList];
      const ELLIPSIS_ID = "__bu_ellipsis_node__";
      if (needCollapse) {
        displaySlots.push({
          id: ELLIPSIS_ID,
          isEllipsis: true,
          omittedList: omittedBuList
        });
      }

      // 3. 根据配置的节点宽高与间距，动态计算画布逻辑宽高 W / H 及各层中心 Y 坐标
      const slotCount = displaySlots.length || 1;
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
      const buIndex = {};
      displaySlots.forEach((item, gi) => {
        buIndex[item.id] = gi;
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

      // 4. 根节点 (hq 总部)
      push(src, W / 2, Y.hq);

      // 5. 遍历二级节点 (center) 与其下属三级/四级节点
      const keptIdSet = new Set(keptBuList.map((b) => b.id));
      const linkedCenterToEllipsis = new Set();

      (src.children || []).forEach((cn) => {
        const cnChildren = cn.children || [];
        const activeSlotIndices = new Set();
        cnChildren.forEach((bu) => {
          if (keptIdSet.has(bu.id)) {
            activeSlotIndices.add(buIndex[bu.id]);
          } else if (needCollapse) {
            activeSlotIndices.add(buIndex[ELLIPSIS_ID]);
          }
        });

        const buXs = Array.from(activeSlotIndices).map((idx) => xOf(idx));
        const cx = buXs.length
          ? buXs.reduce((a, b) => a + b, 0) / buXs.length
          : W / 2;

        push(cn, cx, Y.ctr);
        edges.push({ source: "hq", target: cn.id, type: "tree-edge" });

        cnChildren.forEach((bu) => {
          if (keptIdSet.has(bu.id)) {
            const bx = xOf(buIndex[bu.id]);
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
          } else if (needCollapse && !linkedCenterToEllipsis.has(cn.id)) {
            linkedCenterToEllipsis.add(cn.id);
            edges.push({
              source: cn.id,
              target: ELLIPSIS_ID,
              type: "tree-edge"
            });
          }
        });
      });

      // 6. 若触发省略，生成 "..." 三级节点
      if (needCollapse) {
        const ex = xOf(buIndex[ELLIPSIS_ID]);
        push(
          {
            id: ELLIPSIS_ID,
            level: "bu",
            name: "...",
            inv: omittedBuList.reduce((s, b) => s + Number(b.inv || 0), 0),
            c: omittedBuList.reduce((s, b) => s + Number(b.c || 0), 0),
            paid: omittedBuList.reduce((s, b) => s + Number(b.paid || 0), 0)
          },
          ex,
          Y.bu,
          {
            isEllipsis: true,
            omittedCount: omittedBuList.length,
            omittedList: omittedBuList
          }
        );
      }

      return { nodes, edges, W, H };
    },

render(d) {
      if (!this.graph || !d) return;
      const g = this.buildData(d);
      if (Number(d.c)) TREE_MAX_C = Number(d.c);
      this.clearHover();
      this.graph.changeData(g);
      this.graph.render();
      this.graph.fitView(24);
    },

    resetLayout() {
      if (!this.graph) return;
      this.graph.render();
      this.graph.fitView(24);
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

    resize() {
      if (!this.graph) return;
      const el = this.$refs.container;
      if (!el) return;
      this.graph.changeSize(
        el.clientWidth || 900,
        this.height || el.clientHeight || 440
      );
      this.graph.fitView(24);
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
    }
  }
};
</script>

<style lang="less" scoped>
.global-fund-tree {
  width: 100%;
  position: relative;
}
.tree-canvas {
  width: 100%;
  overflow: hidden;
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