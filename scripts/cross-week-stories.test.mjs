import assert from 'node:assert/strict';
import test from 'node:test';
import {marginBrief,settleMarginStory,validateMarginChoice} from '../engine/marginStory.js';
import {settleAudiencePostcard} from '../engine/audiencePostcard.js';
import {recordWeeklyEpisode} from '../engine/weeklyEpisode.js';
const pair=[{id:'1',name:'阿甲'},{id:'2',name:'阿乙'}];
function fixture() {
  const career={meta:{tick:9,maxWeeks:52,seed:7,date:'2027-06-01'},members:{allIds:['1','2'],
    byId:Object.fromEntries(pair.map(p=>[p.id,{...p,profile:{name_ja:p.name},status:{morale:60,stamina:60,loyalty:60},attributes:{}}]))},
    records:{weeklyEpisodes:[{week:1,scenes:[
      {key:'lunch-note-open',lines:[],chapterWeek:1,memory:{author:pair[0],partner:pair[1]}},
      {key:'ticket-sketch-opening',lines:[],chapterWeek:1,memory:{song:'牆上的鐘'}},
    ]}],liveHistory:[],jobHistory:[]}};
  return career;
}
function theater(tick,extra={}) {
  return {tick,eventId:'v2_full_week_live_'+tick,subtype:'theater',status:'held',setlist:'前奏\n安可：牆上的鐘',attendance:18,performerIds:['1','2'],...extra};
}
function settle(state,plan={}) {
  const result={recap:[]}, draft={state:structuredClone(state),plan};
  settleMarginStory(draft,state,result);
  return result;
}
test('two performed weeks open the duet, a first-window receipt cannot unlock the second window',()=>{
  const s=fixture();
  s.records.liveHistory=[theater(3),theater(4,{status:'partial'}),theater(8,{status:'cancelled'})];
  settle(s); assert.ok(marginBrief(s).options.includes('pair'));
  s.meta.tick=10;settle(s,{marginChoice:'pair'});
  assert.equal(marginBrief(s),undefined);
  s.meta.tick=18;assert.equal(settle(s).marginScene.title,'等你望落張紙');
  s.meta.tick=33;settle(s);assert.deepEqual(marginBrief(s).options,['keep']);
  assert.throws(()=>validateMarginChoice(s,'pair'));
  s.records.liveHistory.push(theater(20),theater(21,{performerIds:['2']}));
  settle(s);assert.equal(marginBrief(s).shared,1);
});
test('late-entry saves reach a future appointment; a departing speaker is never replaced',()=>{
  const s=fixture();s.meta.maxWeeks=156;s.meta.tick=88;
  assert.equal(settle(s).marginScene.title,'洗唔甩嗰點豉油');
  assert.deepEqual(s.records.marginStory.choices,{});
  s.members.allIds=['1']; s.meta.tick=116;
  assert.ok(settle(s).marginScene.lines.every(l=>!l.id));
  assert.equal(marginBrief(s),undefined);
  s.meta.tick=148;assert.equal(settle(s).marginScene,undefined);
});
test('postcard counts printed titles at attended shows once per week, joins only the matching radio dedication',()=>{
  const s=fixture();
  s.meta.tick=13;settleAudiencePostcard(s);
  s.meta.tick=14;
  s.records.liveHistory=[theater(13,{attendance:0}),theater(13,{status:'cancelled'}),theater(13,{setlist:'MC：牆上的鐘'})];
  settleAudiencePostcard(s);assert.deepEqual(s.records.audiencePostcard.appearances,{});
  s.records.liveHistory.push(theater(13),theater(13));settleAudiencePostcard(s);
  assert.equal(s.records.audiencePostcard.appearances[14].place,'encore');
  s.meta.tick=31;assert.equal(settleAudiencePostcard(s).title,'唔係剔號');
  s.meta.tick=34;s.records.liveHistory.push(theater(33,{setlist:'牆上的鐘\nMC'}));settleAudiencePostcard(s);
  assert.equal(s.records.audiencePostcard.appearances[34].place,'open');
  s.records.weeklyEpisodes.push({week:11,scenes:[{key:'dedication-pencil',memory:{title:'另一首歌'}},{key:'dedication-stool'}]});
  s.meta.tick=46;const fork=structuredClone(s);
  fork.records.weeklyEpisodes.at(-1).scenes[0].memory.title='牆上的鐘';
  assert.equal(settleAudiencePostcard(s).title,'貼喺雪櫃門');
  assert.equal(settleAudiencePostcard(fork).title,'署名寫兩個');
  assert.equal(settleAudiencePostcard(fork),undefined);
});
test('busy week preserves settled scenes and the wardrobe appointment without reviving the postcard',()=>{
  const s=fixture();s.meta.tick=13;
  const draft={state:structuredClone(s),plan:{memberId:'1'}};
  draft.state.meta.tick=12;
  const result={quarterScene:{key:'quarter-curtain',lines:[{name:'甲',text:'散場'}]},
    seniorScene:{title:'安排',speaker:'甲',line:'知道喇。',mentorId:'1'},
    assessmentScene:{title:'考察',speaker:'總監督',line:'到你。'},
    memberVoice:{key:'audience',id:'1',title:'感受',name:'甲',text:'多謝。'},
    everydayStory:{key:'holiday',title:'放假',lines:[{name:'甲',text:'食飯喇。'}]}};
  recordWeeklyEpisode(draft,s,result);
  const scenes=result.weeklyEpisode.scenes;
  assert.equal(scenes.length,3);
  assert.ok(scenes.some(x=>x.key==='quarter-curtain') && scenes.some(x=>x.key==='costume-loop-0'));
  assert.ok(!scenes.some(x=>x.ensemble?.id==='audience-postcard'));
  assert.deepEqual(s.records.weeklyEpisodes.at(-1).scenes,scenes);
});
