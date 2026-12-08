import test from 'node:test';
import assert from 'node:assert/strict';
import {previousCooperation,rememberCooperation} from '../engine/cooperationMemory.js';

const song={title:'Glory days',pair:['a','b'],lead:'a',duet:true,performed:true};
const show={tick:40,dateKey:'2027-04-01',status:'held',songParts:[song]};
const lookup=(records,ids=['a','b'],tick=44)=>previousCooperation({records},ids,tick);
test('old duet credits survive reload and pair order changes without leaking to another pair or week',()=>{
  const records={liveHistory:[show]};
  assert.equal(lookup(records,['b','a']).lead,'a');
  assert.equal(lookup(records,['a','c']),undefined);
  assert.equal(lookup(records,['a','b'],40),undefined);
  assert.equal(lookup({liveHistory:[{...show,status:'cancelled'}]}),undefined);
  assert.equal(lookup({liveHistory:[{...show,status:'partial',songParts:[{...song,performed:false}]}]}),undefined);
});
test('a later actual handoff supersedes older song credits for the same pair',()=>{
  const mic={kind:'mic',tick:42,date:'2027-04-15',first:'b',pair:['a','b']};
  const state={records:{liveHistory:[show],weeklyEpisodes:[{scenes:[{cooperation:mic}]}]}};
  const now={kind:'song',...song,lead:'a',tick:48};
  const scene=rememberCooperation({lines:[{id:'b',name:'乙'},{id:'a',name:'甲'}]},now,state);
  assert.match(scene.lines[0].text,/乙，上次你講完先遞支咪/);
  assert.match(scene.lines[2].text,/甲，我見你吸咗啖氣/);
});
