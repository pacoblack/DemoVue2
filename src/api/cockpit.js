/**
 * 驾驶舱模拟接口层（Promise 模拟网络请求）
 * 支持通过参数 mockMode: 'normal' | 'empty' | 'large' 切换边界场景测试
 */

const delay = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms));

const rndS = (s) => {
    const x = Math.sin(s * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
};

// 全局监督主链模板
const STEP_TEMPLATES = [
    { t: '投资估算', amt: '审定 25.20 亿', pay: '—', agr: '—', act: '—', n: 12, ap: 4.2, lim: 5, late: 6.4 },
    { t: '设计概算', amt: '审定 24.60 亿', pay: '—', agr: '—', act: '—', n: 14, ap: 5.6, lim: 7, late: 8.2 },
    { t: '施工图预算', amt: '审定 24.30 亿', pay: '—', agr: '—', act: '—', n: 16, ap: 8.4, lim: 10, late: 18.5 },
    { t: '招标控制价', amt: '审定 24.16 亿', pay: '—', agr: '—', act: '—', n: 13, ap: 3.8, lim: 5, late: 4.1 },
    { t: '合同价', amt: '审定 24.10 亿', pay: '—', agr: '—', act: '—', n: 15, ap: 3.2, lim: 4, late: 3.2 },
    { t: '预付款', amt: '2.41 亿', pay: '4.39 亿', agr: '20%', act: '18.2%', n: 14, ap: 2.4, lim: 3, late: 7.5 },
    { t: '进度款', amt: '21.58 亿', pay: '16.48 亿', agr: '70%', act: '68.4%', n: 42, ap: 5.8, lim: 7, late: 22.4 },
    { t: '竣工验收', amt: '17.42 亿', pay: '18.94 亿', agr: '80%', act: '78.6%', n: 18, ap: 6.2, lim: 8, late: 13.5 },
    { t: '竣工结算', amt: '审定 4.86 亿', pay: '21.28 亿', agr: '90%', act: '88.3%', n: 16, ap: 16.8, lim: 15, late: 26.8 },
    { t: '竣工决算', amt: '决算 3.31 亿', pay: '22.94 亿', agr: '97%', act: '95.2%', n: 12, ap: 21.4, lim: 20, late: 31.2 },
    { t: '质保金', amt: '0.38 亿', pay: '23.74 亿', agr: '100%', act: '98.5%', n: 6, ap: 4.2, lim: 5, late: 5.6 }
];

const STEP_UNITS_MAP = [
    ['建设单位', '造价单位', '勘察单位'],
    ['建设单位', '勘察单位', '造价单位', '设计单位'],
    ['建设单位', '造价单位', '设计单位'],
    ['建设单位', '施工单位（总包）', '造价单位', '监理单位', '检测单位'],
    ['建设单位', '施工单位（总包）', '造价单位', '监理单位', '检测单位'],
    ['建设单位', '施工单位（总包）', '造价单位', '监理单位', '检测单位'],
    ['建设单位', '施工单位（总包）', '造价单位', '监理单位', '检测单位', '设计单位', '分包单位'],
    ['建设单位', '施工单位（总包）', '造价单位', '监理单位', '设计单位', '检测单位', '勘察单位'],
    ['建设单位', '施工单位（总包）', '造价单位', '监理单位', '分包单位'],
    ['建设单位', '造价单位', '审计机构'],
    ['建设单位', '施工单位（总包）', '监理单位', '分包单位']
];

/**
 * 1. 全局态势 - 监督链数据
 * @param {Object} params { scope: String, mockMode: 'normal'|'empty'|'large' }
 */
export async function fetchGlobalSupervisionData(params = {}) {
    await delay(260);
    const { scope = 'c0', mockMode = 'normal' } = params;

    if (mockMode === 'empty') {
        return {
            summary: { totalProj: 0, buildingProj: 0, completedProj: 0, globalDev: 0, globalLate: 0, completedAvgDays: 0 },
            chain: [],
            stepStats: [],
            unitStats: []
        };
    }

    const factor = scope === 'c0' ? 1 : scope.startsWith('c') ? 0.85 : 0.65;

    const baseChain = mockMode === 'large'
        ? [...STEP_TEMPLATES, ...STEP_TEMPLATES.map((item, idx) => ({ ...item, t: `${item.t}(补充${idx + 1})` }))]
        : STEP_TEMPLATES;

    const chain = baseChain.map((item, i) => {
        const dev = item.lim > 0 ? Number(((item.ap / item.lim - 1) * 100).toFixed(1)) : 0;
        const prevDev = Number((dev - (rndS(i * 29 + 5) * 6 - 3)).toFixed(1));
        const prevLate = Number((item.late - (rndS(i * 43 + 9) * 4 - 2)).toFixed(1));
        const unitNames = STEP_UNITS_MAP[i % STEP_UNITS_MAP.length];

        const unitDetails = unitNames.map((un, ui) => {
            const seed = i * 131 + ui * 17 + 3;
            const hist = Number((item.lim * (0.52 + 0.92 * rndS(seed))).toFixed(1));
            const cur = Number((hist * (0.9 + 0.26 * rndS(seed + 41))).toFixed(1));
            const prev = Number((cur * (0.93 + 0.14 * rndS(seed + 77))).toFixed(1));
            const uDev = item.lim > 0 ? Number(((cur / item.lim - 1) * 100).toFixed(1)) : 0;
            const uPrevDev = item.lim > 0 ? Number(((prev / item.lim - 1) * 100).toFixed(1)) : 0;
            const oRate = Number(Math.min(96, item.late * (0.35 + 1.25 * rndS(i * 57 + ui * 13 + 8))).toFixed(1));
            const oPrev = Number(Math.min(96, oRate * (0.9 + 0.2 * rndS(seed + 113))).toFixed(1));
            return {
                unitName: un,
                avgDuration: cur,
                limitDays: item.lim,
                deviation: uDev,
                deviationDelta: Number((uDev - uPrevDev).toFixed(1)),
                lateRate: oRate,
                lateDelta: Number((oRate - oPrev).toFixed(1))
            };
        });

        return {
            id: `step_${i}`,
            name: item.t,
            amountText: item.amt,
            actualPayText: item.pay,
            agreedRate: item.agr,
            actualRate: item.act,
            projectCount: Math.max(1, Math.round(item.n * factor)),
            systemApprovalDays: item.ap,
            limitDays: item.lim,
            deviation: dev,
            deviationDelta: Number((dev - prevDev).toFixed(1)),
            lateRate: item.late,
            lateDelta: Number((item.late - prevLate).toFixed(1)),
            unitDetails
        };
    });

    const baseUnits = [
        { n: '建设单位', dur: 3.6, lim: 4, over: 6.8 },
        { n: '运营单位', dur: 3.1, lim: 4, over: 3.6 },
        { n: '施工单位（总包）', dur: 3.4, lim: 3, over: 11.8 },
        { n: '造价单位', dur: 4.2, lim: 5, over: 8.6 },
        { n: '监理单位', dur: 2.8, lim: 3, over: 4.2 },
        { n: '设计单位', dur: 5.3, lim: 5, over: 9.8 },
        { n: '检测单位', dur: 2.1, lim: 3, over: 2.4 }
    ];

    const expandedUnits = mockMode === 'large'
        ? [...baseUnits, ...Array.from({ length: 12 }, (_, k) => ({
            n: `区域协作单位_${k + 1}`,
            dur: Number((2.5 + (k % 4) * 0.8).toFixed(1)),
            lim: 4,
            over: Number((3.2 + (k % 5) * 1.9).toFixed(1))
        }))]
        : baseUnits;

    const unitStats = expandedUnits.map((u, i) => {
        const dev = u.lim > 0 ? Number(((u.dur / u.lim - 1) * 100).toFixed(1)) : 0;
        const prevDev = Number((dev - (rndS(i * 31 + 7) * 5 - 2.5)).toFixed(1));
        const prevOver = Number((u.over - (rndS(i * 37 + 11) * 2.4 - 1.2)).toFixed(1));
        return {
            name: u.n,
            avgDuration: u.dur,
            limitDays: u.lim,
            deviation: dev,
            deviationDelta: Number((dev - prevDev).toFixed(1)),
            lateRate: u.over,
            lateDelta: Number((u.over - prevOver).toFixed(1))
        };
    });

    const totalProj = Math.round(249 * factor);
    const buildingProj = Math.round(178 * factor);
    const completedProj = Math.max(0, totalProj - buildingProj);
    const totalN = chain.reduce((s, x) => s + x.projectCount, 0);
    const globalLate = totalN > 0
        ? Number((chain.reduce((s, x) => s + x.lateRate * x.projectCount, 0) / totalN).toFixed(1))
        : 0;

    return {
        summary: {
            totalProj,
            buildingProj,
            completedProj,
            globalDev: -7.9,
            globalLate,
            completedAvgDays: 82.0
        },
        chain,
        stepStats: chain,
        unitStats
    };
}
/**
 * 2. 项目态势 - 资金链数据
 * @param {Object} params { projectId: String, mockMode: 'normal'|'empty'|'large' }
 */
export async function fetchProjectFundData(params = {}) {
    await delay(280);
    const { projectId = '11060331', mockMode = 'normal' } = params;

    if (mockMode === 'empty') {
        return {
            projectId,
            projectName: `${projectId} 工程`,
            nodes: [],
            edges: [],
            flowTable: [],
            warnings: { total: 0, contractorPending: [], ownerHandled: [] },
            execution: {
                contractProgress: 0,
                contractor: { contract: 0, paid: 0, out: 0, gapAmt: 0, gapRate: 0 },
                subcontractor: { contract: 0, paid: 0, out: 0, gapAmt: 0, gapRate: 0 }
            },
            contractorUsage: [],
            subcontractorUsage: [],
            monthlyTrend: [],
            nodeDetails: {}
        };
    }

    const nodes = [
        { id: 'proj', col: 0, row: 1, level: 'root', title: `${projectId} 工程`, lines: ['总投资 2100 万元', '合同 1940.9 万元'] },
        { id: 'lot', col: 1, row: 1, level: 'l1', title: `${projectId} 标段`, lines: ['投资额 2100 万元', '合同 1940.9 万元', '已拨付 991.26 万元'], warnKey: 'lotwarn' },
        { id: 'third', col: 2, row: 0, level: 'l2', title: '第三方服务企业', lines: ['设计/造价/检测/监理', '已收到额 265 万元'], detailKey: 'third' },
        { id: 'sup', col: 2, row: 2, level: 'l2', title: '河南五建建设集团', lines: ['合同 1540.9 万元', '累计支付额 1017.13 万元', '账户余额 91.58 万元'], detailKey: 'suppay', warnKey: 'warn', isAlert: true, warnCount: 8 },
        { id: 'wage', col: 3, row: 1, level: 'l3', title: '农民工工资专户', lines: ['账户余额 9.56 万元', '已支出额 407.37 万元'] },
        { id: 'fund', col: 3, row: 2, level: 'l3', title: '工程资金专户', lines: ['账户余额 82.02 万元', '已支付额 609.76 万元'] },
        { id: 'farmer', col: 4, row: 0, level: 'l4', title: '农民工', lines: ['已收到额 407.37 万元'] },
        { id: 'mat1', col: 4, row: 2, level: 'l4', title: '材料商（总包）', lines: ['已支付额 609.76 万元'], detailKey: 'supplier' },
        { id: 'sub', col: 4, row: 3, level: 'l4', title: '分包单位', lines: ['已支付额 0 万元', '余额 0 万元'], detailKey: 'subpay', warnKey: 'subwarn' },
        { id: 'mat2', col: 5, row: 3, level: 'l5', title: '材料商（分包）', lines: ['已收到额 0 万元'], detailKey: 'supsub', dashed: true }
    ];

    const edges = [
        { source: 'proj', target: 'lot', labelTop: '投资额 2100 万元', labelBottom: '已拨付额 991.26 万元' },
        { source: 'lot', target: 'third', labelTop: '合同额 400 万元', labelBottom: '已收到额 265 万元' },
        { source: 'lot', target: 'sup', labelTop: '合同额 1540.9 万元', labelBottom: '已拨付额 726.26 万元' },
        { source: 'sup', target: 'wage', labelTop: '已拨入', labelBottom: '416.93 万元' },
        { source: 'sup', target: 'fund', labelTop: '已拨入', labelBottom: '691.78 万元' },
        { source: 'wage', target: 'farmer', labelTop: '已支付额', labelBottom: '407.37 万元' },
        { source: 'fund', target: 'mat1', labelTop: '合同额 777 万元', labelBottom: '已支付额 609.76 万元' },
        { source: 'fund', target: 'sub', labelTop: '合同额 0 万元', labelBottom: '已支付额 0 万元' },
        { source: 'sub', target: 'mat2', labelTop: '合同额 0 万元', labelBottom: '已收到额 0 万元' }
    ];

    const contractorUsage = [
        { name: '农民工工资', quota: 410, paid: 407.37 },
        { name: '辅材与零星配件费', quota: 76.71, paid: 71.22 },
        { name: '专业分包费', quota: 0, paid: 0 },
        { name: '机械费', quota: 55, paid: 47.66 },
        { name: '管理及其他费', quota: 75, paid: 63.99 },
        { name: '主要建筑材料费', quota: 570.29, paid: 426.89 },
        { name: '设备费', quota: 45, paid: 0 }
    ];

    const subcontractorUsage = [
        { name: '辅材与零星配件费', quota: 0, paid: 0 },
        { name: '机械费', quota: 0, paid: 0 },
        { name: '企业管理及其他费', quota: 0, paid: 0 },
        { name: '主要建筑材料费', quota: 0, paid: 0 },
        { name: '设备费', quota: 0, paid: 0 },
        { name: '归还贷款', quota: 0, paid: 0 },
        { name: '归还保证金', quota: 0, paid: 0 },
        { name: '其他费用', quota: 0, paid: 0 }
    ];

    const baseTrend = [
        { month: '5月', wage: 62.10, project: 80.40 },
        { month: '6月', wage: 70.80, project: 97.50 },
        { month: '7月', wage: 64.50, project: 90.70 },
        { month: '8月', wage: 72.30, project: 115.30 },
        { month: '9月', wage: 74.27, project: 127.13 },
        { month: '10月', wage: 63.40, project: 98.73 }
    ];

    const monthlyTrend = mockMode === 'large'
        ? [...baseTrend, ...Array.from({ length: 12 }, (_, idx) => ({
            month: `历史${idx + 1}月`,
            wage: Number((55 + (idx % 5) * 4.5).toFixed(2)),
            project: Number((78 + (idx % 6) * 8.2).toFixed(2))
        }))]
        : baseTrend;

    const contractorPending = [
        { name: '监管账户司法冻结或抽取资金预警', level: '低风险', triggerDate: '2026-09-05', prevUnit: '建设单位', prevTime: '2026-09-06', done: false },
        { name: '监管账户司法冻结或抽取资金预警', level: '低风险', triggerDate: '2026-09-18', prevUnit: '建设单位', prevTime: '2026-09-19', done: false },
        { name: '非监管渠道支付预警', level: '低风险', triggerDate: '2026-09-26', prevUnit: '建设单位', prevTime: '2026-09-27', done: false },
        { name: '拖欠农民工工资预警', level: '中风险', triggerDate: '2026-10-02', prevUnit: '建设单位', prevTime: '2026-10-03', done: false },
        { name: '拖欠工程款预警', level: '低风险', triggerDate: '2026-10-09', prevUnit: '建设单位', prevTime: '2026-10-10', done: false },
        { name: '拖欠农民工工资预警', level: '低风险', triggerDate: '2026-10-11', prevUnit: '建设单位', prevTime: '2026-10-12', done: false },
        { name: '资金挪用预警', level: '低风险', triggerDate: '2026-10-15', prevUnit: '建设单位', prevTime: '2026-10-16', done: false },
        { name: '资金挪用预警', level: '低风险', triggerDate: '2026-10-17', prevUnit: '建设单位', prevTime: '2026-10-17', done: false }
    ];

    const ownerHandled = [
        { name: '监管账户司法冻结或抽取资金预警', level: '低风险', triggerDate: '2026-06-14', prevUnit: '系统', prevTime: '2026-06-14', done: true },
        { name: '监管账户司法冻结或抽取资金预警', level: '低风险', triggerDate: '2026-07-02', prevUnit: '系统', prevTime: '2026-07-03', done: true },
        { name: '监管账户司法冻结或抽取资金预警', level: '低风险', triggerDate: '2026-07-21', prevUnit: '系统', prevTime: '2026-07-21', done: true },
        { name: '监管账户司法冻结或抽取资金预警', level: '低风险', triggerDate: '2026-08-08', prevUnit: '系统', prevTime: '2026-08-09', done: true },
        { name: '企业资金不足预警', level: '低风险', triggerDate: '2026-08-19', prevUnit: '系统', prevTime: '2026-08-20', done: true },
        { name: '非监管渠道支付预警', level: '低风险', triggerDate: '2026-09-01', prevUnit: '系统', prevTime: '2026-09-02', done: true },
        { name: '农民工工资重发预警', level: '低风险', triggerDate: '2026-09-12', prevUnit: '系统', prevTime: '2026-09-13', done: true }
    ];

    const flowTable = [
        { levelName: `${projectId} 工程`, contract: '1,940.90', paid: '991.26', spent: '—', rate: '51.07%' },
        { levelName: `${projectId} 标段`, contract: '1,940.90', paid: '991.26', spent: '—', rate: '51.07%' },
        { levelName: '第三方服务企业', contract: '400.00', paid: '265.00', spent: '—', rate: '66.25%' },
        { levelName: '河南五建建设集团（施工总包）', contract: '1,540.90', paid: '726.26', spent: '1,017.13', rate: '47.13%' },
        { levelName: '农民工工资专户', contract: '—', paid: '416.93', spent: '407.37', rate: '—' },
        { levelName: '农民工', contract: '—', paid: '—', spent: '407.37', rate: '—' },
        { levelName: '工程资金专户', contract: '—', paid: '691.78', spent: '609.76', rate: '—' },
        { levelName: '材料商（总包）', contract: '777.00', paid: '—', spent: '609.76', rate: '—' },
        { levelName: '分包单位', contract: '0.00', paid: '0.00', spent: '0.00', rate: '—' },
        { levelName: '材料商（分包）', contract: '—', paid: '0.00', spent: '0.00', rate: '—' }
    ];

    return {
        projectId,
        projectName: `${projectId} 工程`,
        nodes,
        edges,
        flowTable,
        warnings: {
            total: 15,
            contractorPending,
            ownerHandled
        },
        execution: {
            contractProgress: 46.2,
            contractor: {
                contract: 1540.9,
                paid: 726.26,
                out: 1017.13,
                gapAmt: -290.87,
                gapRate: -18.9
            },
            subcontractor: {
                contract: 0,
                paid: 0,
                out: 0,
                gapAmt: 0,
                gapRate: null
            }
        },
        contractorUsage,
        subcontractorUsage,
        monthlyTrend,
        nodeDetails: {
            third: {
                title: '第三方服务企业资金情况',
                subtitle: '4 家 ｜ 合同额合计 400 万元 ｜ 已拨付金额合计 265 万元（已拨付占比 66.3%）',
                columns: ['企业名称', '企业类型', '合同额', '已拨付金额', '已拨付占比'],
                rows: [
                    ['中国建筑西北设计研究院', '设计单位', '100.00 万元', '70.00 万元', '70.0%'],
                    ['建银咨询河南', '造价单位', '100.00 万元', '65.00 万元', '65.0%'],
                    ['华瑞检测', '检测单位', '100.00 万元', '65.00 万元', '65.0%'],
                    ['河南卓建工程管理', '监理单位', '100.00 万元', '65.00 万元', '65.0%']
                ],
                summary: ['合计 · 4 家', '—', '400.00 万元', '265.00 万元', '66.3%']
            },
            supplier: {
                title: '向材料商支付明细（总包）',
                subtitle: '施工单位向供应商（总包）支付流水汇总 ｜ 合同额合计 777 万元 · 已支付额合计 609.76 万元（78.5%）',
                columns: ['追溯码', '供应商名称', '合同金额', '支付金额', '支付用途'],
                rows: [
                    [`ZS-${projectId}-ZC-0031`, '河南省圣尔迈建筑工程有限公司', '232.00 万元', '178.60 万元', '主要建筑材料费、辅材与零星配件费、管理及其他费'],
                    [`ZS-${projectId}-ZC-0027`, '河南立盛广商贸有限公司', '160.00 万元', '126.40 万元', '主要建筑材料费、辅材与零星配件费'],
                    [`ZS-${projectId}-ZC-0019`, '河南财慧供应链管理有限公司', '65.00 万元', '52.30 万元', '主要建筑材料费'],
                    [`ZS-${projectId}-ZC-0035`, '其他供应商（合并）', '320.00 万元', '252.46 万元', '主要建筑材料费、机械费、设备费、管理及其他费']
                ]
            },
            subpay: {
                title: '向分包单位支付明细',
                subtitle: '施工单位向分包单位支付流水汇总 ｜ 合同额合计 0 万元 · 已支付额合计 0 万元',
                columns: ['追溯码', '分包单位名称', '合同金额', '支付金额', '支付用途'],
                rows: [['—', '暂无支付记录（分包合同金额 0 万元，施工单位向分包单位支付 0 万元）', '—', '—', '—']]
            },
            suppay: {
                title: '向施工单位拨付资金明细',
                subtitle: '建设单位向施工单位（总包）两个专户拨款的明细 ｜ 合计 726.26 万元',
                columns: ['追溯码', '拨付时间', '建设单位名称', '建设单位账号', '拨付金额（万元）', '施工单位账户类型', '施工单位账号', '施工单位账户名称', '备注'],
                rows: [
                    [`ZS-${projectId}-FK-0001`, '2026-03-15', '河南第五代建办公室', '4101 5590 1234 5678', '194.09', '农民工工资专户', '4101 5590 8765 0001', '河南五建建设集团有限公司农民工工资专户', '工程预付款'],
                    [`ZS-${projectId}-ZC-0031`, '2026-05-20', '河南第五代建办公室', '4101 5590 1234 5678', '379.91', '工程资金专户', '4101 5590 8765 0002', '河南五建建设集团有限公司工程资金专户', '进度款第3期'],
                    [`ZS-${projectId}-ZC-0032`, '2026-09-28', '河南第五代建办公室', '4101 5590 1234 5678', '152.26', '工程资金专户', '4101 5590 8765 0002', '河南五建建设集团有限公司工程资金专户', '进度款第5期']
                ]
            },
            supsub: {
                title: '向材料商支付明细（分包）',
                subtitle: '分包单位向供应商（分包）支付流水汇总 ｜ 合同额合计 0 万元 · 已支付额合计 0 万元',
                columns: ['追溯码', '供应商名称', '合同金额', '支付金额', '支付用途'],
                rows: [['—', '暂无支付记录', '—', '—', '—']]
            },
            subwarn: {
                title: '预警详情（分包单位）',
                subtitle: '累计 0 条 ｜ 当前待处理 0 条',
                note: '分包合同额 0 万元、已支付 0 万元，未触发违规分包、拖欠分包环节款项等预警规则；分包环节资金风险已由施工总包单位（河南五建建设集团）的 15 条预警覆盖。'
            }
        }
    };
}
/**
 * 3. 项目态势 - 监督链数据
 * @param {Object} params { projectId: String, mockMode: 'normal'|'empty'|'large' }
 */
export async function fetchProjectSupervisionData(params = {}) {
    await delay(250);
    const { projectId = '11060331', mockMode = 'normal' } = params;

    if (mockMode === 'empty') {
        return {
            projectId,
            summary: { contractAmt: '0万元', paidAmt: '0万元', paidRate: '0%' },
            mainChain: [],
            changeOrder: null,
            lanes: [],
            drillModals: {}
        };
    }

    const mainChain = [
        { col: 1, title: '投资估算', planDate: '2025-01-01', actualDate: '2025-01-02', amountText: '审定 —', status: 'normal', agreedRate: '—', cumAmount: '—', actualRate: '—' },
        { col: 2, title: '设计概算', planDate: '2025-02-01', actualDate: '2025-02-03', amountText: '审定 —', status: 'normal', agreedRate: '—', cumAmount: '—', actualRate: '—' },
        { col: 3, title: '施工图预算', planDate: '2025-03-01', actualDate: '2025-03-04', amountText: '审定 —', status: 'normal', agreedRate: '—', cumAmount: '—', actualRate: '—' },
        { col: 4, title: '招标控制价', planDate: '2025-04-01', actualDate: '2025-04-02', amountText: '审定 —', status: 'normal', agreedRate: '—', cumAmount: '—', actualRate: '—' },
        { col: 5, title: '合同价', planDate: '2025-05-01', actualDate: '2025-05-20', amountText: '合同额 1940.9万元', status: 'normal', agreedRate: '—', cumAmount: '—', actualRate: '—' },
        { col: 6, title: '预付款', planDate: '2025-09-20', actualDate: '2025-09-26', amountText: '累计155.23万元', status: 'normal', agreedRate: '20%', cumAmount: '155.23万元', actualRate: '8.00%' },
        { col: 7, title: '进度款', planDate: '2026-09-30', actualDate: '进行中', amountText: '累计991.26万元', status: 'warn', agreedRate: '70%', cumAmount: '991.26万元', actualRate: '51.07%' },
        { col: 8, title: '竣工验收', planDate: '2026-12-31', actualDate: '未开始', amountText: '—', status: 'pending', agreedRate: '80%', cumAmount: '991.26万元', actualRate: '51.07%' },
        { col: 9, title: '竣工结算', planDate: '2027-03-31', actualDate: '未开始', amountText: '—', status: 'pending', agreedRate: '90%', cumAmount: '991.26万元', actualRate: '51.07%' },
        { col: 10, title: '竣工决算', planDate: '2027-06-30', actualDate: '未开始', amountText: '—', status: 'pending', agreedRate: '97%', cumAmount: '991.26万元', actualRate: '51.07%' },
        { col: 11, title: '质保金', planDate: '2027-12-31', actualDate: '未开始', amountText: '—', status: 'pending', agreedRate: '100%', cumAmount: '991.26万元', actualRate: '51.07%' }
    ];

    const baseLanes = [
        {
            name: '施工单位',
            color: '#2d5a43',
            contractText: '合同额 1540.9万',
            paidText: '已拨付 726.26万（47.13%）',
            nodes: [
                { col: 5, title: '签订合同', sub1: '2025-05-20', sub2: '合同额1540.9万元', status: 'normal', pct: '0%', cum: '累计 0%' },
                { col: 6, title: '预付款', sub1: '2025-09-26', sub2: '支付155.23万元', status: 'normal', pct: '10.07%', cum: '累计 10.07%', modalKey: 'prepay' },
                { col: 7, title: '进度款', sub1: '2026-10-15', sub2: '累计支付726.26万元', status: 'warn', pct: '37.06%', cum: '累计 47.13%', modalKey: 'progress' },
                { col: 8, title: '竣工验收', sub1: '待审批', sub2: '—', status: 'pending', pct: '32.87%', cum: '约定 80%' },
                { col: 9, title: '竣工结算', sub1: '待审批', sub2: '—', status: 'pending', pct: '10.00%', cum: '约定 90%' },
                { col: 10, title: '竣工决算', sub1: '待审批', sub2: '—', status: 'pending', pct: '7.00%', cum: '约定 97%' },
                { col: 11, title: '质保金', sub1: '待审批', sub2: '—', status: 'pending', pct: '3.00%', cum: '约定 100%' }
            ]
        },
        {
            name: '分包单位',
            color: '#8c6f4a',
            contractText: '合同额 0万',
            paidText: '已拨付 0万（0%）',
            nodes: [
                { col: 6, title: '签约', sub1: '无预付', sub2: '—', status: 'pending', pct: '0%', cum: '约定 0%' },
                { col: 7, title: '进度款', sub1: '—', sub2: '—', status: 'pending', pct: '0%', cum: '约定 0%', modalKey: 'subc' },
                { col: 9, title: '竣工结算', sub1: '—', sub2: '—', status: 'pending', pct: '0%', cum: '约定 0%' },
                { col: 11, title: '质保金', sub1: '—', sub2: '—', status: 'pending', pct: '0%', cum: '约定 100%' }
            ]
        },
        {
            name: '设计单位',
            color: '#4a7c5d',
            contractText: '合同额 100万',
            paidText: '已拨付 70万（70%）',
            nodes: [
                { col: 2, title: '方案设计', sub1: '2025-02-01', sub2: '已拨付20万元', status: 'normal', pct: '20%', cum: '累计 20%' },
                { col: 3, title: '初步设计', sub1: '2025-02-15', sub2: '已拨付40万元', status: 'normal', pct: '20%', cum: '累计 40%' },
                { col: 4, title: '施工图设计', sub1: '2025-03-01', sub2: '已拨付50万元', status: 'normal', pct: '10%', cum: '累计 50%' },
                { col: 5, title: '设计交底会审', sub1: '2025-04-20', sub2: '已拨付70万元', status: 'normal', pct: '20%', cum: '累计 70%', modalKey: 'jiaodi' },
                { col: 8, title: '竣工', sub1: '进行中', sub2: '—', status: 'pending', pct: '20%', cum: '约定 90%' },
                { col: 11, title: '质保金', sub1: '待审批', sub2: '—', status: 'pending', pct: '10%', cum: '约定 100%' }
            ]
        },
        {
            name: '造价单位',
            color: '#b98b3f',
            contractText: '合同额 100万',
            paidText: '已拨付 65万（65%）',
            nodes: [
                { col: 7, title: '两审一对成果确认', sub1: '进行中', sub2: '已拨付65万元', status: 'normal', pct: '65%', cum: '累计 65%', modalKey: 'cost' },
                { col: 8, title: '竣工', sub1: '待审批', sub2: '—', status: 'pending', pct: '20%', cum: '约定 85%' },
                { col: 10, title: '决算', sub1: '待审批', sub2: '—', status: 'pending', pct: '10%', cum: '约定 95%' },
                { col: 11, title: '质保金', sub1: '待审批', sub2: '—', status: 'pending', pct: '5%', cum: '约定 100%' }
            ]
        },
        {
            name: '检测单位',
            color: '#6f8f7f',
            contractText: '合同额 100万',
            paidText: '已拨付 65万（65%）',
            nodes: [
                { col: 6, title: '预付款', sub1: '2025-09-26', sub2: '已拨付30万元', status: 'normal', pct: '30%', cum: '累计 30%', modalKey: 'test' },
                { col: 7, title: '进度款', sub1: '进行中', sub2: '已拨付65万元', status: 'normal', pct: '35%', cum: '累计 65%' },
                { col: 8, title: '竣工验收', sub1: '待审批', sub2: '—', status: 'pending', pct: '15%', cum: '约定 80%' },
                { col: 9, title: '竣工结算', sub1: '待审批', sub2: '—', status: 'pending', pct: '10%', cum: '约定 90%' },
                { col: 10, title: '竣工决算', sub1: '待审批', sub2: '—', status: 'pending', pct: '7%', cum: '约定 97%' },
                { col: 11, title: '质保金', sub1: '待审批', sub2: '—', status: 'pending', pct: '3%', cum: '约定 100%' }
            ]
        },
        {
            name: '监理单位',
            color: '#3b6ea5',
            contractText: '合同额 100万',
            paidText: '已拨付 65万（65%）',
            nodes: [
                { col: 6, title: '预付款', sub1: '2025-09-26', sub2: '已拨付30万元', status: 'normal', pct: '30%', cum: '累计 30%', modalKey: 'supv' },
                { col: 7, title: '进度款', sub1: '进行中', sub2: '已拨付65万元', status: 'normal', pct: '35%', cum: '累计 65%' },
                { col: 8, title: '竣工验收', sub1: '待审批', sub2: '—', status: 'pending', pct: '15%', cum: '约定 80%' },
                { col: 9, title: '竣工结算', sub1: '待审批', sub2: '—', status: 'pending', pct: '10%', cum: '约定 90%' },
                { col: 10, title: '竣工决算', sub1: '待审批', sub2: '—', status: 'pending', pct: '7%', cum: '约定 97%' },
                { col: 11, title: '质保金', sub1: '待审批', sub2: '—', status: 'pending', pct: '3%', cum: '约定 100%' }
            ]
        }
    ];

    const lanes = mockMode === 'large'
        ? [...baseLanes, ...Array.from({ length: 4 }, (_, idx) => ({
            name: `专业分包_${idx + 1}`,
            color: '#5b87b5',
            contractText: '合同额 50万',
            paidText: '已拨付 25万（50%）',
            nodes: [
                { col: 6, title: '预付款', sub1: '2025-10-01', sub2: '已拨付15万元', status: 'normal', pct: '30%', cum: '累计 30%' },
                { col: 7, title: '进度款', sub1: '进行中', sub2: '已拨付25万元', status: 'normal', pct: '20%', cum: '累计 50%' },
                { col: 11, title: '质保金', sub1: '待审批', sub2: '—', status: 'pending', pct: '50%', cum: '约定 100%' }
            ]
        }))]
        : baseLanes;

    const drillModals = {
        progress: {
            title: '进度款 · 下钻详情',
            badge: '最新监管账户支付流程',
            subtitle: '全流程平均审批时长 4.2 天 · 累计预警 15 条（已处理 7 条 · 待反馈 8 条），当前状态：造价审核待审（超时）',
            applyAmt: '30万',
            contractAmt: '1540.9万',
            noticeType: 'warn',
            noticeLines: ['黄色预警：造价审核节点已超时2天', '预警等级：低风险'],
            steps: [
                { title: '施工单位申请', person: '王运鲜', date: '2026-10-11', statusText: '已通过', state: 'done' },
                { title: '监理审核', person: '刘昆', date: '2026-10-13', statusText: '已通过', state: 'done' },
                { title: '造价审核', person: '田雨 · 超时!', date: '', statusText: '', state: 'warn' },
                { title: '建设单位审批', person: '待审批', date: '', statusText: '', state: 'gray' },
                { title: '资金支付', person: '待执行', date: '', statusText: '', state: 'gray' }
            ]
        },
        prepay: {
            title: '预付款 · 下钻详情',
            badge: '最新监管账户支付流程',
            subtitle: '资金节点：施工预付款 · 合同约定 2025-09-20 · 实际完成 2025-09-26 · 当前状态：已通过',
            applyAmt: '155.23万元',
            contractAmt: '1540.9万',
            noticeType: 'ok',
            noticeLines: ['流程状态：全部节点已通过', '资金支付：已完成（已支付155.23万元）'],
            steps: [
                { title: '施工单位申请', person: '王运鲜', date: '2025-09-26', statusText: '已通过', state: 'done' },
                { title: '监理审核', person: '刘昆', date: '2025-09-26', statusText: '已通过', state: 'done' },
                { title: '造价审核', person: '田雨', date: '2025-09-26', statusText: '已通过', state: 'done' },
                { title: '建设单位审批', person: '郭川川', date: '2025-09-26', statusText: '已通过', state: 'done' },
                { title: '资金支付', person: '', date: '', statusText: '已完成', state: 'done' }
            ]
        },
        jiaodi: {
            title: '设计交底会审 · 下钻详情',
            badge: '最新监管账户拨付流程',
            subtitle: '进度节点：设计交底会审 · 2025-04-20 完成 · 当前状态：已通过',
            applyAmt: '20万元',
            contractAmt: '100万元',
            noticeType: 'ok',
            noticeLines: ['流程状态：全部节点已通过', '资金支付：已完成（已拨付70万元）'],
            steps: [
                { title: '设计单位申请', person: '张三', date: '2025-04-15', statusText: '已通过', state: 'done' },
                { title: '监理单位审核', person: '李四', date: '2025-04-16', statusText: '已通过', state: 'done' },
                { title: '造价单位审核', person: '田雨', date: '2025-04-17', statusText: '已通过', state: 'done' },
                { title: '建设单位审批', person: '赵六', date: '2025-04-20', statusText: '已通过', state: 'done' },
                { title: '资金支付', person: '', date: '', statusText: '已完成', state: 'done' }
            ]
        },
        cost: {
            title: '造价单位 · 下钻详情',
            badge: '最新监管账户拨付流程',
            subtitle: '全流程审批时长 2.5 天 · 2026-09-22 完成 · 当前状态：已通过',
            applyAmt: '65万元',
            contractAmt: '100万元',
            noticeType: 'ok',
            noticeLines: ['流程状态：全部节点已通过', '资金支付：已完成（已拨付65万元）'],
            steps: [
                { title: '造价单位申请', person: '张经理', date: '2026-09-20', statusText: '已通过', state: 'done' },
                { title: '建设单位审批', person: '郭川川', date: '2026-09-22', statusText: '已通过', state: 'done' },
                { title: '资金支付', person: '', date: '', statusText: '已完成', state: 'done' }
            ]
        },
        supv: {
            title: '监理单位 · 下钻详情',
            badge: '最新监管账户拨付流程',
            subtitle: '全流程审批时长 1.8 天 · 合同约定 2025-09-20 · 实际完成 2025-09-26 · 当前状态：已通过',
            applyAmt: '30万元',
            contractAmt: '100万元',
            noticeType: 'ok',
            noticeLines: ['流程状态：全部节点已通过', '资金支付：已完成（已拨付30万元）'],
            steps: [
                { title: '监理单位申请', person: '刘昆', date: '2025-09-26', statusText: '已通过', state: 'done' },
                { title: '建设单位审批', person: '郭川川', date: '2025-09-26', statusText: '已通过', state: 'done' },
                { title: '资金支付', person: '', date: '', statusText: '已完成', state: 'done' }
            ]
        },
        test: {
            title: '检测单位 · 下钻详情',
            badge: '最新监管账户拨付流程',
            subtitle: '全流程审批时长 2.2 天 · 合同约定 2025-09-20 · 实际完成 2025-09-26 · 当前状态：已通过',
            applyAmt: '30万元',
            contractAmt: '100万元',
            noticeType: 'ok',
            noticeLines: ['流程状态：全部节点已通过', '资金支付：已完成（已拨付30万元）'],
            steps: [
                { title: '检测单位申请', person: '周检测', date: '2025-09-26', statusText: '已通过', state: 'done' },
                { title: '监理单位审核', person: '刘昆', date: '2025-09-26', statusText: '已通过', state: 'done' },
                { title: '建设单位审批', person: '郭川川', date: '2025-09-26', statusText: '已通过', state: 'done' },
                { title: '资金支付', person: '', date: '', statusText: '已完成', state: 'done' }
            ]
        },
        subc: {
            title: '分包单位 · 下钻详情',
            badge: '最新监管账户支付流程',
            subtitle: '全流程审批时长 — · 当前状态：未发生',
            applyAmt: '—',
            contractAmt: '0万元',
            noticeType: 'warn',
            noticeLines: ['流程状态：本项目暂无分包合同', '专业分包费限额 0 万元，暂无支付审批记录'],
            steps: [
                { title: '分包单位申请', person: '未到达', date: '', statusText: '', state: 'gray' },
                { title: '施工单位（总包）审批', person: '未到达', date: '', statusText: '', state: 'gray' },
                { title: '分包单位复核', person: '未到达', date: '', statusText: '', state: 'gray' }
            ]
        }
    };
    return {
        projectId,
        summary: {
            contractAmt: '1940.9万元',
            paidAmt: '991.26万元',
            paidRate: '51.07%'
        },
        mainChain,
        changeOrder: { attachCol: 7, title: '变更与签证款', statusText: '待审批' },
        lanes,
        drillModals
    };
}
/**
 * 4. 全局态势 - 评价链数据
 * @param {Object} params { scope: String, mockMode: 'normal'|'empty'|'large' }
 */
export async function fetchGlobalEvalData(params = {}) {
  await delay(260);
  const { scope = 'c0', mockMode = 'normal' } = params;

  if (mockMode === 'empty') {
    return {
      overview: { avgScore: 0, deltaText: '—', below90Count: 0, totalProj: 0, axes: [] },
      scoreBuckets: [],
      deductRules: [],
      bonusRules: [],
      redList: [],
      blackList: [],
      unitCards: []
    };
  }

  const factor = scope === 'c0' ? 1 : scope.startsWith('c') ? 0.6 : 0.35;
  const totalProj = Math.max(1, Math.round(249 * factor));

  const overview = {
    avgScore: 90.78,
    deltaText: '▼0.4 较上月',
    isDown: true,
    below90Count: Math.round(90 * factor),
    totalProj,
    axes: [
      { name: '建设单位', value: 92.87 },
      { name: '施工单位', value: 85.63 },
      { name: '营运单位', value: 90.35 },
      { name: '第三方服务', value: 94.25 }
    ]
  };

  const scoreBuckets = [
    { range: '60-70', count: Math.max(0, Math.round(2 * factor)), avg: 65.0, color: '#c9dbd1' },
    { range: '70-80', count: Math.max(1, Math.round(10 * factor)), avg: 74.0, color: '#a8c3b4' },
    { range: '80-85', count: Math.max(1, Math.round(26 * factor)), avg: 82.0, color: '#7ba88f' },
    { range: '85-90', count: Math.max(1, Math.round(52 * factor)), avg: 87.5, color: '#4a7c5d' },
    { range: '90-95', count: Math.max(1, Math.round(94 * factor)), avg: 92.5, color: '#2d5a43' },
    { range: '95-100', count: Math.max(1, Math.round(65 * factor)), avg: 97.8, color: '#1f4634' }
  ];

  const baseDeduct = [
    { name: '预警核查超时', dim: '预警处置', total: 4860, projCount: 196, unitText: '总包单位等 86 家' },
    { name: '实际进度超出合同工期', dim: '进度管理', total: 3920, projCount: 163, unitText: '总包单位等 63 家' },
    { name: '资金申请审核超时', dim: '资金管控', total: 2760, projCount: 142, unitText: '建设单位等 24 家' },
    { name: '关键岗位人员未足额到岗', dim: '基本配置', total: 1840, projCount: 118, unitText: '总包单位等 47 家' },
    { name: '隐蔽工程验收记录缺失', dim: '质量管理', total: 1260, projCount: 96, unitText: '总包单位等 39 家' }
  ];

  const expandedDeduct = mockMode === 'large'
    ? [...baseDeduct, ...Array.from({ length: 8 }, (_, k) => ({
        name: `扩展核查扣分项_${k + 1}`,
        dim: '合规管理',
        total: 980 - k * 80,
        projCount: 72 - k * 5,
        unitText: `相关参建单位 ${30 - k} 家`
      }))]
    : baseDeduct;

  const deductRules = expandedDeduct.map((d) => ({
    ...d,
    total: Math.round(d.total * factor),
    projCount: Math.max(1, Math.round(d.projCount * factor)),
    avg: d.projCount > 0 ? Number((d.total / d.projCount).toFixed(1)) : 0
  }));

  const baseBonus = [
    { name: '月度零预警', dim: '进度管理', pts: 2, projCount: 132, unitText: '总包单位等 132 家' },
    { name: '预警24h处置率100%', dim: '预警处置', pts: 3, projCount: 86, unitText: '总包单位等 86 家' },
    { name: '年度数据报送零差错', dim: '数据报送', pts: 2, projCount: 58, unitText: '各参建单位共 58 家' },
    { name: '拨付进度领先合同进度', dim: '资金管控', pts: 2, projCount: 47, unitText: '建设单位等 47 家' },
    { name: '上级通报表扬/示范项目', dim: '综合评价', pts: 5, projCount: 9, unitText: '施工单位等 9 家' }
  ];

  const bonusRules = baseBonus.map((b) => {
    const count = Math.max(1, Math.round(b.projCount * factor));
    const total = b.pts * count;
    return {
      ...b,
      projCount: count,
      total,
      avg: Number((total / count).toFixed(1))
    };
  });

  const redList = [
    { name: '某部战备仓库工程', score: 97.8, reason: '零扣分记录' },
    { name: '某部综合训练场工程', score: 97.2, reason: '预警 24h 处置率 100%' },
    { name: '某部营区供水改造', score: 96.9, reason: '计量支付零争议' }
  ];

  const blackList = [
    { name: '某部运输营房工程', score: 72.6, reason: '进度超期 17 pt' },
    { name: '某部油料储运工程', score: 78.4, reason: '预付款欠付 292 万' },
    { name: '某部通信枢纽楼工程', score: 81.2, reason: '超期预警 9 条未处置' }
  ];

  const unitCards = [
    {
      name: '建设单位',
      score: 92.87,
      warnCount: Math.round(1860 * factor),
      axes: [
        { name: '业务管理', value: 93.2 },
        { name: '资金管控', value: 91.8 },
        { name: '其他单位评价', value: 93.6 }
      ],
      rules: [
        { dim: '业务管理', rule: '项目实际进度超出合同约定工期', singleScore: -5, count: Math.max(1, Math.round(96 * factor)) },
        { dim: '资金管控', rule: '预付款拨付滞后超 2 个月', singleScore: -5, count: Math.max(1, Math.round(12 * factor)) },
        { dim: '其他单位评价', rule: '对施工单位配合评价低于 80 分', singleScore: -3, count: Math.max(1, Math.round(41 * factor)) }
      ]
    },
    {
      name: '施工单位',
      score: 85.63,
      warnCount: Math.round(8940 * factor),
      axes: [
        { name: '基本配置', value: 87.1 },
        { name: '质量管理', value: 86.4 },
        { name: '安全文明', value: 84.2 },
        { name: '进度管理', value: 82.6 },
        { name: '服务配合', value: 86.9 },
        { name: '资金管理', value: 85.7 },
        { name: '其他单位评价', value: 86.5 }
      ],
      rules: [
        { dim: '服务配合', rule: '预警核查超时', singleScore: -2, count: Math.max(1, Math.round(1043 * factor)) },
        { dim: '进度管理', rule: '实际进度超出合同工期', singleScore: -5, count: Math.max(1, Math.round(71 * factor)) },
        { dim: '资金管理', rule: '非监管渠道支付未按期反馈', singleScore: -5, count: Math.max(1, Math.round(7 * factor)) },
        { dim: '基本配置', rule: '关键岗位人员未足额到岗', singleScore: -3, count: Math.max(1, Math.round(368 * factor)) },
        { dim: '质量管理', rule: '隐蔽工程验收记录缺失', singleScore: -3, count: Math.max(1, Math.round(420 * factor)) },
        { dim: '安全文明施工', rule: '现场安全防护不达标', singleScore: -3, count: Math.max(1, Math.round(214 * factor)) }
      ]
    },
    {
      name: '营运单位',
      score: 90.35,
      warnCount: Math.round(1120 * factor),
      axes: [
        { name: '系统管理', value: 91.4 },
        { name: '资金管控', value: 89.6 },
        { name: '服务配合', value: 90.1 },
        { name: '其他单位评价', value: 90.3 }
      ],
      rules: [
        { dim: '服务配合', rule: '资金申请审核超时', singleScore: -5, count: Math.max(1, Math.round(372 * factor)) },
        { dim: '系统管理', rule: '标段开户审核超 2 个工作日', singleScore: -3, count: Math.max(1, Math.round(96 * factor)) },
        { dim: '资金管控', rule: '支付通过后未及时完成支付', singleScore: -3, count: Math.max(1, Math.round(108 * factor)) }
      ]
    },
    {
      name: '监理单位',
      score: 93.10,
      warnCount: 0,
      axes: [
        { name: '基本能力', value: 93.8 },
        { name: '质量控制', value: 92.6 },
        { name: '安全管理', value: 93.4 },
        { name: '进度与造价', value: 92.1 },
        { name: '服务配合', value: 94.1 },
        { name: '其他单位评价', value: 92.6 }
      ],
      rules: [
        { dim: '进度与造价控制', rule: '资金申请审核超时', singleScore: -3, count: Math.max(1, Math.round(214 * factor)) },
        { dim: '质量控制', rule: '关键工序未实施旁站监理', singleScore: -5, count: Math.max(1, Math.round(38 * factor)) },
        { dim: '基本能力保障', rule: '人员配置未达合同约定', singleScore: -4, count: Math.max(1, Math.round(52 * factor)) },
        { dim: '安全生产管理', rule: '隐患整改未按期复查', singleScore: -3, count: Math.max(1, Math.round(27 * factor)) }
      ]
    },
    {
      name: '造价单位',
      score: 94.25,
      warnCount: 0,
      axes: [
        { name: '基本能力', value: 94.6 },
        { name: '投资控制', value: 94.3 },
        { name: '服务配合', value: 94.5 },
        { name: '合规诚信', value: 93.6 },
        { name: '其他单位评价', value: 94.25 }
      ],
      rules: [
        { dim: '投资控制', rule: '造价成果文件提交超时', singleScore: -3, count: Math.max(1, Math.round(58 * factor)) },
        { dim: '服务配合', rule: '现场签证核对不及时', singleScore: -3, count: Math.max(1, Math.round(42 * factor)) },
        { dim: '合规诚信', rule: '变更计量误差超允许范围', singleScore: -5, count: Math.max(1, Math.round(17 * factor)) },
        { dim: '基本能力', rule: '造价人员配置未达合同约定', singleScore: -4, count: Math.max(1, Math.round(23 * factor)) }
      ]
    },
    {
      name: '设计单位',
      score: 94.60,
      warnCount: 0,
      axes: [
        { name: '基本能力', value: 94.9 },
        { name: '设计质量', value: 93.8 },
        { name: '服务配合', value: 95.2 },
        { name: '合规诚信', value: 94.6 },
        { name: '进度时效', value: 94.5 },
        { name: '其他单位评价', value: 94.6 }
      ],
      rules: [
        { dim: '设计质量', rule: '施工图错漏碰缺导致变更', singleScore: -5, count: Math.max(1, Math.round(76 * factor)) },
        { dim: '进度与时效', rule: '施工图交付晚于合同节点', singleScore: -4, count: Math.max(1, Math.round(31 * factor)) },
        { dim: '合规诚信', rule: '变更未按规定履行审批', singleScore: -4, count: Math.max(1, Math.round(22 * factor)) }
      ]
    },
    {
      name: '检测单位',
      score: 95.05,
      warnCount: 0,
      axes: [
        { name: '基本能力', value: 95.3 },
        { name: '检测过程', value: 94.8 },
        { name: '服务配合', value: 95.6 },
        { name: '合规诚信', value: 94.6 },
        { name: '检测报告', value: 94.9 },
        { name: '其他单位评价', value: 95.1 }
      ],
      rules: [
        { dim: '基本能力保障', rule: '检测资质到期未及时换证', singleScore: -5, count: Math.max(1, Math.round(4 * factor)) },
        { dim: '检测过程情况', rule: '未按规范实施见证取样', singleScore: -4, count: Math.max(1, Math.round(61 * factor)) },
        { dim: '检测报告情况', rule: '检测报告出具超期', singleScore: -2, count: Math.max(1, Math.round(143 * factor)) }
      ]
    }
  ];

  return {
    overview,
    scoreBuckets,
    deductRules,
    bonusRules,
    redList,
    blackList,
    unitCards
  };
}
/**
 * 5. 项目态势 - 评价链数据
 * @param {Object} params { projectId: String, mockMode: 'normal'|'empty'|'large' }
 */
export async function fetchProjectEvalData(params = {}) {
  await delay(250);
  const { projectId = '11060331', mockMode = 'normal' } = params;

  if (mockMode === 'empty') {
    return {
      projectId,
      projectName: `${projectId}工程`,
      unitCards: [],
      deductChartList: [],
      bonusList: []
    };
  }

  const unitCards = [
    {
      name: '建设单位评分卡',
      score: 95.67,
      warnCount: 0,
      axes: [
        { name: '业务管理', value: 95 },
        { name: '资金管控', value: 95 },
        { name: '其他单位评价', value: 97 }
      ],
      rules: [
        { dim: '业务管理', rule: '项目实际进度超出合同约定工期', singleScore: -5, count: 1 },
        { dim: '资金管控', rule: '拖欠施工单位工程款', singleScore: -5, count: 1 },
        { dim: '其他单位评价', rule: '施工单位对其配合评价低于80分', singleScore: -3, count: 1 }
      ]
    },
    {
      name: '施工单位评分卡',
      score: 94.17,
      warnCount: 8,
      axes: [
        { name: '基本配置', value: 97 },
        { name: '质量管理', value: 97 },
        { name: '安全文明施工', value: 97 },
        { name: '进度管理', value: 95 },
        { name: '服务配合', value: 84 },
        { name: '资金管理', value: 95 },
        { name: '其他单位评价', value: 94.2 }
      ],
      rules: [
        { dim: '服务配合', rule: '预警核查超时', singleScore: -2, count: 8 },
        { dim: '进度管理', rule: '项目实际进度超出合同约定工期', singleScore: -5, count: 1 },
        { dim: '资金管理', rule: '触发非监管渠道支付预警且15天未反馈', singleScore: -5, count: 1 },
        { dim: '基本配置', rule: '关键岗位人员未按合同足额到岗', singleScore: -3, count: 1 },
        { dim: '质量管理', rule: '隐蔽工程验收记录缺失', singleScore: -3, count: 1 },
        { dim: '安全文明施工', rule: '现场安全防护设施不达标', singleScore: -3, count: 1 }
      ]
    },
    {
      name: '营运单位评分卡',
      score: 96.33,
      warnCount: 0,
      axes: [
        { name: '系统管理', value: 97 },
        { name: '资金管控', value: 97 },
        { name: '服务配合', value: 95 },
        { name: '其他单位评价', value: 96.3 }
      ],
      rules: [
        { dim: '服务配合', rule: '资金申请审核超时', singleScore: -5, count: 1 },
        { dim: '系统管理', rule: '标段建立申请未及时处理', singleScore: -3, count: 1 },
        { dim: '资金管控', rule: '资金支付申请通过后，未及时完成资金支付', singleScore: -3, count: 1 }
      ]
    },
    {
      name: '造价单位评分卡',
      score: 96.02,
      warnCount: 0,
      axes: [
        { name: '基本能力保障', value: 96 },
        { name: '成果质量', value: 97 },
        { name: '服务配合', value: 95 },
        { name: '合规诚信', value: 96 },
        { name: '其他单位评价', value: 96.1 }
      ],
      rules: [
        { dim: '成果质量', rule: '工程量清单编制误差超标', singleScore: -4, count: 1 },
        { dim: '进度与时效', rule: '进度款审核超时', singleScore: -3, count: 1 },
        { dim: '服务配合', rule: '建设单位手工评分', singleScore: -3, count: 1 }
      ]
    },
    {
      name: '监理单位评分卡',
      score: 95.2,
      warnCount: 0,
      axes: [
        { name: '基本能力保障', value: 96 },
        { name: '质量控制', value: 95 },
        { name: '安全生产管理', value: 97 },
        { name: '进度与造价控制', value: 92 },
        { name: '服务配合', value: 96 },
        { name: '其他单位评价', value: 95.2 }
      ],
      rules: [
        { dim: '进度与造价控制', rule: '项目实际进度超出合同约定工期', singleScore: -5, count: 1 },
        { dim: '质量控制', rule: '关键工序未实施旁站监理', singleScore: -5, count: 1 },
        { dim: '服务配合', rule: '建设单位手工评分', singleScore: -4, count: 1 },
        { dim: '基本能力保障', rule: '监理人员配置未达到合同约定', singleScore: -4, count: 1 },
        { dim: '进度与造价控制', rule: '资金申请审核超时', singleScore: -3, count: 1 },
        { dim: '安全生产管理', rule: '安全隐患整改未按期复查', singleScore: -3, count: 1 }
      ]
    },
    {
      name: '设计单位评分卡',
      score: 95.2,
      warnCount: 0,
      axes: [
        { name: '基本能力保障', value: 97 },
        { name: '设计质量', value: 90 },
        { name: '服务配合', value: 97 },
        { name: '合规诚信', value: 96 },
        { name: '进度与时效', value: 96 },
        { name: '其他单位评价', value: 95.2 }
      ],
      rules: [
        { dim: '设计质量', rule: '施工图设计文件错漏碰缺导致现场设计变更', singleScore: -5, count: 2 },
        { dim: '进度与时效', rule: '施工图交付晚于合同约定节点', singleScore: -4, count: 1 },
        { dim: '合规诚信', rule: '设计变更未按规定履行审批程序', singleScore: -4, count: 1 },
        { dim: '基本能力保障', rule: '设计人员执业资格与备案不一致', singleScore: -3, count: 1 },
        { dim: '服务配合', rule: '现场设计问题响应超过48小时', singleScore: -3, count: 1 }
      ]
    },
    {
      name: '检测单位评分卡',
      score: 96.4,
      warnCount: 0,
      axes: [
        { name: '基本能力保障', value: 95 },
        { name: '检测过程情况', value: 96 },
        { name: '服务配合', value: 98 },
        { name: '合规诚信', value: 95 },
        { name: '检测报告情况', value: 98 },
        { name: '其他单位评价', value: 96.4 }
      ],
      rules: [
        { dim: '基本能力保障', rule: '检测机构资质证书到期未及时换证', singleScore: -5, count: 1 },
        { dim: '合规诚信', rule: '检测人员未持证上岗', singleScore: -5, count: 1 },
        { dim: '检测过程情况', rule: '未按规范要求实施见证取样', singleScore: -4, count: 1 },
        { dim: '服务配合', rule: '检测委托响应超过约定时限', singleScore: -2, count: 1 },
        { dim: '检测报告情况', rule: '检测报告出具超期', singleScore: -2, count: 1 }
      ]
    },
    {
      name: '项目综合评分卡',
      score: 95.44,
      isCombo: true,
      axes: [
        { name: '建设单位', value: 95.67 },
        { name: '施工单位', value: 94.17 },
        { name: '营运单位', value: 96.33 },
        { name: '第三方服务企业', value: 95.6 }
      ]
    }
  ];

  // 所有项目平均扣分参考映射
  const allAvgDeductMap = {
    '预警核查超时': 22.6,
    '项目实际进度超出合同约定工期': 12.3,
    '施工图设计文件错漏碰缺导致现场设计变更': 1.3,
    '资金申请审核超时': 9.8,
    '关键工序未实施旁站监理': 4.2
  };

  // 汇总所有单位的扣分规则（按本项目总扣分降序取前 5 条）
  const agg = {};
  unitCards.forEach((u) => {
    if (u.isCombo || !u.rules) return;
    u.rules.forEach((r) => {
      const val = Math.abs(Number(r.singleScore)) * Number(r.count || 1);
      if (!agg[r.rule]) {
        agg[r.rule] = { name: r.rule, total: 0, count: 0 };
      }
      agg[r.rule].total += val;
      agg[r.rule].count += Number(r.count || 1);
    });
  });

  const deductChartList = Object.values(agg)
    .sort((a, b) => b.total - a.total)
    .slice(0, 5)
    .map((item) => ({
      name: item.name,
      allAvg: allAvgDeductMap[item.name] || 3.5,
      projectTotal: item.total
    }));

  const bonusList = [
    { full: '预警按期核查处置（连续 3 个月处置率 100%）', label: '预警按期核查处置', unit: '施工单位', dim: '服务配合', pts: 3, cnt: 2, allAvg: 2.4 },
    { full: '计量支付零争议（本季度）', label: '计量支付零争议', unit: '施工单位', dim: '资金管理', pts: 2, cnt: 1, allAvg: 1.5 },
    { full: '关键工序旁站与验收记录齐全（季度抽查）', label: '关键工序旁站与验收记录齐全', unit: '施工单位', dim: '质量管理', pts: 2, cnt: 1, allAvg: 1.2 },
    { full: '资金拨付手续齐全且零退回（本季度）', label: '资金拨付手续齐全且零退回', unit: '营运单位', dim: '资金管控', pts: 2, cnt: 1, allAvg: 1.4 },
    { full: '农民工工资按月足额发放（连续 3 个月零投诉）', label: '农民工工资按月足额发放', unit: '施工单位', dim: '服务配合', pts: 3, cnt: 1, allAvg: 1.8 }
  ].map((b) => ({
    ...b,
    total: b.pts * b.cnt
  }));

  return {
    projectId,
    projectName: `${projectId}工程`,
    unitCards,
    deductChartList,
    bonusList
  };
}
