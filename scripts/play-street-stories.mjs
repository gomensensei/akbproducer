import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createAppRuntime} from '../app.js';
import {createFullWeekFacade} from '../engine/fullWeekFacade.js';
import {journalEnsembleStories} from '../engine/ensembleStories.js';

const output = new URL('../output/street-stories/',import.meta.url);
mkdirSync(output,{recursive:true});
const canonicalMembers = JSON.parse(readFileSync(new URL('../data/canonicalMembers.json',import.meta.url)));
const runtime = await createAppRuntime({stateOptions:{canonicalMembers,difficulty:'hardcore',seed:20261207}});
const opening = createFullWeekFacade(runtime);
await opening.setupProducer({name:'阿葵',playstyle:'stage'});
const title = '未凍嗰碗湯';

async function week(facade, route, stageDone) {
  const b = facade.getBriefing(), focus = b.focusMembers[0];
  const plan = {memberId:focus.id,activity:'light',support:'routine'};
  if (b.week === 22 && route !== 'home') {
    const cast = b.singleMembers.slice(0,8).map(m=>m.id);
    Object.assign(plan,{singleTitle:title,singleCast:cast,singleCenter:cast[0],startGoods:true,
      goodsMember:focus.id,goodsSample:route==='live'?'towel':'badge'});
  }
  if (route === 'live' && !stageDone && b.week > 28) {
    for (const day of b.liveDates) {
      const free = b.focusMembers.filter(m => !b.liveUnavailable[day].includes(m.id));
      if (free.length < 8 || day === b.weekDates.at(-1)) continue;
      Object.assign(plan,{liveDate:day,liveSize:8,liveCast:free.slice(0,8).map(m=>m.id),setlist:'散步\n安可：'+title});
      break;
    }
  }
  assert.ok(facade.previewPlan(plan).valid, 'W'+b.week+' '+route);
  return facade.resolveWeek(plan);
}
while (runtime.getState().meta.tick < 21) await week(opening);
const checkpoint = JSON.stringify(runtime.getState());
const transcript = ['# 一條街，三種散場','','每局由同一個第 21 週存檔開始。每組先讀阿霏同阿樺，跟住讀阿樺同阿黎。',''];
const answers = ['<details><summary>揭開三局實際安排</summary>',''];
for (const [i,route] of ['home','live','lesson'].entries()) {
  let r = await createAppRuntime({gameState:JSON.parse(checkpoint)});
  let facade = createFullWeekFacade(r), result, stageDone = false;
  while (r.getState().meta.tick < 48) {
    result = await week(facade,route,stageDone);
    const s = r.getState();
    if (s.records.liveHistory.some(show => show.setlist?.includes(title) && show.attendance>0 && ['held','partial'].includes(show.status))) stageDone=true;
    if (s.meta.tick===37) {
      r=await createAppRuntime({gameState:JSON.parse(JSON.stringify(s))});
      facade=createFullWeekFacade(r);
    }
  }
  const journal = journalEnsembleStories(r.getState().records.weeklyEpisodes);
  const piano = journal.find(s=>s.id==='street-piano').scenes;
  const sewing = journal.find(s=>s.id==='street-sewing').scenes;
  assert.deepEqual(piano.map(s=>s.chapterWeek),[14,28,43]);
  assert.deepEqual(sewing.map(s=>s.chapterWeek),[21,37,48]);
  assert.equal(piano[2].memory.ending,route);
  assert.equal(sewing[1].memory.kind,{home:'apron',live:'cloth',lesson:'pocket'}[route]);
  assert.ok(sewing[2].lines.at(-1).text.includes({home:'敲兩下',live:title,lesson:'摺凳'}[route]));
  const mark=['甲','乙','丙'][i];
  transcript.push('## '+mark,'');
  for (const scene of [piano[2],sewing[2]]) transcript.push(...scene.lines.flatMap(l=>['「'+l.text+'」','']),'---','');
  answers.push('**'+mark+'**　'+{home:'冇出新碟，亦冇開周邊。',live:'推出《'+title+'》同推巾，其後將單曲排入安可。',lesson:'推出《'+title+'》同襟章，之後冇喺自訂公演唱返呢首歌。'}[route],'');
  console.log(mark,route,piano[2].title,sewing[1].memory.kind);
  if (route==='live') writeFileSync(new URL('week-48.json.gz',output),gzipSync(JSON.stringify({state:r.getState(),result})));
}
writeFileSync(new URL('三局散場.md',output),transcript.concat(answers,'</details>','').join('\n'));
