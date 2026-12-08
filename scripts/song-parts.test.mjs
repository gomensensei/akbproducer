import assert from 'node:assert/strict';
import test from 'node:test';
import {bookingOrder,bookableSongs,validateSongParts,partScene} from '../engine/songParts.js';
import {settledTheaterProgram} from '../engine/theaterCues.js';
import {pairCurtains} from '../engine/pairCurtain.js';
const slot={date:'d',title:'手をつなぎながら',size:8};
const bill={liveDate:'d',liveSize:8,liveCast:['a','b','c'],setlist:'首歌\nMC：甲\n安可\n首歌'};
const part={title:'首歌',step:2,pair:['a','b'],lead:'b',duet:true};
test('ordinary and assigned standard show share the same printable bill',()=>{
 const order=bookingOrder({...bill,setlist:''},slot);
 const songs=bookableSongs(order);assert.equal(songs[0].title,'僕らの風');assert.equal(songs.at(-1).title,'遠くにいても');
 assert.ok(order.includes('MC\nGlory days'));assert.ok(!songs.some(s=>s.title.includes('overture')));
});
test('song roles bind to a specific performance including repeated encore titles',()=>{
 const order=bookingOrder(bill,slot);assert.equal(order,bill.setlist);validateSongParts([part],order,bill.liveCast);
 const state={records:{},members:{byId:{}}};
 const result=settledTheaterProgram(state,{performerIds:bill.liveCast,setlist:order,songParts:[{...part,performed:true}]});
 assert.deepEqual(result.cues.filter(c=>c.songPart).map(c=>[c.code,c.title]),[['EN1','首歌']]);
 assert.deepEqual(result.cues.filter(c=>c.kind==='mc').map(c=>c.title),['MC：甲']);
});
for(const [label,parts,order,cast] of [
 ['part removed by edit',[part],'首歌',bill.liveCast],['member removed',[part],bill.setlist,['b','c']],
 ['same singer twice',[{...part,pair:['b','b']}],bill.setlist,bill.liveCast],
 ['unrelated rehearsal leader',[{...part,lead:'c'}],bill.setlist,bill.liveCast],
 ['duplicate song assignments',[part,part],bill.setlist,bill.liveCast],
 ['no role',[{...part,duet:false,lead:''}],bill.setlist,bill.liveCast],
])test(label,()=>assert.throws(()=>validateSongParts(parts,order,cast)));
test('unpinned pair still gets their settled scene but a cancellation never invents the duet',()=>{
 const show={eventId:'v2_full_week_live_d',dateKey:'d',tick:0,performerIds:[],status:'cancelled',songParts:[{...part,performed:false}]};
 const state={members:{byId:{}},meta:{tick:1},records:{liveHistory:[show]}};
 const [scene]=pairCurtains({state:{meta:{tick:0},records:{}},bookings:[bill]},state);
 assert.ok(scene.remote);assert.match(scene.lines[0].text,/冇機會一齊上台/);
 const partial=partScene({...part,performed:false},{...show,status:'partial',performerIds:['b']},state);
 assert.equal(partial.lines[0].id,'a');assert.ok(partial.remote);
});
