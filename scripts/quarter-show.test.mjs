import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createAppRuntime} from '../app.js';
import {createFullWeekFacade} from '../engine/fullWeekFacade.js';
import {quarterWindow,prepareQuarter,settleQuarter} from '../engine/quarterShow.js';

test('only an available thirteen-week window may open, and a final needs a real booking',()=>{
  for (const maxWeeks of [52,156]) {
    const s={meta:{tick:7,maxWeeks},records:{}};
    assert.equal(quarterWindow(s),null);
    s.meta.tick=maxWeeks-13;
    assert.ok(quarterWindow(s));
    s.meta.tick++;
    assert.equal(quarterWindow(s),null);
    s.records.quarterShows=[{start:10,deadline:22,status:'active'}];
    s.meta.tick=15;
    const choice={action:'final',date:'d'};
    assert.throws(()=>prepareQuarter(s,choice,[],[{date:'d'}]),/場次/);
    assert.throws(()=>prepareQuarter(s,choice,[{liveDate:'d',setlist:'歌'}],[{date:'d'}]),/第九週/);
    assert.equal(s.records.quarterShows[0].status,'active');
  }
});

test('an intact pair recalls the actual rehearsal opener on the revised final bill',()=>{
  const project={title:'回聲',song:'尾班車',names:['甲','乙'],pair:['a','b'],start:9,deadline:21,status:'active',entries:[
    {label:'試演',date:'上次',cast:['a','b'],songs:['尾班車']}]};
  const state={meta:{tick:20,date:'2026-11-10'},members:{byId:{}},records:{quarterShows:[project],liveHistory:[{
    eventId:'v2_full_week_live_19_今晚',performerIds:['a','b'],setlist:'借火\nMC\n安可：尾班車',attendance:235}]}};
  const result={recap:[]};
  settleQuarter(state,{action:'final',date:'今晚'},[],result);
  assert.deepEqual(result.quarterScene.lines.slice(1).map(l=>l.id),['a','b']);
  assert.match(result.quarterScene.lines[1].text,/由《尾班車》起.*《借火》/);
  assert.equal(project.entries.at(-1).attendance,235);
});

test('the MC pair can release a named routine show and choose the focus rest day before their premiere',async()=>{
  const canonicalMembers=JSON.parse(readFileSync(new URL('../data/canonicalMembers.json',import.meta.url)));
  const r=await createAppRuntime({stateOptions:{canonicalMembers,difficulty:'hardcore',seed:919}});
  const f=createFullWeekFacade(r);await f.setupProducer({name:'試演',playstyle:'stage'});
  const b=f.getBriefing(), junior=b.mcDebut.trainees[0],mentor=b.mcDebut.mentors[0];
  const start={memberId:junior.id,activity:'light',support:'routine',mcDebut:{action:'start',trainee:junior.id,mentor:mentor.id,week:8}};
  assert.ok(f.previewPlan(start).valid);await f.resolveWeek(start);
  const next=f.getBriefing();
  const day=next.weekProgram.find(s=>[junior,mentor].some(p=>next.agenda[p.id]?.[s.date]?.some(e=>e.routine))).date;
  const freeDay=next.weekDates.find(d=>!next.agenda[junior.id]?.[d]?.length);
  const p={memberId:junior.id,activity:'light',support:'full-rest',restDay:freeDay,debutRestDate:day};
  const preview=f.previewPlan(p);assert.ok(preview.valid,preview.errors?.join(' '));
  const result=await f.resolveWeek(p);
  const receipt=result.recap.find(x=>x.activity==='首演前減場');
  assert.equal(receipt.label,day);assert.match(receipt.text,/已讓出/);
  const actual=r.getState().schedules.calendar.find(s=>s.dateKey===day && s.liveSettlement);
  assert.ok(actual && !actual.availableMemberIds.includes(junior.id) && !actual.availableMemberIds.includes(mentor.id));
  assert.ok(freeDay && preview.summary.includes(freeDay));
});

test('a cancelled final gives no stage credit and the project can retry until the deadline',()=>{
  const project={title:'雨',names:['甲','乙'],pair:['a','b'],start:9,deadline:21,status:'active',entries:[]};
  const state={meta:{tick:20},members:{byId:{}},records:{quarterShows:[project],liveHistory:[]}};
  for (const week of [20,21]) {
    state.meta.tick=week;
    state.records.liveHistory.push({eventId:'v2_full_week_live_'+(week-1)+'_今晚',status:'cancelled',performerIds:[],attendance:0});
    const report={recap:[]};
    settleQuarter(state,{action:'final',date:'今晚'},[],report);
    assert.equal(project.status,week===20 ? 'active' : 'closed');
    assert.equal(report.quarterScene,undefined);
  }
  assert.deepEqual(project.entries.map(e=>e.label),['取消場次','取消場次','檔期完結']);
});
