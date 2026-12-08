import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createAppRuntime} from '../app.js';
import {createFullWeekFacade} from '../engine/fullWeekFacade.js';

const output = new URL('../output/peer-notebook/',import.meta.url);
const canonicalMembers = JSON.parse(readFileSync(new URL('../data/canonicalMembers.json',import.meta.url)));
async function settle(f,plan) {
  const preview = f.previewPlan(plan);
  assert.ok(preview.valid,preview.errors?.join(' '));
  if (plan.peerReply) assert.ok(preview.outcomes.some(line => line.includes('原聲') || line.includes('影印')));
  return f.resolveWeek(plan);
}
const base = brief => ({memberId:brief.focusMembers[0].id,activity:'light',support:'routine'});
async function opening() {
  const r = await createAppRuntime({stateOptions:{canonicalMembers,difficulty:'casual',seed:20261206}});
  const f = createFullWeekFacade(r);
  await f.setupProducer({name:'阿澄',playstyle:'stage'});
  while (r.getState().meta.tick < 50) await settle(f,base(f.getBriefing()));
  return JSON.stringify(r.getState());
}
function booking(b,ids) {
  for (const day of b.liveDates) {
    const free = b.focusMembers.filter(p => !b.liveUnavailable[day].includes(p.id));
    if (day === b.weekDates.at(-1) || free.length < 8 || !ids.every(id => free.some(p => p.id === id))) continue;
    return {liveDate:day,liveSize:8,liveCast:[...ids,...free.filter(p=>!ids.includes(p.id)).slice(0,6).map(p=>p.id)],setlist:'落燈之前\nMC\n安可：返屋企'};
  }
}
mkdirSync(output,{recursive:true});
function writeBlindRead() {
  const keys=['voice','crew','quiet','private','mixed'];
  const labels=['甲','乙','丙','丁','戊'];
  const lines=['# 第 76 週再會','','同一個第 50 週存檔分五次玩。收起名單同選項，淨睇佢哋見返面嗰日講咩，你估唔估到佢哋一齊做過乜、又有啲乜留返畀自己？',''];
  const answers=['<details>','<summary>揭開五局嘅安排同中段劇情</summary>',''];
  for (const [i,key] of keys.entries()) {
    const {scenes,book,curtain}=JSON.parse(readFileSync(new URL(key+'.json',output)));
    lines.push('## '+labels[i],'',...scenes.at(-1).lines.flatMap(l=>['「'+l.text+'」','']));
    const weeks=Object.values(book.weeks);
    const counts=[weeks.filter(w=>w.stage).length,weeks.filter(w=>w.rest||w.release).length,weeks.filter(w=>w.mic).length];
    const choice={crew:'畀阿甘抄入拍提示',private:'排練簿唔影印',voice:'另錄收機後嗰句'}[book.reply?.choice];
    answers.push('### '+labels[i],'','同台 '+counts[0]+' 週，留空檔 '+counts[1]+' 週，個人拍攝 '+counts[2]+' 週。'+
      (choice ? '第 '+book.reply.week+' 週回覆，'+choice+'。' : '一直留白。'),'');
    if (curtain) answers.push('季度正式場 · '+curtain.lines.at(-1).text,'');
    for (const scene of scenes.filter(s=>s.ensemble.interlude)) {
      answers.push('**第 '+scene.chapterWeek+' 週 · '+scene.title+'**','',...scene.lines.flatMap(l=>[l.name+'　'+l.text,'']));
    }
  }
  writeFileSync(new URL('再會盲讀.md',output),lines.concat(answers,'</details>','').join('\n'));
}
if (process.argv[2] === '--read') {
  writeBlindRead();
  process.exit(0);
}
const checkpoint = process.argv[2] && process.argv[2] !== '--prepare' ? gunzipSync(readFileSync(process.argv[2])).toString() : await opening();
if (process.argv[2] === '--prepare') {
  writeFileSync(new URL('week-50.json.gz',output),gzipSync(checkpoint));
  process.exit(0);
}
const routes = process.argv.slice(3);
for (const route of routes.length ? routes : ['crew','private','voice','quiet','mixed']) {
  let runtime = await createAppRuntime({gameState:JSON.parse(checkpoint)});
  let f = createFullWeekFacade(runtime);
  const ids = f.getBriefing().peerNotebook.pair.map(p=>p.id);
  assert.equal(runtime.getState().meta.tick,50);
  for (let week=51;week<=76;week++) {
    const b=f.getBriefing(), plan=base(b), book=b.peerNotebook;
    if (week === 52 && route !== 'quiet') {
      const eligible = b.singleMembers.map(p => p.id);
      assert.ok(ids.every(id => eligible.includes(id)));
      Object.assign(plan,{singleTitle:'遲半拍嘅信',singleCenter:ids[route === 'voice' ? 0 : 1],
        singleCast:[...ids,...eligible.filter(id=>!ids.includes(id)).slice(0,6)]});
    }
    if (['crew','private','mixed'].includes(route)) {
      if (week === 57) plan.quarter={action:'start',title:'窗邊留盞燈',song:'落燈之前',lead:ids[0],partner:ids[1]};
      if (book && (route !== 'mixed' || book.mic && book.space) && (book.shared < 2 || (week>=65 && week<=69 && b.quarter?.project))) {
        const bill=booking(b,ids);
        if (bill) {
          Object.assign(plan,bill);
          if (week>=65 && b.quarter?.project) plan.quarter={action:'final',date:bill.liveDate};
        }
      }
    }
    if (['voice','mixed'].includes(route) && book && book.mic < 1 && week<62 && !plan.liveDate) Object.assign(plan,{memberId:ids[1],content:'YouTube'});
    if (['voice','private','mixed'].includes(route) && book && !book.space && !plan.content && !plan.liveDate) {
      const day=b.weekDates.find(d => !b.agenda[ids[1]]?.[d]?.length);
      if (day) Object.assign(plan,{memberId:ids[1],restDay:day,support:'full-rest'});
    }
    if (week === 63 && !['quiet','mixed'].includes(route)) plan.peerReply=route;
    if (week === 72 && route === 'mixed') {
      assert.ok(book.canShare && book.canRecord && book.space,JSON.stringify(book));
      plan.peerReply='voice';
    }
    const report=await settle(f,plan);
    if (route === 'crew' && [62,76].includes(week)) {
      writeFileSync(new URL('ui-week-'+week+'.json.gz',output),gzipSync(JSON.stringify({state:runtime.getState(),result:report})));
    }
    if (week === 65) {
      runtime=await createAppRuntime({gameState:JSON.parse(JSON.stringify(runtime.getState()))});
      f=createFullWeekFacade(runtime);
    }
  }
  const state=runtime.getState(),book=state.records.peerNotebook;
  const scenes=state.records.weeklyEpisodes.flatMap(e=>e.scenes).filter(s=>s.ensemble?.id==='center-peers' && s.chapterWeek>=50);
  assert.deepEqual(scenes.map(s=>s.chapterWeek),[50,55,62,66,70,76]);
  const reply = route === 'mixed' ? 'voice' : route;
  assert.equal(book.reply?.choice,reply==='quiet'?undefined:reply);
  if (route === 'mixed') {
    assert.equal(book.reply.week,72);
    assert.ok(scenes.find(s=>s.chapterWeek===70).lines.some(l=>l.text.includes('仲係空嘅')));
  }
  const curtain=state.records.quarterShows?.find(p=>p.title==='窗邊留盞燈')?.curtain;
  if (['crew','private','mixed'].includes(route)) {
    assert.ok(curtain);
    assert.equal(curtain.lines.some(l=>l.name==='舞台監督阿甘'),route==='crew');
  }
  if (route !== 'quiet') assert.equal(scenes.at(-1).memory.release.centerId,ids[route === 'voice' ? 0 : 1]);
  const lines=scenes.at(-1).lines.map(l=>l.text);
  for (const [choice,word] of Object.entries({crew:'阿甘張紙',voice:'巴士響鐘',private:'唔影印',quiet:'冇覆嗰格'})) {
    assert.equal(lines.some(line=>line.includes(word)),choice===reply);
  }
  const evidence={route,book,scenes,curtain};
  writeFileSync(new URL(route+'.json',output),JSON.stringify(evidence,null,2)+'\n');
  console.log(route,scenes.map(s=>s.chapterWeek).join('/'),lines[0]);
}

if (!routes.length) writeBlindRead();
