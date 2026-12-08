import test from 'node:test';
import assert from 'node:assert/strict';
import {addFollowTask} from '../ui/v2/followPlanner.js';

const pair=[{id:'a',name:'甲'},{id:'b',name:'乙'}];
const brief={focusMembers:pair,singleMembers:pair,weekProgram:[{date:'d',size:8}],liveUnavailable:{d:[]},liveAssignments:{}};
function draft(){return {focusMemberId:'a',liveCast:['z'],singleCast:['z'],setlist:'本來嗰首歌'};}
function apply(plan,opts,override={}){return addFollowTask(pair,{...brief,...override},plan,{person:'a',date:'d',selection:'both',...opts});}

test('changing MC order only replaces the two cues created by the shortcut',()=>{
 const p=draft();apply(p,{task:'mc'});apply(p,{task:'mc',person:'b'});apply(p,{task:'mc',person:'b'});
 assert.equal(p.setlist,'本來嗰首歌\nMC：乙\nMC：甲');assert.deepEqual(p.liveCast,['z','a','b']);
 p.setlist='開場\nMC：甲\n安可';apply(p,{task:'mc'});assert.equal(p.setlist,'開場\nMC：甲\n安可\nMC：甲\nMC：乙');
});
for(const [label,opts,init,override] of [
 ['unavailable performer',{task:'stage'},{},{liveUnavailable:{d:['b']}}],
 ['departed performer',{task:'stage'},{},{focusMembers:[pair[0]]}],
 ['occupied unsaved date',{task:'stage'},{liveDate:'e'},{}],
 ['already reserved date',{task:'mc'},{savedShows:[{liveDate:'d'}]},{}],
 ['full bill',{task:'mc'},{liveCast:Array.from({length:8},(_,i)=>String(i))},{}],
 ['overlong setlist',{task:'mc'},{setlist:'長'.repeat(600)},{}],
 ['single in production',{task:'single'},{},{singleProject:'錄音中'}],
 ['active selection storyline',{task:'single'},{},{lastSlot:{story:{status:'booked'}}}],
 ['ineligible single member',{task:'single'},{},{singleMembers:[pair[0]]}],
 ['different member already booked for filming',{task:'rest',person:'b'},{content:'TikTok'},{}],
 ['different member has rest reserved',{task:'film',person:'b'},{supportActionId:'full-rest'},{}],
 ['unrelated manuscript',{task:'margin'},{},{margin:{pair:[{id:'c'},pair[1]]}}],
]){
 test(label+' leaves every prior choice intact',()=>{const p={...draft(),...init},before=structuredClone(p);
 assert.throws(()=>apply(p,opts,override));assert.deepEqual(p,before);});
}
test('selection shortcut can add one member without adding the partner or changing center',()=>{
 const p={...draft(),singleCenter:'z'};apply(p,{task:'single',selection:'b'});assert.deepEqual(p.singleCast,['z','b']);assert.equal(p.singleCenter,'z');
});
