import assert from 'node:assert/strict';
import test from 'node:test';
import {memberArcs,memberArcDates,memberChapters,memberReturnScenes} from '../engine/memberArcs.js';
import {pairSongPlacement} from '../engine/storyWeeks.js';

const ids=[...new Set(memberArcs.flatMap(a=>[a.lead,a.partner]))];
const make=term=>({meta:{maxWeeks:term},members:{allIds:[...ids],byId:Object.fromEntries(ids.map(id=>[id,{profile:{name_ja:'成員'+id}}]))},
  records:{singleHistory:[],liveHistory:[],jobHistory:[],weeklyEpisodes:[]}});
function visit(s,week) {
  s.meta.tick=week;
  const scenes=memberChapters(s,s.records.weeklyEpisodes,{plan:{}});
  s.records.weeklyEpisodes.push({week,scenes});
  return scenes;
}
for(const term of [52,156])test('an actual booking answers the open question once in a '+term+' week career',()=>{
  for(const [index,arc] of memberArcs.slice(0,3).entries()){
    const s=make(term),[start,mid,end]=memberArcDates(index,term),title='曲|目';
    s.records.singleHistory.push({id:'v2_full_week_single_0',settledAtTick:1,title,senbatsuIds:[]});
    visit(s,start);visit(s,mid);
    s.meta.tick=mid+2;
    const responses=()=>memberReturnScenes(s,s.records.weeklyEpisodes);
    assert.deepEqual(responses(),[]);
    if(arc.axis==='selection'){
      s.records.singleHistory.push({id:'v2_full_week_single_'+mid,settledAtTick:mid+1,title,senbatsuIds:[arc.lead]});
    }else if(arc.axis==='song'){
      const show={eventId:'v2_full_week_live_x',subtype:'theater',status:'held',tick:mid+1,performerIds:[arc.lead,arc.partner],setlist:'開場'};
      s.records.liveHistory.push(show);
      assert.deepEqual(responses(),[]);
      show.setlist+='\n安可：'+title;
    }else{
      const job={tick:mid+1,eventId:'v2_full_week_content_x',status:'cancelled',memberIds:[arc.partner],participantCount:1};
      s.records.jobHistory.push(job);
      assert.deepEqual(responses(),[]);
      job.status='completed';
    }
    const scenes=responses();assert.equal(scenes.length,1);
    assert.deepEqual(scenes[0].lines.map(l=>l.id),[arc.lead,arc.partner]);
    if(arc.axis!=='work')assert.ok(scenes[0].lines[0].text.includes(title));
    const before=structuredClone(s.records.weeklyEpisodes);
    s.records.weeklyEpisodes.push({week:s.meta.tick,scenes});assert.deepEqual(responses(),[]);
    s.records.weeklyEpisodes=before;s.meta.tick=end;assert.deepEqual(responses(),[]);
  }
});
test('thirty distinct leads and intact conversations, including both quiet careers',()=>{
  assert.equal(memberArcs.length,30);
  assert.equal(new Set(memberArcs.map(a=>a.lead)).size,30);
  for (const arc of memberArcs) {
    assert.notEqual(arc.lead,arc.partner);
    assert.equal(new Set(arc.endings).size,4);
    for (const exchange of [arc.opening,arc.turn,...arc.endings]) assert.equal(exchange.split('|').filter(Boolean).length,2);
  }
  for (const term of [52,156]) {
    const s=make(term);
    for (let week=1;week<=term;week++) visit(s,week);
    const all=s.records.weeklyEpisodes.flatMap(e=>e.scenes);
    assert.equal(all.length,90);
    memberArcs.forEach((a,i)=>{
      const rows=all.filter(c=>c.ensemble.id==='member-arc-'+a.lead);
      assert.deepEqual(rows.map(r=>r.chapterWeek),memberArcDates(i,term));
      assert.ok(rows[2].memory.ended);
      assert.ok(rows.every(r=>r.lines.every(l=>[a.lead,a.partner].includes(l.id))));
    });
  }
});

test('a single commissioned before the appointment still opens its notes on a later release',()=>{
  const s=make(52),[,mid,end]=memberArcDates(0,52);
  visit(s,14);visit(s,mid);
  const release={id:'v2_full_week_single_'+(end-1),settledAtTick:end+2,title:'兩個人',senbatsuIds:['1','3']};
  s.singles={queuedProjects:[{id:release.id,title:release.title}]};
  const finale=visit(s,end).find(scene=>scene.ensemble.id==='member-arc-1');
  assert.match(finale.lines[0].text,/仲未出街/);
  s.records.singleHistory.push(release);
  s.meta.tick=end+3;
  const [scene]=memberReturnScenes(s,s.records.weeklyEpisodes);
  assert.equal(scene.coverReleaseId,release.id);
  assert.match(scene.lines[1].text,/勾住你尾指/);
  release.id='v2_full_week_single_'+end;
  assert.deepEqual(memberReturnScenes(s,s.records.weeklyEpisodes),[]);
});
test('a sealed sleeve can pay off on a later solo release and older promises keep their original answer',()=>{
  for(const [selected,clue,oldClue] of [['1','笑畀我睇就得','唔使托，我想拖'],['3','我圈咗嗰度','到你托我一下']]){
    const s=make(156),[start,mid]=memberArcDates(0,156);
    visit(s,start);visit(s,mid);
    const old=structuredClone(s);
    const previous=structuredClone(s);
    delete previous.records.weeklyEpisodes.at(-1).scenes.find(c=>c.ensemble.id==='member-arc-1').memory.firstShootWhisper;
    delete old.records.weeklyEpisodes.at(-1).scenes.find(c=>c.ensemble.id==='member-arc-1').memory.firstShootWhisper;
    delete old.records.weeklyEpisodes.at(-1).scenes.find(c=>c.ensemble.id==='member-arc-1').memory.coverSoloPromises;
    const release=(state,at,cast)=>{
      state.records.singleHistory.push({id:'v2_full_week_single_'+at,title:'新碟',settledAtTick:at+1,senbatsuIds:cast});
      state.meta.tick=at+2;
      const replies=memberReturnScenes(state,state.records.weeklyEpisodes);
      state.records.weeklyEpisodes.push({week:at+2,scenes:replies});
      return replies.filter(r=>r.memberReturn==='1');
    };
    assert.equal(release(s,mid,[])[0].coverStillSealed,true);
    assert.equal(release(s,mid+3,[]).length,0);
    const [paid]=release(s,mid+6,[selected]);
    assert.ok(paid.lines.some(l=>l.text.includes(clue)));
    assert.equal(release(s,mid+9,[selected]).length,0);
    if(selected==='1') assert.ok(release(previous,mid,[selected])[0].lines.some(l=>l.text.includes('撥咗下頭髮')));
    assert.ok(release(old,mid,[selected])[0].lines.some(l=>l.text.includes(oldClue)));
  }
});

test('every authored ending is reachable from settled evidence with the original cast',()=>{
  for (const [index,arc] of memberArcs.entries()) for (const variant of [0,1,2,3]) {
    const s=make(156),[open,mid,end]=memberArcDates(index,156);
    visit(s,open);
    const duo=[arc.lead,arc.partner];
    const cast=[duo,[arc.lead],[arc.partner],[]][variant];
    const jobIds=[[arc.lead],[arc.partner],duo,[]][variant];
    s.records.singleHistory.push({id:'v2_full_week_single_'+open,title:'舞台',senbatsuIds:cast,settledAtTick:open+1});
    s.records.liveHistory.push({tick:open+3,eventId:'v2_full_week_live_good',subtype:'theater',status:'held',performerIds:duo,
      setlist:['舞台\nMC','入口\n舞台','MC\n安可：舞台','MC：舞台'][variant]});
    jobIds.forEach((id,i)=>s.records.jobHistory.push({tick:open+i+1,eventId:'v2_full_week_content_'+i,status:'completed',participantCount:1,memberIds:[id]}));
    visit(s,mid);
    const reloaded=JSON.parse(JSON.stringify(s));
    const scene=visit(reloaded,end).find(c=>c.ensemble.id==='member-arc-'+arc.lead);
    assert.equal(scene.memory.route,variant);
    assert.ok(arc.endings[variant].split('|').every(text=>scene.lines.some(l=>l.text===text)));
  }
});
test('irrelevant bookings do not count and a departed partner cannot speak',()=>{
  const s=make(52);
  visit(s,14);visit(s,15);
  s.records.singleHistory.push({id:'v2_full_week_single_16',title:'舞台',senbatsuIds:['1'],settledAtTick:16});
  s.records.jobHistory.push({tick:17,eventId:'v2_full_week_content_x',status:'cancelled',memberIds:['5'],participantCount:1});
  s.records.liveHistory.push({tick:18,eventId:'v2_full_week_live_x',subtype:'theater',status:'partial',performerIds:['3'],setlist:'舞台'});
  assert.equal(visit(s,23).find(c=>c.memory.pair[0].id==='3').memory.route,3);
  assert.equal(visit(s,24).find(c=>c.memory.pair[0].id==='5').memory.route,3);
  s.members.allIds=s.members.allIds.filter(id=>id!=='3');
  const finale=visit(s,35);
  assert.ok(finale.every(c=>c.lines.every(l=>l.id!=='3')));
  assert.deepEqual(memberChapters(s,s.records.weeklyEpisodes,{plan:{}}),[]);
});
test('an old save starts with an actual meeting; the next conversation can quote a shared colleague',()=>{
  const s=make(156);
  const late=visit(s,50).find(c=>c.ensemble.id==='member-arc-1');
  assert.equal(late.ensemble.part,1);
  assert.equal(visit(s,75).find(c=>c.ensemble.id===late.ensemble.id).ensemble.part,2);
  const short=make(52);
  for(let w=14;w<=24;w++) visit(short,w);
  const scene=short.records.weeklyEpisodes.at(-1).scenes.find(c=>c.ensemble.id==='member-arc-5');
  assert.ok(scene.lines.some(l=>l.id==='1' && l.text.includes('成員3') && l.text.includes('等你搵我先')));
  short.records.liveHistory.push({tick:22,eventId:'v2_full_week_live_old',status:'partial',subtype:'theater',
    performerIds:['3','5'],setlist:['MC：舞台','安可','舞台']});
  assert.equal(pairSongPlacement(short,{title:'舞台',settledAtTick:18},[{id:'3'},{id:'5'}]),'encore');
});
