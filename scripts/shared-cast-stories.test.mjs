import test from 'node:test';
import assert from 'node:assert/strict';
import {modularCastScene} from '../engine/sharedCastStories.js';
const ids=['1','5','40','48'];
const state=(week=10)=>({meta:{tick:week,date:'2027-01-01'},members:{allIds:ids,byId:Object.fromEntries(ids.map((id,i)=>[id,{profile:{name_ja:['沙穂','有以','百花','舞桜'][i]}}]))},
  records:{singleHistory:[],jobHistory:[],liveHistory:[]}});
const job=(tick,id,status='completed')=>({eventId:'v2_full_week_content_'+tick,status,participantCount:1,memberIds:[id],title:'夜更電台',tick});
const show=(tick,pair,lead,placement='encore')=>({tick,eventId:'v2_full_week_live_'+tick,subtype:'theater',status:'held',performerIds:pair,
  setlist:placement==='encore'?'底片\n安可：夜行':'夜行\n安可：底片',songParts:[{pair,lead,duet:true,performed:true,title:'夜行'}]});
const write=(s,part,archive=[],pair=['40','48'])=>modularCastScene(s,archive,{},...pair,{threadId:'same',motifIndex:0,part});
const said=s=>s.lines.map(l=>l.text).join('\n');

test('same opening composes encountered bookings, venue and speaker into different lines',()=>{
 const before=state(),intro=write(before,1),archive=[{week:10,scenes:[intro]}];
 const end=edit=>{const fork=structuredClone(before);fork.meta.tick=14;edit(fork.records);return write(fork,3,archive)};
 const quiet=end(()=>{}),solo=end(r=>r.jobHistory.push(job(11,'48')));
 assert.equal(quiet.memory.sharedCast.route,'quiet');assert.equal(solo.memory.sharedCast.route,'initiative');
 assert.match(solo.lines.find(l=>l.text.includes('《夜更電台》')).id,/48/);
 const two=end(r=>r.jobHistory.push(job(10,'48'),job(12,'48')));
 assert.match(said(two),/今次.*上次嗰張吉凳/);assert.match(said(two),/等你講晒/);
 const forks=['opening','encore'].map(placement=>end(r=>r.liveHistory.push(show(11,['40','48'],'40',placement))));
 assert.match(said(forks[0]),/一開場/);assert.match(said(forks[1]),/安可/);
 const both=end(r=>{r.liveHistory.push(show(11,['40','48'],'40'),show(12,['40','48'],'48'));r.jobHistory.push(job(12,'40'))});
 assert.equal(both.memory.sharedCast.route,'together');assert.match(said(both),/輪到我帶/);
 assert.match(said(both),/《夜更電台》/);
 const release=cast=>end(r=>r.singleHistory.push({id:'v2_full_week_single_1',title:'識返我',settledAtTick:12,senbatsuIds:cast,centerId:cast[0]}));
 assert.match(said(release(['40','48'])),/我指住你個名/);
 assert.match(release(['48']).lines.find(l=>l.text.includes('自己有份影')).id,/48/);
 assert.equal(release(['1']).memory.sharedCast.route,'quiet');
 const ignored=end(r=>{const absent=show(11,['40','48'],'40');absent.performerIds=['40'];r.liveHistory.push(absent);r.jobHistory.push(job(11,'48','cancelled'),job(14,'48'))});
 assert.deepEqual(ignored.lines,quiet.lines);
});

test('changing cast carries each credited person’s earlier initiative with its source',()=>{
 const s=state(20);s.records.liveHistory.push(show(2,['40','1'],'40'));s.records.jobHistory.push(job(4,'48'));
 const scene=write(s,1);
 assert.match(scene.lines.find(l=>l.id==='40').text,/帶沙穂排《夜行》/);
 assert.match(scene.lines.find(l=>l.id==='48').text,/自己錄《夜更電台》/);
 const swapped=write(s,1,[],['48','40']);
 assert.match(swapped.lines.find(l=>l.id==='40').text,/帶沙穂排《夜行》/);
 assert.match(swapped.lines.find(l=>l.id==='48').text,/自己錄《夜更電台》/);
 s.members.allIds=ids.filter(id=>id!=='40');assert.equal(write(s,1),null);
});

test('skill, song and resolved speaker identity survive a serialised chapter and its weekly replay',()=>{
 const s=state(4);s.records.liveHistory.push(show(1,['40','1'],'40'));
 const saved=JSON.parse(JSON.stringify(write(s,1)));
 s.meta.tick=7;s.records.liveHistory.push(show(5,['40','48'],'48','opening'));
 const between=write(s,2,[{week:4,scenes:[saved]}]);assert.match(said(between),/排《夜行》副歌係我帶拍/);
 assert.equal(between.lines.find(l=>l.text.includes('副歌係我帶拍')).id,'48');
 assert.ok(!said(between).includes('上次我係跟你嗰個'));
 assert.deepEqual(write(s,2,[{week:4,scenes:[saved]},{week:7,scenes:[between]}]),null);
});

test('quiet partners borrow a witnessed technique, build on it and remember the mark they made',()=>{
 const s=state(4);
 for(const [index,token,reply,method] of [[17,'長短襪','有窿嗰邊','edge'],[12,'甩咗名貼','三個「等」字','trace']]){
   const old=modularCastScene(s,[],{},'40','1',{threadId:'elsewhere',motifIndex:index,part:1});
   const archive=[{week:4,scenes:[old]}];
   const next=state(8);next.members.allIds=ids.filter(id=>id!=='1');
   const start=modularCastScene(next,archive,{},'40','48',{threadId:'book',motifIndex:13,part:1});
   assert.equal(start.memory.sharedCast.transfer.kind,method);
   assert.ok(start.lines[0].text.includes(token));assert.ok(start.lines[1].text.includes(reply));
   assert.ok(start.lines.every(l=>l.id!=='1'));
   archive.push({week:8,scenes:[JSON.parse(JSON.stringify(start))]});
   next.meta.tick=12;
   const end=modularCastScene(next,archive,{},'40','48',{threadId:'book',part:3});
   assert.match(said(end),method==='edge'?/有窿嗰邊/:/「我等」/);
   const unrelated=modularCastScene(next,archive,{},'5','48',{threadId:'other',motifIndex:13,part:1});
   assert.equal(unrelated.memory.sharedCast.transfer,undefined);
 }
});
