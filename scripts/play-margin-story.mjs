import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createAppRuntime} from '../app.js';
import {createFullWeekFacade} from '../engine/fullWeekFacade.js';

const [term,mode]=process.argv.slice(2);
const route=mode==='postcard-ui' || mode==='mic-only' ? 'change' : mode==='song-only' ? 'keep' : mode;
const repeatSong=mode==='song-only' || (route==='change' && mode!=='mic-only');
const folder=new URL('../output/lunch-margin/',import.meta.url);
mkdirSync(folder,{recursive:true});
if (term==='read') {
  const lines=['# 飯盒稿同明信片 · 散場盲讀','','甲、乙、戊、己由同一個 52 週任期存檔分出，丙、丁由同一個 156 週任期存檔分出。每局都發行同名單曲。每組先讀兩位成員，跟住讀兩姊妹。估吓份稿點處理，首歌後來有冇再唱。',''];
  const answers=['<details>','<summary>揭開週數同實際安排</summary>',''];
  for (const [i,[length,kind]] of [['52','keep'],['52','change'],['156','change'],['156','keep'],['52','mic-only'],['52','song-only']].entries()) {
    const {scenes,fans,choices,postcard}=JSON.parse(readFileSync(new URL(length+'-'+kind+'.json',folder)));
    const mark=['甲','乙','丙','丁','戊','己'][i];
    lines.push('## '+mark,'');
    for (const scene of [scenes.at(-1),fans.at(-1)]) {
      lines.push(...scene.lines.flatMap(l=>['「'+l.text+'」','']),'---','');
    }
    const label={mic:'另錄個人口述',post:'寄畀本人慢慢改',keep:'原稿封好',pair:'合讀'};
    const picked=Object.values(choices).map(c=>'第 '+c.week+' 週'+label[c.kind]);
    const rows=Object.values(postcard.appearances);
    answers.push('**'+mark+'**　'+picked.join('，')+'。'+(rows.length?'《'+postcard.song+'》喺第 '+rows.map(r=>r.week).join('、')+' 週再出現。':'姊妹冇為重唱加上一筆。'),'',
      '飯盒稿喺第 '+scenes.map(x=>x.chapterWeek).join('、')+' 週登場，明信片喺第 '+fans.map(x=>x.chapterWeek).join('、')+' 週。','');
  }
  writeFileSync(new URL('散場盲讀.md',folder),lines.concat(answers,'</details>','').join('\n'));
  process.exit(0);
}
assert.ok(['52','156'].includes(term) && ['prepare','change','keep','duet'].includes(route));
const start=new URL('week-9-'+term+'.gz',folder);
const base=b=>({memberId:b.focusMembers[0].id,activity:'light',support:'routine'});
async function play(f,p) {
  const preview=f.previewPlan(p);
  assert.ok(preview.valid,JSON.stringify(preview.errors));
  return f.resolveWeek(p);
}
if (route==='prepare') {
  const canonicalMembers=JSON.parse(readFileSync(new URL('../data/canonicalMembers.json',import.meta.url)));
  const r=await createAppRuntime({stateOptions:{canonicalMembers,difficulty:term==='52'?'hardcore':'casual',seed:20261206}});
  const f=createFullWeekFacade(r);
  await f.setupProducer({name:'阿澄',playstyle:'stage'});
  let result;
  while (r.getState().meta.tick<9) result=await play(f,base(f.getBriefing()));
  if (term==='52') writeFileSync(new URL('ui-week-9.gz',folder),gzipSync(JSON.stringify({state:r.getState(),result})));
  assert.ok(f.getBriefing().margin);
  writeFileSync(start,gzipSync(JSON.stringify(r.getState())));
  process.exit(0);
}
let runtime=await createAppRuntime({gameState:JSON.parse(gunzipSync(readFileSync(start)))});
let facade=createFullWeekFacade(runtime);
const gates=term==='52'?[9,18,26,33,41,49]:[9,22,40,88,116,148];
const ids=facade.getBriefing().margin.pair.map(p=>p.id);
const fanDates=term==='52'?[13,31,46]:[15,82,138];
const song='窗邊張明信片';
while (runtime.getState().meta.tick<(route==='duet'?gates[1]:gates.at(-1))) {
  const b=facade.getBriefing(),p=base(b),w=b.week;
  const m=b.margin;
  if (m && route==='change') {
    if (m.window==='first' && !m.mic) Object.assign(p,{memberId:ids[1],content:'YouTube'});
    if (m.window==='second' && !m.space) {
      const day=b.weekDates.find(d=>!b.agenda[ids[0]]?.[d]?.length);
      if(day) Object.assign(p,{memberId:ids[0],support:'full-rest',restDay:day});
    }
    const target=m.window==='first'?'mic':'post';
    if (m.options.includes(target)) p.marginChoice=target;
  }
  if (m && route==='duet' && m.window==='first') {
    if (m.options.includes('pair')) p.marginChoice='pair';
    else for (const day of b.liveDates) {
      const free=b.focusMembers.filter(person=>!b.liveUnavailable[day].includes(person.id)).map(person=>person.id);
      if (day===b.weekDates.at(-1) || free.length<8 || !ids.every(id=>free.includes(id))) continue;
      Object.assign(p,{liveDate:day,liveSize:8,liveCast:[...ids,...free.filter(id=>!ids.includes(id)).slice(0,6)],setlist:song+'\nMC\n安可：屋簷'});
      break;
    }
  }
  if (m && route==='keep' && m.window==='first') p.marginChoice='keep';
  if (w===10) {
    const cast=b.singleMembers.slice(0,8).map(m=>m.id);
    Object.assign(p,{singleTitle:song,singleCast:cast,singleCenter:cast[0]});
  }
  const card=runtime.getState().records.audiencePostcard;
  const shows=Object.values(card?.appearances ?? {});
  if (repeatSong && card && !p.content && !p.restDay &&
      ((w<fanDates[1] && shows.length<2) || (w>fanDates[1] && w<fanDates[2] && !shows.some(e=>e.week>fanDates[1])))) {
    const day=b.liveDates.find(d=>d!==b.weekDates.at(-1) && b.focusMembers.filter(m=>!b.liveUnavailable[d].includes(m.id)).length>=8);
    if (day) {
      const cast=b.focusMembers.filter(m=>!b.liveUnavailable[day].includes(m.id)).slice(0,8).map(m=>m.id);
      const target=card.song || song;
      Object.assign(p,{liveCast:cast,liveDate:day,liveSize:8,setlist:shows.length?'屋簷\nMC\n安可：'+target:target+'\nMC\n安可：屋簷'});
    }
  }
  const result=await play(facade,p);
  if (mode==='postcard-ui' && w===19) {
    writeFileSync(new URL('ui-postcard.gz',folder),gzipSync(JSON.stringify({state:runtime.getState(),result})));
    process.exit(0);
  }
  if (w===gates[1]+1) {
    runtime=await createAppRuntime({gameState:JSON.parse(JSON.stringify(runtime.getState()))});
    facade=createFullWeekFacade(runtime);
  }
}
const s=runtime.getState(),book=s.records.marginStory;
if (route==='duet') {
  assert.equal(book.choices.first?.kind,'pair',JSON.stringify(book.weeks));
  const scene=s.records.weeklyEpisodes.at(-1).scenes.find(s=>s.ensemble?.id==='lunch-margin');
  assert.equal(scene.title,'等你望落張紙');
  writeFileSync(new URL(term+'-duet.json',folder),JSON.stringify({choice:book.choices.first,scene},null,2));
  console.log(term,'duet',book.choices.first.week,scene.title);
  process.exit(0);
}
const fans=s.records.weeklyEpisodes.flatMap(e=>e.scenes).filter(s=>s.ensemble?.id==='audience-postcard');
assert.deepEqual(fans.map(s=>s.chapterWeek),fanDates);
assert.equal(fans.at(-1).title,repeatSong?'署名寫兩個':'郵票仲黐得實');
const scenes=s.records.weeklyEpisodes.flatMap(e=>e.scenes).filter(s=>s.ensemble?.id==='lunch-margin');
assert.deepEqual(scenes.map(s=>s.chapterWeek),gates);
assert.equal(book.choices.first.kind,route==='change'?'mic':'keep');
assert.equal(book.choices.second?.kind,route==='change'?'post':undefined);
assert.ok(scenes.at(-1).lines.some(l=>l.text.includes(route==='change'?'用鉛筆':'熱毛巾')));
writeFileSync(new URL(term+'-'+mode+'.json',folder),JSON.stringify({term,route:mode,pair:book.pair,choices:book.choices,scenes,fans,postcard:s.records.audiencePostcard},null,2));
console.log(term,route,JSON.stringify(book.choices),scenes.map(s=>s.chapterWeek));
