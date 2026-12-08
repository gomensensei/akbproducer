import assert from 'node:assert/strict';
import test from 'node:test';
import {notebookBrief,settleNotebook,validateNotebookReply,notebookInterlude,reunionLines,notebookJournal} from '../engine/peerNotebook.js';

function fixture() {
  const pair=[{id:'a',name:'阿甲'},{id:'b',name:'阿乙'}];
  const opening={key:'center-peers-2',ensemble:{id:'center-peers'},chapterWeek:50,chapterDate:'2027-01-01',memory:{pair}};
  return {meta:{tick:62,maxWeeks:156},members:{allIds:['a','b','c']},records:{
    weeklyEpisodes:[{week:50,scenes:[opening]}],jobHistory:[],liveHistory:[],quarterShows:[]}};
}
const bill=(tick,ids,status='held')=>({tick,subtype:'theater',title:'試演',eventId:'v2_full_week_live_'+tick,
  status,performerIds:ids,dateKey:'2027-01-12'});
const job=(tick,id,status='completed')=>({tick,eventId:'v2_full_week_content_'+tick,participantCount:1,title:'側鏡',memberIds:[id],status});
test('counts settled weeks once, rejects other casts, dates, cancelled appearances and unconfirmed recordings',()=>{
  const s=fixture();
  s.records.liveHistory.push(bill(50,['a','b']),bill(50,['a','b']),bill(49,['a','b']),bill(51,['b']),bill(52,['a','b'],'cancelled'),bill(62,['a','b']));
  s.records.jobHistory.push(job(50,'c'),job(51,'a','cancelled'),{...job(52,'b'),participantCount:2});
  assert.equal(notebookBrief(s).shared,1);
  assert.throws(()=>validateNotebookReply(s,'crew'));
  assert.throws(()=>validateNotebookReply(s,'voice'));
  s.records.liveHistory.push(bill(52,['a','b'],'partial'));
  s.records.jobHistory.push(job(53,'b'));
  validateNotebookReply(s,'crew');
  validateNotebookReply(s,'voice');
  const base=JSON.stringify(s);
  for (const choice of ['crew','voice','private','']) {
    const fork=JSON.parse(base);
    fork.meta.tick++;
    settleNotebook({plan:{peerReply:choice,memberId:'b',support:'full-rest'},restDate:'2027-03-30'},fork,{recap:[]});
    const book=JSON.parse(JSON.stringify(fork.records.peerNotebook));
    assert.equal(notebookBrief(fork).space,1);
    assert.equal(notebookBrief(fork).mic,1);
    assert.equal(notebookBrief(fork).canReply,!choice);
    if (choice) assert.throws(()=>validateNotebookReply(fork,'private'));
    assert.equal(notebookInterlude(book,66).lines[0].id,'b');
    assert.ok(reunionLines(book).some(line=>line.id==='b' && line.text.includes('電話')));
    assert.ok(notebookJournal(book).some(line=>line.includes('阿乙拍完')));
  }
  assert.equal(JSON.stringify(s),base);
});
test('old saves reconstruct only attested full days or releases, and a departed classmate cannot send a reply',()=>{
  const s=fixture();
  s.schedules={calendar:[{subtype:'recoveryblock',memberIds:['b'],dateKey:'2027-01-04',metadata:{fullDay:true,calendarSlot:'pm'}},
    {subtype:'recoveryblock',memberIds:['a'],dateKey:'2027-02-04',status:'cancelled',metadata:{fullDay:true,calendarSlot:'pm'}}]};
  s.records.quarterShows=[{title:'入冬',pair:['a','c'],entries:[{week:55,removed:['c']},{week:58,removed:['b']}]}];
  assert.equal(notebookBrief(s).space,2);
  s.members.allIds=['a','c'];
  assert.equal(notebookBrief(s),undefined);
  assert.throws(()=>validateNotebookReply(s,'private'));
  const report={recap:[]};
  settleNotebook({plan:{peerReply:'private'}},s,report);
  assert.ok(report.recap[0].text.includes('離隊'));
  assert.equal(s.records.peerNotebook,undefined);
});
test('reply opportunities end after week 75 and stay out of the short challenge',()=>{
  const s=fixture();
  s.meta.tick=61;
  assert.equal(notebookBrief(s).canReply,false);
  s.meta.tick=74;
  validateNotebookReply(s,'private');
  s.meta.tick=75;
  assert.throws(()=>validateNotebookReply(s,'private'));
  s.meta.maxWeeks=52;s.meta.tick=50;
  assert.equal(notebookBrief(s),undefined);
});
