export function castReadiness(brief,pair,esc) {
  if (!brief.readiness || !pair?.length) return '';
  return pair.map(id=>{
    const m=brief.readiness[id];
    if (!m) return '<p>已離開現役名單</p>';
    const days=Object.entries(brief.agenda?.[id]??{}).filter(([date])=>brief.weekDates.includes(date));
    return '<p><strong>'+esc(m.name)+'</strong> · 體力 '+m.stamina+' / 100 · '+esc(m.reasons.join('、')||'目前可演出')+'</p>'+
      '<small>'+esc(days.map(([date,events])=>date+' '+events.map(e=>e.title).join('、')).join(' ／ ')||'今週未見已排行程')+'</small>';
  }).join('');
}

export function quarterCard(q,esc) {
  if (!q) return '';
  const p=q.project;
  const next=p && (q.week>=p.start+8 ? '今週可以選正式場日期。' : p.entries.some(e=>e.label==='試演') ?
    '手帳已記低試演曲序；可以再排或讓班底休息。' : '可以先用一場試演聽吓首歌，再改曲序。');
  return '<section class="v2-debut-card"><h2>季度公演</h2><p>'+ (p ? '《'+esc(p.title)+'》 · '+esc(p.names.join(' × '))+' · 第 '+p.deadline+' 週收結。'+next :
    '用十三週帶自己嘅班底，由第一張海報走到正式開場。')+'</p><button type="button" data-v2-action="plan-quarter" class="v2-text-button">'+(p?'安排本週進度':'籌備自己嘅公演')+'</button></section>';
}

export function quarterEditor(brief,choice={},esc) {
  const q=brief.quarter;
  if (!q) return '';
  const p=q.project, a=choice.action??'';
  const select=(key,label,list)=>'<label class="v2-field">'+label+'<select data-quarter="'+key+'">'+list.map(([value,text])=>
    '<option value="'+esc(value)+'" '+(choice[key]===value?'selected':'')+'>'+esc(text)+'</option>').join('')+'</select></label>';
  const pair=p?.pair??[choice.lead,choice.partner].filter(Boolean);
  const actions=p?[['','維持原定安排'],['trial','排一場試演'],['rest','讓出一場例行公演'],...(q.week>=p.start+8?[['final','安排正式公演']]:[])]:
    [['','暫不開展'],['start','開展十三週公演']];
  const names=[['','請選擇'],...brief.focusMembers.map(m=>[m.id,m.name])];
  let fields=select('action','本週季度安排',actions);
  if (a==='start') fields+=['title','song'].map((k,i)=>'<label class="v2-field">'+['公演名','主題曲'][i]+'<input data-quarter="'+k+'" maxlength="'+(i?60:40)+'" value="'+esc(choice[k]??'')+'"></label>').join('')+
    select('lead','第一位班底',names)+select('partner','第二位班底',names);
  if (p) fields+='<p>第 '+p.start+'–'+p.deadline+' 週 · 《'+esc(p.song)+'》 · 第 '+(p.start+8)+' 週起可正式演出。</p>'+castReadiness(brief,pair,esc);
  if (p && a) {
    fields+=select('date','揀場次',[['','請選擇'],...brief.weekProgram.map(s=>{
      const issues=pair.map((id,i)=>brief.liveUnavailable[s.date]?.includes(id)?p.names[i]+'行程或狀態受限':'').filter(Boolean);
      const booked=pair.filter(id=>brief.agenda[id]?.[s.date]?.some(e=>e.routine)).map(id=>p.names[pair.indexOf(id)]);
      return [s.date,s.date+' · '+s.title+(a==='rest'?' · 原排班底：'+(booked.join('、')||'無'):issues.length?' · '+issues.join('、'):'')];
    })]);
    if (a==='trial'||a==='final') fields+='<button type="button" class="v2-secondary-button" data-v2-action="quarter-book">帶入八人陣容及曲序，繼續編輯</button>';
    else fields+='<small>只調走選定日期嘅例行演出。預覽會列出實際讓位成員，其餘行程照常。</small>';
  }
  return '<details class="v2-details" data-quarter-editor '+(a?'open':'')+'><summary>季度公演'+(p?' · '+esc(p.title):'')+'</summary>'+fields+'</details>';
}

export function quarterJournal(projects,esc) {
  if (!projects?.length) return '';
  return '<details class="v2-details"><summary>季度公演手帳</summary>'+[...projects].reverse().map(p=>
    '<article><h3>'+esc(p.title)+'</h3><p>'+esc(p.names.join(' × '))+' · '+esc(p.song)+'</p>'+p.entries.map(e=>
      '<p><strong>第 '+e.week+' 週 · '+esc(e.label)+'</strong><br>'+esc(e.text)+(e.castNames ? '<br>出演：'+esc(e.castNames.join('、')):'')+'</p>').join('')+
    (p.curtain?'<button class="v2-secondary-button" data-v2-action="quarter-replay" data-start="'+p.start+'">重睇散場對白</button>':'')+'</article>').join('')+'</details>';
}
