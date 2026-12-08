import test from 'node:test';
import assert from 'node:assert/strict';
import {pairCurtains} from '../engine/pairCurtain.js';
const pair=[{id:'a',name:'前田 甲'},{id:'b',name:'吉川 乙'}];
function play(options={}) {
  const {setlist='',status='held',actual=['a','b','c'],requested=['a','b','c'],pinned=true,extra=[]}=options;
  const members={byId:Object.fromEntries([...pair,{id:'c',name:'第三位'}].map(p=>[p.id,{profile:{name_ja:p.name}}]))};
  const previous={meta:{tick:39},members,records:pinned?{pairFollow:{pair}}:{}};
  const show={tick:39,eventId:'v2_full_week_live_39_d',dateKey:'d',title:'劇場',status,setlist,performerIds:actual};
  const state={meta:{tick:40},members,records:{liveHistory:[show,...extra.map(row=>({...show,...row}))]}};
  return pairCurtains({state:previous,bookings:[{liveDate:'d',liveCast:requested},{liveDate:'e',liveCast:requested}]},state);
}
test('actual adjacent handoff in either direction survives anonymising speaker labels',()=>{
  const before=play({setlist:'MC：前田 甲\nMC：吉川 乙'})[0],reverse=play({setlist:'MC：吉川 乙\nMC：前田 甲'})[0];
  assert.match(before.lines[0].text,/甲，你頭先講完/);assert.match(reverse.lines[1].text,/乙，係有少少/);
  assert.equal(reverse.lines[0].id,'b');assert.equal(before.lines[1].id,'a');
});
test('a song or third speaker between the two hosts does not become a direct handoff',()=>{
  for(const mid of ['一首歌','MC：第三位']) {
    const scene=play({setlist:'MC：吉川 乙\n'+mid+'\nMC：前田 甲'})[0];
    assert.match(scene.lines[0].text,/隔咗一截/);
  }
});
test('settled absence produces a message to the performer, even if the draft called for two MCs',()=>{
  for(const on of ['a','b']){
    const scene=play({actual:[on,'c'],status:'partial',setlist:'MC：前田 甲\nMC：吉川 乙'})[0];
    assert.equal(scene.remote,true);assert.notEqual(scene.lines[0].id,on);assert.equal(scene.lines[1].id,on);
    assert.match(scene.lines[0].text,/冇上到台/);
  }
});
test('a cancelled show has its own non-performance scene, even with names on its bill',()=>{
  const scene=play({status:'cancelled',actual:[]})[0];assert.ok(scene.remote);assert.match(scene.lines[0].text,/幕都冇開/);
});
test('multiple settled shows get distinct memories without borrowing old or routine bills',()=>{
  const scenes=play({extra:[{eventId:'routine',dateKey:'d'},{tick:38},{eventId:'v2_full_week_live_39_e',dateKey:'e'}]});
  assert.equal(scenes.length,2);assert.notEqual(scenes[0].key,scenes[1].key);
  assert.ok(scenes.every(s=>s.lines.every(l=>!l.text.includes('接咪'))));
});
test('no pinned pair, incomplete bookings, or missing evidence leave other weekly stories alone',()=>{
  assert.deepEqual(play({pinned:false}),[]);assert.deepEqual(play({requested:['a','c']}),[]);
  assert.deepEqual(play({actual:['c']}),[]);assert.deepEqual(play({actual:null}),[]);
});
