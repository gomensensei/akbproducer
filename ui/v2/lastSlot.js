import {lastSlotScenes} from './lastSlotStory.js';

const title = '最後一個選拔位';
const phaseLabels = {
  opening:'走位紙上的約定', afterShow:'散場後', release:'出碟後', closed:'任期最後一頁',
};
const phaseForResult = {opening:'opening', aftershow:'afterShow', release:'release', closed:'closed'};

function castName(story, id) {
  if (id === story.juniorId) return story.juniorName;
  if (id === story.incumbentId) return story.incumbentName;
  return story.show?.performerName || '';
}

export function lastSlotPair(brief, plan) {
  const slot = brief.lastSlot;
  const juniors = (slot?.juniors ?? []).filter(m => !plan.singleCast.includes(m.id));
  const junior = juniors.find(m => m.id === plan.lastSlot?.juniorId) ?? juniors[0];
  const incumbents = plan.singleCast.map(id => slot?.incumbents?.find(m => m.id === id))
    .filter(m => m && junior && m.generation < junior.generation && m.id !== plan.singleCenter);
  const incumbent = incumbents.find(m => m.id === plan.lastSlot?.incumbentId) ?? incumbents.at(-1);
  return {juniors, junior, incumbents, incumbent};
}

export function draftLastSlot(brief, plan) {
  const {junior, incumbent} = lastSlotPair(brief, plan);
  if (!junior || !incumbent) return null;
  return {
    juniorId:junior.id, juniorName:junior.name, incumbentId:incumbent.id, incumbentName:incumbent.name,
    source:junior.source, singleTitle:plan.singleTitle || '新單曲',
  };
}

function field(key, label, choices, value, esc) {
  return `<label class="v2-field">${label}<select data-last-slot-field="${key}">${choices.map(([id,text,disabled]) =>
    `<option value="${esc(id)}" ${String(id) === String(value) ? 'selected' : ''} ${disabled ? 'disabled' : ''}>${esc(text)}</option>`).join('')}</select></label>`;
}

function replay(phase, label = phaseLabels[phase]) {
  return `<button type="button" class="v2-secondary-button" data-v2-action="replay-last-slot" data-phase="${phase}">${label}</button>`;
}

function sourceText(junior) {
  const source = junior?.source;
  if (!source) return '';
  const action = {soloMC:'獨立主持 MC', mentor:'同前輩接咪', cast:'上台演出'}[source.role] ?? '上台演出';
  return `${source.date}，你曾經點過${junior.name}喺《${source.title}》${action}。`;
}

function statusText(story) {
  if (story.status === 'booked') return `原約喺 ${story.show.date}《${story.show.title}》試最後一個位，兩人已按同一個走位排練。今週交出演名單，單曲選拔另行確認。`;
  if (story.status === 'selection') return `《${story.singleTitle}》仲有一個位等你簽名。`;
  if (story.status === 'producing') return `《${story.singleTitle}》已交畀製作組。出碟嗰日，再同兩個人見面。`;
  return '';
}

export function lastSlotCard(brief, esc) {
  if (!brief?.lastSlot || brief.locked) return '';
  const {story, juniors} = brief.lastSlot;
  if (!story && (brief.singleProject || !juniors?.length)) return '';
  const text = story ? statusText(story) : `你點過名嘅${juniors[0].name}，仲未入過單曲選拔。下次開新單曲，可以留一場公演畀佢試位。`;
  if (!text) return '';
  const actionable = !story || ['booked','selection'].includes(story.status);
  return `<aside class="v2-debut-card v2-last-slot-card"><h2>${title}</h2><p>${esc(text)}</p>
    ${actionable ? '<button type="button" data-v2-action="plan-last-slot" class="v2-text-button">'+(story ? '安排本週選拔' : '籌備新單曲')+'</button>' : ''}</aside>`;
}

// The opening lives beside the real single roster; later choices remain visible in the weekly editor.
export function lastSlotDraftFields(brief, plan, esc) {
  if (!brief.lastSlot || brief.lastSlot.story || brief.singleProject) return '';
  const {juniors, junior, incumbents, incumbent} = lastSlotPair(brief, plan);
  const available = junior && incumbent && plan.singleCast.length >= 5;
  let body;
  if (!brief.lastSlot.juniors?.length) body = '<p>先喺劇場公演點名安排一位未入過單曲選拔嘅後輩上台。佢演出之後，可以為下一張單曲試位。</p>';
  else if (!juniors.length) body = '<p>可以試位嘅後輩已經全部喺今張選拔。要留位試人，可以喺上面調整名單。</p>';
  else {
    body = field('juniorId','想試位嘅後輩',juniors.map(m => [m.id,m.name]),junior.id,esc)
      + `<p>${esc(sourceText(junior))}</p>`;
    if (!available) body += '<p>喺上面揀好至少五人嘅單曲陣容，選拔要有一位比後輩早入團、未指定做 C 位嘅成員先可以讓出個位。</p>';
    else body += field('incumbentId','選拔原位成員',incumbents.map(m => [m.id,m.name]),incumbent.id,esc)
      + '<button type="button" class="v2-text-button" data-v2-action="last-slot-conversation">聽兩個人講</button>'
      + field('action','下一場公演',[
        ['', '照常開單曲企劃'], ['keep','留原陣容，由'+incumbent.name+'排呢個位'], ['trial','約'+junior.name+'排練呢個位'],
      ],plan.lastSlot?.action || '',esc)
      + (plan.lastSlot?.action ? '<p>點名係排練邀請。呢張單曲嘅名單仲未公布。睇完公演，你可以親自簽定最後一個位。</p>' : '');
  }
  return `<fieldset data-last-slot-editor class="v2-last-slot-fields"><legend>${title}</legend>${body}</fieldset>`;
}

export function lastSlotActiveFields(brief, plan, esc) {
  const story = brief.lastSlot?.story;
  if (!story || !['booked','selection','producing'].includes(story.status)) return '';
  let controls = '';
  if (story.status === 'booked') {
    const date = plan.lastSlot?.date || story.show.date;
    controls = field('date','已排練演目嘅場次',brief.weekProgram.filter(slot => slot.title === story.show.title).map(slot => {
      const busy = brief.liveUnavailable[slot.date] ?? [];
      const absent = [story.juniorId,story.incumbentId].filter(id => busy.includes(id)).map(id => castName(story,id));
      return [slot.date, [slot.date,slot.title,slot.time,absent.length ? absent.join('、')+'未能出席' : ''].filter(Boolean).join(' · ')];
    }),date,esc);
    if (story.nomination === 'trial') controls += field('action','提交出演名單前',[
      ['', '照原定點名，畀'+story.juniorName+'試位'], ['replace','交名單前改用原位，由'+story.incumbentName],
    ],plan.lastSlot?.action || '',esc);
  }
  if (story.status === 'selection') {
    const eligible = new Set(brief.lastSlot.incumbents.map(m => m.id));
    const options = [['', '留起張名單，下週再簽']];
    for (const [action,id,label] of [['select-incumbent',story.incumbentId,'留畀'+story.incumbentName],['select-junior',story.juniorId,'揀'+story.juniorName+'入選']]) {
      const available = eligible.has(id);
      options.push([action,label+(available ? '' : '（本週未能參與）'),!available]);
    }
    controls = replay('afterShow','重聽散場對白') + field('action','簽定單曲名單',options,plan.lastSlot?.action || '',esc);
  }
  return `<fieldset data-last-slot-editor class="v2-last-slot-fields"><legend>${title}</legend>
    <p>${esc(statusText(story))}</p>${controls}</fieldset>`;
}

export function lastSlotEpisode(report) {
  const phase = phaseForResult[report?.scene];
  if (!phase || !report.story) return null;
  const scenes = lastSlotScenes(report.story, phase);
  return scenes.length ? {scenes, week:scenes[0].chapterWeek ?? report.story.openingWeek} : null;
}

export function lastSlotReport(report, forecast, esc) {
  if (!report?.story) return '';
  const {story,scene} = report;
  const phase = phaseForResult[scene];
  let text;
  if (scene === 'opening') text = `《${story.singleTitle}》 · ${story.nomination === 'keep' ? '保留原位' : '點名試位'} · ${story.nomination === 'keep' ? story.incumbentName : story.juniorName}`;
  if (scene === 'aftershow') {
    const billed = story.nomination === 'keep' ? story.incumbentName : story.juniorName;
    const actual = castName(story, story.show.performerId);
    const performance = actual || (story.outcome === 'cancelled' ? '公演取消' : '點名成員未能出演該位');
    text = `${story.show.date}《${story.show.title}》 · 第 ${story.show.slot} 位 · 原定${billed} · ${forecast ? '預計' : '實際'} · ${performance}`;
  }
  if (scene === 'selection') text = `《${story.singleTitle}》 · ${castName(story,story.selectedId)}入選。`;
  if (scene === 'release') text = `《${story.release?.title ?? story.singleTitle}》${forecast ? '預計今週發行。' : '已經發行。'}`;
  if (scene === 'closed') text = story.closeReason === 'tenure' ? '任期完結，呢份單曲草案已收起。' : '草案嘅陣容已經湊唔齊，今次選拔收結。';
  if (!text) return '';
  return `<section data-last-slot-report class="v2-debut-card v2-last-slot-card"><h2>${forecast ? '選拔位預覽' : title}</h2><p>${esc(text)}</p>
    ${!forecast && phase ? replay(phase,'重播'+phaseLabels[phase]) : ''}</section>`;
}

export function lastSlotJournal(story, esc) {
  if (!story) return '';
  const phases = ['opening'];
  if (story.outcome) phases.push('afterShow');
  if (story.release) phases.push('release');
  if (story.status === 'closed' && !story.release) phases.push('closed');
  const nominee = story.nomination === 'keep' ? story.incumbentName : story.juniorName;
  return `<details class="v2-details" data-last-slot-journal><summary>${title} · ${esc(story.singleTitle)}</summary>
    <p>${esc(story.juniorName)} × ${esc(story.incumbentName)}</p>
    ${phases.map(phase => replay(phase, phase === 'closed' && story.closeReason === 'roster' ? '收起草案' : phaseLabels[phase])).join(' ')}
    <details><summary>查看走位紙紀錄</summary><p>原定 · ${esc(nominee)}</p>
    ${story.outcome ? '<p>'+esc(story.show.date)+'《'+esc(story.show.title)+'》 · '+(story.show.performerId ? '實際出演 · '+esc(castName(story,story.show.performerId)) : story.outcome === 'cancelled' ? '公演取消' : '點名成員未能出演該位')+'</p>' : ''}
    ${story.selectedId ? '<p>簽定選拔 · '+esc(castName(story,story.selectedId))+'</p>' : ''}
    ${story.release ? '<p>第 '+esc(story.release.week)+' 週 · 《'+esc(story.release.title)+'》發行</p>' : ''}</details></details>`;
}
