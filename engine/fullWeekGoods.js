import { estimateGoodsConceptCost, estimateGoodsDesignCost, estimateGoodsProduction, GOODS_PHASE } from './goodsEngine.js';

export const GOODS_SAMPLES = {
  photo: ['成員生寫真', 'photo_set'], badge: ['成員襟章', 'generic'], standee: ['舞台服立牌', 'acrylic'],
  frame: ['花框紀念立牌', 'acrylic'], tshirt: ['劇場紀念 T-shirt', 'apparel'], portraitTee: ['成員肖像 T-shirt', 'apparel'],
  uchiwa: ['雙面應援團扇', 'generic'], towel: ['劇場推巾', 'apparel'], slogan: ['成員口號推巾', 'apparel'],
};
const PREFIX = 'v2_full_week_photo_';
const TEMPLATE = {
  type: 'photo_set',
  phase: GOODS_PHASE.concept,
  status: 'queued',
  priceTier: 'standard',
  skuCount: 1,
  targetBreadth: 1,
  channels: { preorder: true, onSite: false, online: true },
};
const PHASE_NAMES = {
  concept: '概念',
  design: '設計',
  production: '製作',
  preorder: '預售',
  onSite: '現場銷售',
  online: '網上銷售',
  settlement: '結案',
  completed: '已結案',
  cancelled: '已取消',
};
const INITIAL_COST = estimateGoodsConceptCost(TEMPLATE);
const number = new Intl.NumberFormat('zh-HK');

function findActiveProject(state) {
  return state.goods.activeProjects.find(({ id }) => id.startsWith(PREFIX));
}

export function getFullWeekGoodsBrief(state) {
  const active = findActiveProject(state);
  if (active) {
    const nextStep = `下一步：${PHASE_NAMES[active.phase]}`;
    const quote = getPhaseQuote(state, active);
    return { title: active.title, sold: active.inventory?.soldUnits ?? 0, text: quote ? `${nextStep} · ${quote}` : nextStep };
  }
  return { title: '成員生寫真', cost: INITIAL_COST };
}

export function prepareFullWeekGoods(state, requested, memberId, name, sample = 'photo') {
  const active = findActiveProject(state);
  if (!requested) return { id: active?.id, project: null, quote: active ? getPhaseQuote(state, active) : '' };
  if (!Object.hasOwn(GOODS_SAMPLES, sample)) throw new Error('請重新選擇周邊樣辦。');
  const [label, type] = GOODS_SAMPLES[sample];
  if (active) throw new Error('已有一項周邊企劃進行中。');
  if (state.global.funds < INITIAL_COST) {
    throw new Error(`周邊首週需要 ¥${number.format(INITIAL_COST)}。營運資金不足，請取消企劃再預覽。`);
  }
  const id = `${PREFIX}${state.meta.tick}_${memberId}`;
  return {
    id,
    project: { ...TEMPLATE, type, id, title: `${name}・${label}`, featuredMemberIds: [memberId] },
  };
}

export function describeFullWeekGoodsPreview(goods) {
  return goods.project
    ? [`${goods.project.title}：首週開發費 ¥${number.format(INITIAL_COST)}。設計階段預算 ¥${number.format(estimateGoodsDesignCost(goods.project))}；製作費按需求結算。`]
    : goods.quote ? [goods.quote] : [];
}

function getPhaseQuote(state, project) {
  if (project.phase === GOODS_PHASE.design) {
    return `本週設計費 ¥${number.format(estimateGoodsDesignCost(project))}`;
  }
  if (project.phase === GOODS_PHASE.production) {
    const { costBooked } = estimateGoodsProduction(state, project);
    return `預估製作費 ¥${number.format(costBooked)}，實際支出按結算時需求而定`;
  }
  return '';
}

export function buildFullWeekGoodsRecap(goods, outcome, state, settledWeek) {
  if (!goods.id) return null;
  if (!outcome) throw new Error('本週周邊企劃未能結算，進度仍停留在本週。');

  const { ledger, pending } = state.finance;
  const entries = ledger.filter((entry) => entry.sourceId === goods.id && entry.settledAtTick === settledWeek);
  const paid = entries.filter(({ direction }) => direction === 'outflow').reduce((sum, { amount }) => sum + amount, 0);
  const revenue = entries.filter(({ direction }) => direction === 'inflow').reduce((sum, { amount }) => sum + amount, 0);
  const unpaid = pending.filter((entry) => entry.sourceId === goods.id && entry.direction === 'outflow')
    .reduce((sum, { amount }) => sum + amount, 0);
  if (goods.project && paid < INITIAL_COST) {
    throw new Error('本週可用資金未能支付周邊概念費。請取消企劃再結算。');
  }

  const milestones = [`${PHASE_NAMES[outcome.phaseBefore]}已處理`];
  if (outcome.phaseAfter !== GOODS_PHASE.completed) milestones.push(`下一步：${PHASE_NAMES[outcome.phaseAfter]}`);
  if (outcome.soldUnits > 0) milestones.push(`售出 ${number.format(outcome.soldUnits)} 份`);
  if (paid > 0) milestones.push(`已付 ¥${number.format(paid)}`);
  if (revenue > 0) milestones.push(`收入 ¥${number.format(revenue)}`);
  if (unpaid > 0) milestones.push(`待付 ¥${number.format(unpaid)}`);
  return { label: outcome.title, text: `${milestones.join('。')}。` };
}
