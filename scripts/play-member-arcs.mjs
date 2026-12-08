import assert from 'node:assert/strict';
import {createHash,randomInt} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createAppRuntime} from '../app.js';
import {createFullWeekFacade} from '../engine/fullWeekFacade.js';
import {journalEnsembleStories} from '../engine/ensembleStories.js';
import {pairSongPlacement} from '../engine/storyWeeks.js';
import {memberArcs,memberArcDates} from '../engine/memberArcs.js';

const folder=new URL('../output/member-arcs/',import.meta.url);
mkdirSync(folder,{recursive:true});
const file=name=>new URL(name,folder);
const mode=process.argv[2];
const routes={
  base:{cast:['1','3'],place:'opening',jobs:['5'],expected:[0,0,0]},
  selection:{cast:['3'],place:'opening',jobs:['5'],expected:[2,0,0]},
  order:{cast:['1','3'],place:'encore',jobs:['5'],expected:[0,2,0]},
  work:{cast:['1','3'],place:'opening',jobs:['1'],expected:[0,0,1]},
  mixed:{cast:['1'],place:'middle',jobs:['5','1'],expected:[1,1,2]},
};
const axes=['選拔','曲順','工作'];
if (mode==='revise') {
  const original=readFileSync(file('初稿/盲讀題.md'),'utf8').split(/\n\n(?=\d+\. )/);
  const key=JSON.parse(readFileSync(file('初稿/核對.json')));
  const questions=key.map((k,i)=>{
    const axis=axes.indexOf(k.axis);
    const {finals}=JSON.parse(readFileSync(file(k.route+'.json')));
    const scene=finals[axis];
    const header=original[i+1].split('\n')[0];
    return header+'\n\n'+scene.lines.map(l=>(l.id===scene.memory.pair[0].id?'甲':'乙')+'：「'+l.text+'」').join('\n');
  });
  writeFileSync(file('盲讀題.md'),[original[0],...questions].join('\n\n'));
  writeFileSync(file('blind-prompt.txt'),'以下係獨立粵語對話理解題。根據每題兩人說話揀選答案。只輸出每題題號同一個英文字母，例如 1:A。\n'+questions.join('\n\n'));
  process.exit(0);
}
if (mode==='score') {
  const key=JSON.parse(readFileSync(file('核對.json')));
  const response=readFileSync(file('reader.txt'),'utf8');
  const choices=new Map([...response.matchAll(/^\s*(\d+)\s*[:：]\s*([ABCD])\s*$/gm)].map(m=>[Number(m[1]),m[2]]));
  assert.equal(choices.size,key.length,'Missing blind answer');
  const lines=['# 匿名散場對白盲讀結果','','本機 Qwen3.8-27B 收到打亂次序嘅對白、甲乙標記同每題四個選項。題目按選拔、曲順、工作來問；評分時先讀答案檔。','',
    '| 題目 | 安排 | 讀者答案 | 正解 |','|---|---|---|---|'];
  for (const q of key) lines.push('| '+[q.n,q.axis,choices.get(q.n),q.answer].join(' | ')+' |');
  for (const axis of axes) {
    const rows=key.filter(q=>q.axis===axis),correct=rows.filter(q=>choices.get(q.n)===q.answer).length;
    console.log(axis,correct+'/'+rows.length);
    lines.push('','**'+axis+'**　'+correct+' / '+rows.length);
  }
  writeFileSync(file('盲讀結果.md'),lines.join('\n')+'\n');
  process.exit(0);
}
if (mode==='blind' || mode==='index') {
  const roster=JSON.parse(gunzipSync(readFileSync(file('week15.gz')))).members.byId;
  const name=id=>roster[id].profile.name_zh_hk || roster[id].profile.name_ja;
  const index=['# 成員長線手帳','','每條由左邊嘅成員做主角。週數依次係初次約定、再排練同散場。','',
    '| 主角 | 拍檔 | 故事 | 主要安排 | 巨蛋週數 | 休閒週數 |','|---|---|---|---|---|---|'];
  memberArcs.forEach((a,i)=>index.push('| '+[name(a.lead),name(a.partner),a.title,{selection:'單曲選拔',song:'共同公演曲順',work:'個人節目'}[a.axis],
    memberArcDates(i,52).join('、'),memberArcDates(i,156).join('、')].join(' | ')+' |'));
  writeFileSync(file('成員長線手帳.md'),index.join('\n')+'\n');
  if (mode==='index') process.exit(0);
  const tasks=[];
  for (const r of Object.keys(routes)) {
    const result=JSON.parse(readFileSync(file(r+'.json')));
    for (const [i,scene] of result.finals.entries()) tasks.push({r,i,route:scene.memory.route,
      words:scene.lines.map(l=>(l.id===scene.memory.pair[0].id?'甲':'乙')+'：「'+l.text+'」').join('\n')});
  }
  for (let i=tasks.length-1;i>0;i--) {const j=randomInt(i+1);[tasks[i],tasks[j]]=[tasks[j],tasks[i]];}
  const options=[
    ['兩人都入選','只得甲入選','只得乙入選','兩人都冇入選'],
    ['呢首排開場','排正場中段','排安可','呢首冇喺共同公演出現'],
    ['只有甲自己錄節目','只有乙自己錄','兩個各自錄過','兩個都冇'],
  ];
  const questions=tasks.map((t,n)=>{
    const offset=randomInt(4);
    t.answer='ABCD'[(t.route-offset+4)%4];
    const menu=Array.from('ABCD',(key,i)=>key+' '+options[t.i][(i+offset)%4]);
    return (n+1)+'. '+axes[t.i]+'（'+menu.join('，')+'）\n\n'+t.words;
  });
  writeFileSync(file('盲讀題.md'),'# 散場之後\n\n每題獨立。甲係嗰條故事嘅主角，乙係拍檔。淨聽佢哋講嘅話，揀一個安排。\n\n'+questions.join('\n\n'));
  writeFileSync(file('blind-prompt.txt'),'以下係獨立粵語對話理解題。根據每題兩人說話揀選答案。只輸出每題題號同一個英文字母，例如 1:A。\n'+questions.join('\n\n'));
  writeFileSync(file('核對.json'),JSON.stringify(tasks.map((t,n)=>({n:n+1,axis:axes[t.i],answer:t.answer,route:t.r})),null,2));
  process.exit(0);
}
const base=b=>({memberId:b.focusMembers[0].id,activity:'light',support:'routine'});
if (mode==='prepare' || mode==='long') {
  const canonicalMembers=JSON.parse(readFileSync(new URL('../data/canonicalMembers.json',import.meta.url)));
  const r=await createAppRuntime({stateOptions:{canonicalMembers,difficulty:mode==='long'?'casual':'hardcore',seed:20261208}});
  const f=createFullWeekFacade(r);
  await f.setupProducer({name:'葵',playstyle:'stage'});
  while (r.getState().meta.tick<(mode==='long'?156:15)) {
    const p=base(f.getBriefing());
    assert.ok(f.previewPlan(p).valid);
    await f.resolveWeek(p);
  }
  if (mode==='long') {
    const journal=journalEnsembleStories(r.getState().records.weeklyEpisodes).filter(s=>s.id.startsWith('member-arc-'));
    writeFileSync(file('long.json'),JSON.stringify(journal.map(s=>({title:s.title,weeks:s.scenes.map(c=>c.chapterWeek)})),null,2));
    console.log('156 weeks',journal.length,'stories',journal.flatMap(s=>s.scenes).length,'chapters');
  } else writeFileSync(file('week15.gz'),gzipSync(JSON.stringify(r.getState())));
  process.exit(0);
}
const policy=routes[mode];
assert.ok(policy,'Unknown route');
const checkpoint=gunzipSync(readFileSync(file('week15.gz')));
let r=await createAppRuntime({gameState:JSON.parse(checkpoint)});
let f=createFullWeekFacade(r);
const title='一口氣行到門口';
const pair=[{id:'3'},{id:'5'}];
const setlist={opening:title+'\nMC\n安可：夜行',encore:'夜行\nMC\n安可：'+title,middle:'夜行\n'+title+'\n安可：放晴'};
while (r.getState().meta.tick<(mode==='base'?52:36)) {
  const s=r.getState(), b=f.getBriefing(), p=base(b);
  if (b.week===16) {
    const others=b.singleMembers.map(m=>m.id).filter(id=>!['1','3'].includes(id));
    const cast=[...policy.cast,...others].slice(0,8);
    Object.assign(p,{singleTitle:title,singleCast:cast,singleCenter:cast[0]});
  }
  const release=s.records.singleHistory.findLast(d=>d.title===title);
  if (release && pairSongPlacement(s,release,pair,15)!==policy.place && b.week<35) {
    for (const day of b.liveDates) {
      const free=b.focusMembers.map(m=>m.id).filter(id=>!b.liveUnavailable[day].includes(id));
      if (day===b.weekDates.at(-1) || free.length<8 || !pair.every(m=>free.includes(m.id))) continue;
      Object.assign(p,{liveDate:day,liveSize:8,liveCast:['3','5',...free.filter(id=>!['3','5'].includes(id))].slice(0,8),setlist:setlist[policy.place]});
      break;
    }
  }
  if (b.week>=17 && b.week<35 && !p.liveDate) {
    const pending=policy.jobs.find(id=>!s.records.jobHistory.some(j=>j.tick>=15 && j.eventId?.startsWith('v2_full_week_content_') && j.status==='completed' && j.memberIds.includes(id)));
    if (pending) Object.assign(p,{memberId:pending,content:'YouTube'});
  }
  assert.ok(f.previewPlan(p).valid,'Invalid W'+b.week);
  const result=await f.resolveWeek(p);
  if (mode==='base' && b.week===36) writeFileSync(file('ui-week36.gz'),gzipSync(JSON.stringify({state:r.getState(),result})));
  if (b.week===25) {r=await createAppRuntime({gameState:JSON.parse(JSON.stringify(r.getState()))});f=createFullWeekFacade(r);}
}
const journal=journalEnsembleStories(r.getState().records.weeklyEpisodes).filter(s=>s.id.startsWith('member-arc-'));
const finals=['1','3','5'].map(id=>journal.find(s=>s.id==='member-arc-'+id).scenes.at(-1));
assert.deepEqual(finals.map(scene=>scene.memory.route),policy.expected,mode);
if (mode==='base') assert.equal(journal.filter(s=>s.scenes.length===3).length,30);
writeFileSync(file(mode+'.json'),JSON.stringify({hash:createHash('sha256').update(checkpoint).digest('hex'),finals,chapters:journal.map(s=>[s.title,s.scenes.length])},null,2));
console.log(mode,policy.expected,'journal',journal.length);
