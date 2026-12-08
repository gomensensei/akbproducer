import { debutTitle } from '../../engine/mcDebut.js';
import {castReadiness} from './quarterShow.js';

function nextStep(brief) {
  const {goal, lesson, week} = brief;
  if (!goal) return '揀一位研究生同一位前輩，在十二週內由同台接咪，走到自己主持一段 MC。';
  if (!lesson) return '下一步是安排兩人同台練接咪。';
  if (week === goal.target) return '今週到首演。可確認公演場次，亦可改期。';
  if (week > goal.target) return '原定首演週已過。檔期內仍可再排一場。';
  return `已於 ${lesson.date} 同台練接咪。距離約定首演還有 ${goal.target-week} 週。${goal.practiceWeek ? '第 '+goal.practiceWeek+' 週已試講。' : '可以撥一週焦點訓練畀佢練口條。'}`;
}

export function debutCard(brief, esc) {
  if (!brief) return '';
  const {goal} = brief;
  return `<section class="v2-debut-card" aria-label="跨週目標">
    <h2>${esc(debutTitle)}</h2>${goal ? `<strong>${esc(goal.juniorName)} × ${esc(goal.mentorName)}</strong>
    <p>約定第 ${goal.target} 週首演 · 第 ${goal.deadline} 週收結</p>` : ''}
    <p>${esc(nextStep(brief))}</p><button type="button" class="v2-text-button" data-v2-action="plan-debut">${goal ? '安排本週首演進度' : '選擇首演人選'}</button></section>`;
}

export function debutEditor(briefing, choice = {}, esc,restDate='') {
  const brief = briefing.mcDebut;
  if (!brief) return '';
  const {week, deadline, goal, lesson} = brief;
  const action = choice.action || '';
  const due = goal?.target === week && lesson;
  const canPractice = goal && briefing.focusMembers.some(m => m.id === goal.juniorId);
  function field(key, label, items, selected) {
    return `<label class="v2-field">${label}<select data-debut-field="${key}">${items.map(([v,t]) =>
      `<option value="${esc(String(v))}" ${String(v) === String(selected) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  }
  const actions = goal ? [
    ['',due ? '依約在今週首演' : '維持原定週程'],
    ...(canPractice ? [['practice','用今週焦點訓練練口條']] : []),['mentor','安排同台練接咪'],
    ...(lesson ? [['soloMC','今週讓研究生獨立主持']] : []),
    ...(week + 1 < deadline || (week < deadline && goal.target !== deadline) ? [['move','更改首演週']] : []),
    ...(brief.trainees.length ? [['switch','更換人選']] : []),['pause','今週留給其他安排'],
  ] : [['','暫不開展'],['start','開展十二週目標']];
  let controls = field('action','本週首演安排',actions,action);
  if (action === 'start' || action === 'switch') {
    const members = rows => [['','請選擇'],...rows.map(m => [m.id,m.name])];
    controls += field('trainee','研究生',members(brief.trainees),choice.trainee ?? '');
    controls += field('mentor','帶教前輩',members(brief.mentors),choice.mentor ?? '');
  }
  if (action === 'start' || action === 'move') {
    const weeks = action === 'start' ? [week+3,week+7,deadline] :
      Array.from({length:deadline-week},(_,i)=>week+i+1).filter(w=>w!==goal.target);
    controls += field('week','約定首演週',[['','請選擇'],...weeks.map(w=>[w,`第 ${w} 週`])],choice.week ?? '');
  }
  if (action === 'mentor' || action === 'soloMC' || (!action && due)) {
    const dates = briefing.weekProgram.map(slot=>{
      const busy = briefing.liveUnavailable[slot.date] ?? [];
      const names = [[goal.juniorId,goal.juniorName],[goal.mentorId,goal.mentorName]].filter(([id])=>busy.includes(id)).map(([,name])=>name);
      return [slot.date,`${slot.date} · ${slot.title}${names.length ? ' · '+names.join('、')+'有行程或未能出席' : ''}`];
    });
    controls += field('date','公演場次',dates,choice.date || briefing.weekProgram[3]?.date);
  }
  if (goal) controls+='<label class="v2-field">為拍檔讓出例行公演<select data-v2-plan-field="debutRestDate"><option value="">保留原定出演</option>'+briefing.weekProgram.map(s=>{
    const names=[[goal.juniorId,goal.juniorName],[goal.mentorId,goal.mentorName]].filter(([id])=>briefing.agenda?.[id]?.[s.date]?.some(e=>e.routine)).map(([,name])=>name);
    return '<option value="'+s.date+'" '+(restDate===s.date?'selected':'')+'>'+esc(s.date+' · '+s.title+' · '+(names.join('、')||'未見原排拍檔'))+'</option>';
  }).join('')+'</select></label>';
  return `<details data-debut-editor class="v2-details v2-debut-editor" ${action || due ? 'open' : ''}><summary>${esc(debutTitle)}</summary>
    ${goal ? `<p>${esc(goal.juniorName)} × ${esc(goal.mentorName)} · 首演第 ${goal.target} 週 · 限期第 ${deadline} 週</p>` : ''}
    <p>${esc(nextStep(brief))}</p>${goal ? castReadiness(briefing,[goal.juniorId,goal.mentorId],esc) : ''}${controls}</details>`;
}

const resultLabel = {active:'進行中', completed:'已完成首演', closed:'檔期已收結'};
function eventList(events, esc) {
  return `<ol>${events.map(e => `<li>第 ${e.week} 週${e.date ? ' · '+esc(e.date) : ''}　${esc(e.text)}</li>`).join('')}</ol>`;
}

export function debutReport(report, forecast, esc) {
  if (!report) return '';
  return `<section class="v2-debut-card"><h2>${forecast ? '首演目標預計進度' : '首演目標週報'}</h2>
    <strong>${esc(report.juniorName)} · ${resultLabel[report.status]}</strong>${eventList(report.entries,esc)}</section>`;
}

export function debutJournal(goals, esc) {
  if (!goals?.length) return '';
  return `<details class="v2-details" data-debut-journal><summary>研究生首演紀錄（${goals.length}）</summary>
    ${[...goals].reverse().map(g => `<article><h3>${esc(g.juniorName)} · ${resultLabel[g.status]}</h3>
      <small>第 ${g.start}–${g.deadline} 週 · 帶教前輩 ${esc(g.mentorName)}</small>${eventList(g.events,esc)}</article>`).join('')}</details>`;
}
