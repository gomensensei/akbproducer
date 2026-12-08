import assert from 'node:assert/strict';
import test from 'node:test';
import {createFullWeekFacade} from '../engine/fullWeekFacade.js';
import {makePairFollow,followReceipts,followAppointment} from '../engine/pairFollow.js';

function fixture() {
  const allIds=['a','b','c'];
  return {meta:{tick:39,maxWeeks:52},records:{},members:{allIds,
    byId:Object.fromEntries(allIds.map(id=>[id,{id,profile:{name_ja:id.toUpperCase()}}]))}};
}

test('follow edits preserve last settlement and failed writes leave the saved pair untouched',async()=>{
  let state=fixture(),fail=false;
  const result={week:39};
  const facade=createFullWeekFacade({getState:()=>state,setState:next=>{state=next;}},{
    save:{restored:{result},write:async(_,last)=>{assert.equal(last,result);if(fail)throw Error('disk');}},
  });
  await facade.savePairFollow(['b','a'],'  接咪  ');
  const saved=state.records.pairFollow;
  assert.deepEqual(saved,{pair:[{id:'b',name:'B'},{id:'a',name:'A'}],wish:'接咪'});
  for(const [ids,wish] of [[['a','a'],'MC'],[['a','x'],'MC'],[['b','c'],'  '],[['a','b'],'a'.repeat(161)]])
    await assert.rejects(facade.savePairFollow(ids,wish));
  fail=true;await assert.rejects(facade.savePairFollow(['a','c'],'新約'),/disk/);
  assert.equal(state.records.pairFollow,saved);
  fail=false;await facade.savePairFollow(['a','c'],'新約');
  assert.equal(state.records.pairFollow.wish,'新約');
  await facade.savePairFollow(null);assert.equal(state.records.pairFollow,undefined);
});

test('last week receipts exclude stale, cancelled and absent performers',()=>{
  const s=fixture(),pair=makePairFollow(s,['a','b'],'MC').pair;
  s.records.jobHistory=[{tick:37,status:'completed',title:'舊',memberIds:['a']},
    {tick:38,status:'completed',title:'拍攝',memberIds:['c','b']}];
  const show={subtype:'theater',tick:38,performerIds:['a','c'],setlist:['MC：C'],status:'held',
    title:'公演',dateKey:'2027-03-25',eventId:'v2_full_week_live_38'};
  s.records.liveHistory=[show,{...show,status:'cancelled',performerIds:['b']}];
  assert.deepEqual(followReceipts(s,pair),['B完成《拍攝》。','A實際出演《公演》（2027-03-25）。']);
});

test('next appointment matches both members and the latest open chapter, including older saves',()=>{
  const s=fixture(),pair=makePairFollow(s,['a','b'],'MC').pair;
  const scene=(id,ids,hint)=>({ensemble:{id,title:id},memory:{pair:ids},journalHint:hint});
  const scenes=[scene('other',['a','c'],'第 40 週再見。'),scene('ended',['a','b'],'第 41 週再見。'),
    scene('ended',['a','b'],''),scene('song',['b','a'],'《第 40 週》 下次約喺第 43 週起。')];
  s.records.weeklyEpisodes=[{scenes}];
  assert.equal(followAppointment(s,pair),'第 43 週起 ·《song》');
  s.records.lastSlotStory={status:'booked',openingWeek:39,juniorId:'a',incumbentId:'b'};
  assert.equal(followAppointment(s,pair),'第 40 週 ·《最後一個選拔位》');
  s.meta.tick=44;assert.match(followAppointment(s,pair),/暫時未有/);
  s.members.allIds.pop();s.members.allIds.pop();assert.match(followAppointment(s,pair),/離隊/);
});
