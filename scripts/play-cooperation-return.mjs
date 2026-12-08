import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createAppRuntime} from '../app.js';
import {createFullWeekFacade} from '../engine/fullWeekFacade.js';
import {followCard} from '../ui/v2/pairFollow.js';

const file=name=>JSON.parse(gunzipSync(readFileSync(new URL('../output/follow40/'+name+'.gz',import.meta.url))));
const start=file('A39').state;
const cast=file('A40').state.schedules.calendar.find(e=>e.id.startsWith('v2_full_week_live_39')).requestedMemberIds;
const ids=['1','56'], title='Glory days';
const plans={stage:null,duet:'',first:ids[0],second:ids[1]};
const lines=[];
async function run(before,after){
  let runtime=await createAppRuntime({gameState:structuredClone(start)});
  let facade=createFullWeekFacade(runtime);
  let opening,ending;
  for(let tick=39;tick<=43;tick++){
    const brief=facade.getBriefing();
    const plan={activity:'light',memberId:'56',support:'full-rest'};
    if(tick===39 || tick===43){
      const on=tick===39 ? before : after;
      const day=tick===39 ? brief.weekProgram.find(d=>d.date==='2027-03-31') :
        brief.weekProgram.find(d=>ids.every(id=>!brief.liveUnavailable[d.date]?.includes(id)) && d.date!==brief.weekDates.at(-1));
      assert.ok(day);
      const available=brief.focusMembers.filter(m=>!brief.liveUnavailable[day.date]?.includes(m.id) && !ids.includes(m.id));
      Object.assign(plan,{liveDate:day.date,liveSize:8,liveCast:tick===39?cast:on==='apart'?[ids[1],...available.slice(0,7).map(m=>m.id)]:[...ids,...available.slice(0,6).map(m=>m.id)],
        setlist:title+'\nMC\n安可',restDay:brief.weekDates.find(d=>d!==day.date),
        parts:['stage','apart'].includes(on)?[]:[{step:1,title,pair:ids,lead:plans[on],duet:true}]});
    }
    const preview=facade.previewPlan(plan);
    assert.ok(preview.valid,preview.errors?.join(' '));
    const result=await facade.resolveWeek(plan);
    if(tick===39||tick===43){
      const scene=result.weeklyEpisode.scenes.find(s=>s.cooperation || tick===43 && after==='apart' && s.remote && s.key.startsWith('pair-curtain-'));
      assert.ok(scene,'expected both performers at tick '+tick);
      if(tick===39)opening=scene;else ending=scene;
    }
    if(tick===42){
      runtime=await createAppRuntime({gameState:JSON.parse(JSON.stringify(runtime.getState()))});
      facade=createFullWeekFacade(runtime);
      assert.match(followCard(runtime.getState(),String,true),/再合作之前/);
    }
  }
  if(after==='apart'){
    assert.equal(ending.remote,true);
    assert.deepEqual(ending.lines.map(l=>l.id),[ids[0],ids[1],ids[0],ids[1]]);
    assert.match(ending.lines[0].text,/利乃明.*我冇上台/);
    assert.match(ending.lines[1].text,/沙穂.*你帶我排《Glory days》個副歌.*上台一齊唱/);
  }
  else assert.equal(ending.cooperation.returned,true);
  assert.equal(ending.chapterWeek-opening.chapterWeek,4);
  assert.deepEqual(runtime.getState().records.weeklyEpisodes.at(-1).scenes.find(s=>s.key===ending.key).lines,ending.lines);
  lines.push({before,after,words:ending.lines.map(l=>l.text)});
}
for(const before of Object.keys(plans))await run(before,'second');
for(const after of ['stage','duet','first','apart'])await run('first',after);
assert.equal(new Set(lines.slice(0,4).map(r=>r.words[0])).size,4);
assert.equal(new Set(lines.filter(r=>r.before==='first').map(r=>r.words.slice(1).join(''))).size,5);
const out=new URL('../output/cooperation-return/',import.meta.url);
mkdirSync(out,{recursive:true});
writeFileSync(new URL('散場對照.json',out),JSON.stringify(lines,null,2));
const labels={stage:'普通同台',apart:'分開，得利乃明上台',duet:'淨合唱',first:'沙穂帶利乃明排，再合唱',second:'利乃明帶沙穂排，再合唱'};
const blind=['# 隔四週再合作','','八段都出自同一個第 40 週存檔分支。每段估兩件事：上一次點安排？四週後又點安排？先讀對白，最後先揭答案。'];
const order=[3,5,0,6,2,7,4,1];
for(const [i,index] of order.entries())blind.push('','## '+('甲乙丙丁戊己庚辛'[i]),'',...lines[index].words.map(t=>'「'+t+'」\n'));
blind.push('','<details><summary>揭開兩次安排</summary>','',...order.map((index,i)=>' - '+('甲乙丙丁戊己庚辛'[i])+'　'+labels[lines[index].before]+' → '+labels[lines[index].after]),'','</details>');
writeFileSync(new URL('淨睇散場對白.md',out),blind.join('\n'));
console.log('Eight same-save routes passed, including reload and diary.');
