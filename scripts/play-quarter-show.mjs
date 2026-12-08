import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createAppRuntime} from '../app.js';
import {createFullWeekFacade} from '../engine/fullWeekFacade.js';

const members=JSON.parse(readFileSync(new URL('../data/canonicalMembers.json',import.meta.url)));
const runtime=await createAppRuntime({stateOptions:{canonicalMembers:members,difficulty:'casual',seed:919}});
const planner=createFullWeekFacade(runtime);
await planner.setupProducer({name:'燈仔',playstyle:'stage'});
const base=b=>({memberId:b.focusMembers[0].id,activity:'light',support:'routine'});
async function settle(facade,plan){
  const preview=facade.previewPlan(plan);
  assert.ok(preview.valid,preview.errors?.join(' '));
  return facade.resolveWeek(plan);
}
let common,proof,release;
for (let week=1;week<=21;week++) {
  const b=planner.getBriefing(),p=base(b),project=b.quarter?.project;
  if (week===9) {
    const regular=b.focusMembers.filter(m=>Object.values(b.agenda[m.id]??{}).some(es=>es.some(e=>e.routine)));
    p.quarter={action:'start',lead:regular[0].id,partner:regular[1].id,title:'尾排留盞燈',song:'散場之前'};
  }
  if (week>=10 && week<=14 && !release && week!==11) {
    const s=b.weekProgram.find(s=>project.pair.some(id=>b.agenda[id]?.[s.date]?.some(e=>e.routine)));
    if (s) p.quarter={action:'rest',date:s.date};
  }
  if (week===11 || week===21) {
    const s=b.weekProgram.find(s=>s.date!==b.weekDates.at(-1) && b.focusMembers.filter(m=>!b.liveUnavailable[s.date].includes(m.id)).length>=8);
    const cast=b.focusMembers.filter(m=>!b.liveUnavailable[s.date].includes(m.id)).sort((x,y)=>
      Number(project.pair.includes(y.id))-Number(project.pair.includes(x.id)) || y.energy-x.energy).slice(0,8);
    Object.assign(p,{quarter:{action:week===11?'trial':'final',date:s.date},liveDate:s.date,liveSize:8,liveCast:cast.map(m=>m.id),
      setlist:week===11?'散場之前\nMC\n安可：閂燈':'閂燈\nMC\n安可：散場之前'});
  }
  const result=await settle(planner,p);
  const state=runtime.getState();
  if (p.quarter?.action==='rest') {
    const entry=state.records.quarterShows[0].entries.at(-1);
    if (entry.removed?.length) {
      const show=state.schedules.calendar.find(s=>s.dateKey===entry.date && s.subtype==='theater' && s.liveSettlement);
      assert.ok(show && project.pair.every(id=>!show.availableMemberIds.includes(id)));
      release={week,date:entry.date,removed:entry.removed};
    }
  }
  if (week===20) common=JSON.stringify({state,result});
  if (week===21) {
    proof=state.records.quarterShows[0];
    assert.equal(proof.status,'performed');
    const ticket=proof.entries.at(-1);
    assert.equal(ticket.label,'正式公演');
    assert.deepEqual(ticket.songs,['閂燈','散場之前']);
    const settled=state.records.liveHistory.find(s=>s.eventId===ticket.eventId);
    assert.deepEqual(ticket.cast,settled.performerIds);
    assert.equal(ticket.cast.length,settled.status==='partial' ? 7 : 8);
    assert.ok(ticket.attendance>0 && ticket.attendance<=250 && proof.curtain.lines.length>=2);
    assert.ok(result.weeklyEpisode.scenes.some(s=>s.key==='quarter-curtain'));
  }
}
assert.ok(release,'Expected a real released appearance');
const alternative=await createAppRuntime({gameState:JSON.parse(common).state});
const f=createFullWeekFacade(alternative);
await settle(f,base(f.getBriefing()));
const missed=alternative.getState().records.quarterShows[0];
assert.equal(missed.status,'closed');
assert.equal(missed.entries.at(-1).label,'檔期完結');
const output=new URL('../output/quarter-show/',import.meta.url);mkdirSync(output,{recursive:true});
writeFileSync(new URL('兩個收尾.json',output),JSON.stringify({release,performed:proof,missed},null,2));
if (process.argv[2]) writeFileSync(process.argv[2],common);
console.log('Same W20 checkpoint. W21 performance:',proof.entries.at(-1).text,'Other route:',missed.entries.at(-1).text);
