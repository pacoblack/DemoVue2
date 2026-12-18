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