import {formatDomeValue} from './domeReview.js';
import {
  HARDCORE_FINAL_TICK, HARDCORE_FUNDS_TARGET, HARDCORE_SENBATSU_TARGET_SIZE,
  HARDCORE_SENBATSU_ABILITY_TARGET, HARDCORE_STAGE_SKILLS_TARGET,
  HARDCORE_CORE_FAN_TARGET, HARDCORE_FAN_TRUST_TARGET,
} from '../../engine/hardcoreEngine.js';

const number = new Intl.NumberFormat('zh-HK', { maximumFractionDigits: 2 });
const seats = HARDCORE_SENBATSU_TARGET_SIZE;

export function domeOpening(cue) {
  return [
    {speaker:'總監督', avatar:'🎀', cue:cue('opening-theater','captain','hopeful',[]),
      text:'收台嗰陣，有個研究生幫我摺起張走位紙。佢指住最尾嗰行問：「如果有一日喺東京巨蛋唱，我企邊度？」我話，呢張留畀新製作人填。'},
    {speaker:'營運顧問', avatar:'📝', cue:cue('opening-office','staff-guide','neutral',['phone']),
      text:`今次任期得 ${HARDCORE_FINAL_TICK} 週。按我哋份企劃預算，要留 ${number.format(HARDCORE_FUNDS_TARGET / 10000)} 萬日圓做底。核心粉絲要多過 ${number.format(HARDCORE_CORE_FAN_TARGET)} 人，粉絲信任亦要高過 ${HARDCORE_FAN_TRUST_TARGET}/100，我哋先算達成今次巨蛋挑戰。`},
    {speaker:'總監督', avatar:'🎀', cue:cue('opening-backstage','captain','neutral',[]),
      text:`張紙有 ${seats} 個位。選拔嘅綜合能力平均要有 ${HARDCORE_SENBATSU_ABILITY_TARGET}/20。到綵排，我會逐樣睇歌唱、舞蹈同舞台感。每一項計晒 ${seats} 個人，平均都要有 ${HARDCORE_STAGE_SKILLS_TARGET}/20。`},
    {speaker:'成員代表', avatar:'🌟', cue:cue('opening-backstage','member-guide','hopeful',['towel']),
      text:'我爸仲留住以前東京巨蛋嗰張飛。頭先差啲就打畀佢。等多四個禮拜先，到時我想有樣嘢真係講得畀佢聽。'},
  ];
}

export function domeBrief(progress, escape) {
  if (!progress) return '';
  const unit = {funds:' 日圓', squadPower:'/20', stageSkills:'/20', coreFans:' 人', fanTrust:'/100'};
  const {lineup,metrics} = progress;
  const stage = metrics.find(metric => metric.key === 'stageSkills');
  const stages = stage?.components?.map(({label,value}) =>
    escape(label) + ' ' + (value == null ? '待選拔' : escape(number.format(value)) + '/20')
  ).join(' · ');
  return `<details class="v2-details" data-dome-progress><summary>東京巨蛋進度 · ${metrics.filter(m=>m.met).length}/${metrics.length} 項達標</summary>
    <p>${progress.week ? '最近一次正式判定（第 '+escape(progress.week)+' 週）' : '上任時'}${lineup.title ? '採用《'+escape(lineup.title)+'》嘅選拔。' : '未有單曲選拔名單。'}
    優先計正在製作嘅單曲，其次係最近發行嗰張。排隊中嘅企劃要等到正式開工先計。</p>
    <ul>${metrics.map(m => `<li>${escape(m.label)} · ${m.value == null ? '等齊選拔資料' : escape(formatDomeValue(m)) + unit[m.key]}（${m.comparison === '>' ? '高於' : '至少'} ${escape(number.format(m.target))}${unit[m.key]}）</li>`).join('')}</ul>
    ${stages ? `<p>${stages}</p>` : ''}
    ${lineup.members.length ? `<p>目前選拔 · ${lineup.members.map(m=>escape(m.name)).join('、')}</p>` : ''}
  </details>`;
}

export function domeJournal(reviews, escape) {
  if (!reviews.length) return '';
  return `<details class="v2-details"><summary>東京巨蛋四週回顧（${reviews.length}）</summary>
    ${[...reviews].reverse().map(({week})=>`<button class="v2-secondary-button" type="button" data-v2-action="replay-dome-review" data-week="${escape(week)}">重溫第 ${escape(week)} 週</button>`).join(' ')}
  </details>`;
}
