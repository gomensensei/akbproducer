import { memberAge } from './memberAge.js';

// Stable per save, activity and skill so previews and settlement agree.
export function growthContext(state, activity) {
  return { date: state.meta?.date, seed: state.meta?.seed ?? 0, week: state.meta?.tick ?? 0, activity };
}

export function developmentGain(member, skill, current, base, context) {
  const status = member.status ?? {};
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const condition = (0.45 * (status.stamina ?? 80) + 0.30 * (status.morale ?? 75) + 0.25 * (status.loyalty ?? 70)) / 100;
  // Generation is the opening seniority proxy. Every 52 played weeks adds a year.
  const seniority = clamp((22 - (member.profile?.generationSort ?? 18)) * 0.5 + context.week / 52, 0, 12);
  const reference = ['dance', 'vocal', 'talk', 'expression', 'professionalism'].map(k => member.attributes?.[k]).filter(Number.isFinite);
  const average = reference.length ? reference.reduce((a, b) => a + b, 0) / reference.length : current;
  const strength = clamp((current - average) / 8, -1, 1);
  const chance = clamp(condition * (0.85 + strength * 0.12) - seniority * 0.012, 0, 0.95);
  let hash = 2166136261;
  for (const c of [context.seed, context.week, context.activity, member.id, skill].join('|')) {
    hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  }
  const roll = (hash >>> 0) / 4294967296;
  const age = memberAge(member, context.date);
  if (age >= 28 && ['stamina', 'recovery', 'dance'].includes(skill)) {
    const declineChance = Math.min(0.20, (age - 27) * 0.008 + (1 - condition) * 0.04);
    if (roll >= 1 - declineChance) return -Math.min(current - 1, 0.04);
  }
  if (roll >= chance) return 0;
  const gain = base * condition * (1 - seniority * 0.025) * (1 - strength * 0.22);
  return Math.max(0, Math.round(Math.min(20 - current, gain) * 100) / 100);
}

export function developFromAppearance(member, skills, context) {
  for (const skill of skills) {
    const current = member.attributes?.[skill];
    if (!Number.isFinite(current) || current < 1 || current > 20) continue;
    const gain = developmentGain(member, skill, current, 0.08, context);
    if (gain) member.attributes[skill] = Math.round((current + gain) * 100) / 100;
  }
}
