import test from 'node:test';
import assert from 'node:assert/strict';
import {practiceReceipt,recallPractice} from '../engine/sharedCastPractice.js';

const pair=[{id:'45',name:'彩姫'},{id:'41',name:'カイリ'}];
const chapter=(part)=>({ensemble:{id:'thread',part},lines:pair.map(p=>({...p,text:'返排練室'})),
  memory:{pair,sharedCast:{receipts:[]}}});

test('quiet return distinguishes first and repeated practice, including a new partner',()=>{
  const draft={plan:{memberId:'41',support:'routine'}};
  const session={memberId:'41',focus:'mental',totalExpGain:4};
  const current=practiceReceipt(draft,session);
  assert.equal(practiceReceipt(draft,{...session,totalExpGain:0}),undefined);
  assert.equal(practiceReceipt(draft,{...session,memberId:'45'}),undefined);
  const archive=[{week:2,scenes:[chapter(1)]}];
  const first=chapter(2);
  recallPractice(first,archive,current);
  assert.equal(first.memory.sharedCast.practice.repeated,false);
  assert.equal(first.lines[0].id,'41');
  const repeated=chapter(2);
  recallPractice(repeated,[{week:1,memberPractice:current,scenes:[]},...archive],current);
  assert.equal(repeated.memory.sharedCast.practice.repeated,true);
  assert.notEqual(repeated.lines[0].text,first.lines[0].text);
  const credited=chapter(2);
  credited.memory.sharedCast.receipts.push({axis:'stage'});
  recallPractice(credited,archive,current);
  assert.equal(credited.lines.length,2);
});
