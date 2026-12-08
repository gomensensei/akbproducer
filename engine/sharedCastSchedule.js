const targetGroups=new Set(['Team 8','八隊','16期生','19期生','20期生','21期生','22期生']);
function eligible(member) {
  const p=member?.profile;
  return p && (targetGroups.has(p.generationGroup ?? p.generation) || p.generation==='ドラフト2期生');
}

function add(map,id,n=1) {
  map.set(id,(map.get(id) ?? 0)+n);
}

export function nextPinnedOpening(term,week,last) {
  if(![52,156].includes(term) || (last && last.sharedSchedule.part<3)) return;
  const due=Math.max(week,last ? last.chapterWeek+(term===52?3:5) : week);
  if(due+2<=term) return due;
}

export function sharedCastChapters(state,archive,draft,currentScenes,makeScene) {
  const {tick:week,maxWeeks:term}=state.meta;
  if (![52,156].includes(term)) return [];
  const active=new Set(state.members.allIds);
  const pool=[...active].filter(id=>eligible(state.members.byId[id]));
  const counts=new Map(),cycles=new Map(),latest=new Map(),history=[];
  const scan=scene=>{
    for(const id of new Set(scene.lines.map(l=>l.id))) if(active.has(id)) add(counts,id);
    const rec=scene.sharedSchedule;
    if(!rec) return;
    history.push(scene);
    latest.set(rec.threadId,scene);
    if(rec.part===1) add(cycles,rec.leadId);
  };
  for(const episode of archive) for(const scene of episode.scenes) scan(scene);
  currentScenes.forEach(scan);
  const added=[],busy=new Set(),thisWeek=new Set();
  const gap=term===52?3:5;
  function emit(rec,previous) {
    const nextWeek=rec.part===3?undefined:week+rec.gap;
    const scene=makeScene(state,archive,draft,rec.leadId,rec.partnerId,{
      ...rec,previous,nextWeek,ended:rec.part===3,history
    });
    if(!scene) return;
    scene.sharedSchedule={...rec,nextWeek};
    added.push(scene);
    history.push(scene);
    thisWeek.add(rec.leadId);
    thisWeek.add(rec.partnerId);
    return scene;
  }

  // Reserve the remaining appearances as soon as an arc starts. This keeps a
  // guest slot from being promised to three different stories in the same week.
  const availablePair=rec=>active.has(rec.leadId) && active.has(rec.partnerId);
  const pins=draft.state.records?.pairFollow?.pair?.map(p=>p.id);
  const pinned=pins?.length===2 && pins[0]!==pins[1] && pins.every(id=>active.has(id));
  let lastPinned;
  for(const scene of latest.values()) {
    const rec=scene.sharedSchedule;
    if(!availablePair(rec)) continue;
    if(pinned && rec.leadId===pins[0] && rec.partnerId===pins[1] &&
       (!lastPinned || scene.chapterWeek>lastPinned.chapterWeek)) lastPinned=scene;
    if(rec.part>=3) continue;
    for(const id of [rec.leadId,rec.partnerId]) {
      add(counts,id,3-rec.part);
      busy.add(id);
    }
    if(week>=rec.nextWeek) emit({...rec,part:rec.part+1},scene);
  }
  function start(leadId,partnerId,interval) {
    const cycle=cycles.get(leadId) ?? 0;
    const rec={leadId,partnerId,cycle,part:1,gap:interval,threadId:'cast-thread-'+leadId+'-'+cycle};
    if(!emit(rec)) return;
    for(const id of [leadId,partnerId]) {
      add(counts,id,3);
      busy.add(id);
    }
    add(cycles,leadId);
  }
  if(pinned && nextPinnedOpening(term,week,lastPinned)===week) {
    const interval=Math.min(gap,Math.floor((term-week)/2));
    if(interval>=1) start(pins[0],pins[1],interval);
  }
  if(week+2*gap>term) return added;

  // Spread appearances through the career. Committed returns fill the final
  // few weeks; resuming an old save never creates a backlog of opening scenes.
  const target=(term===52?24:22)*Math.min(1,week/(term-2*gap));
  const balance=id=>target-(counts.get(id) ?? 0);
  const seed=state.meta.seed ?? 0;
  const order=new Map(pool.map((id,i)=>[id,(i+week+Math.abs(seed))%pool.length]));
  const latestShow=state.records.liveHistory?.findLast(s=>s.tick>=week-4 &&
    ['partial','held'].includes(s.status) && s.eventId?.startsWith('v2_full_week_live_'));
  const release=state.records.singleHistory?.findLast(s=>s.settledAtTick>=week-4 && s.id?.startsWith('v2_full_week_single_'));
  const together=(a,b)=>[latestShow?.performerIds,release?.senbatsuIds].some(ids=>ids?.includes(a) && ids.includes(b));
  // A lead needs at least one complete story, including members who already
  // appear frequently in other scenes. Finish the current pair before recasting.
  const ongoing=[...latest.values()].filter(s=>s.sharedSchedule.part<3 && availablePair(s.sharedSchedule));
  if(added.length || ongoing.length>=2 || (week+(seed>>>0))%4!==0) return added;
  {
    const free=pool.filter(id=>!busy.has(id) && !thisWeek.has(id));
    if(free.length<2) return added;
    const rank=(a,b)=>Number(b===draft.plan?.memberId)-Number(a===draft.plan?.memberId) || balance(b)-balance(a) || order.get(a)-order.get(b);
    const leads=free.filter(id=>!cycles.has(id) || balance(id)>0)
      .sort((a,b)=>Number(cycles.has(a))-Number(cycles.has(b)) || rank(a,b));
    const lead=leads[0];
    if(!lead) return added;
    const partners=free.filter(id=>id!==lead);
    const pairs=history.filter(s=>s.sharedSchedule?.part===1 &&
      [s.sharedSchedule.leadId,s.sharedSchedule.partnerId].includes(lead));
    const pairScore=id=>balance(id)+(together(lead,id)?3:0)-
      3*pairs.filter(s=>[s.sharedSchedule.leadId,s.sharedSchedule.partnerId].includes(id)).length;
    partners.sort((a,b)=>pairScore(b)-pairScore(a) || order.get(a)-order.get(b));
    start(lead,partners[0],gap);
  }
  return added;
}
