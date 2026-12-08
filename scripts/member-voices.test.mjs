import test from 'node:test';
import assert from 'node:assert/strict';
import { recordMemberVoice } from '../engine/memberVoices.js';
import { settleVoiceReplies, voiceReplyOptions } from '../engine/voiceReplies.js';

function career() {
  const member = { id: 'a', profile: {name_ja:'A'}, attributes: {current_ability:14, potential_ability:18, ambition:16},
    status:{stamina:80, morale:80, loyalty:75, graduationRisk:0} };
  const state = {records:{}, meta:{tick:0}, members:{allIds:['a'],byId:{a:member}}};
  function settle(training) {
    const draft = {state:{meta:{tick:state.meta.tick++}}, plan:{memberId:'a'}};
    const result = {};
    recordMemberVoice(draft,state,result,training);
    return result.memberVoice?.key;
  }
  return { member, settle };
}

test('an ambitious trainee needs enough stamina and an actual productive session', () => {
  const { member, settle } = career();
  const session = {memberId:'a',focus:'technical',primaryGains:{dance:0.3},totalExpGain:4};
  member.status.stamina = 32;
  assert.equal(settle(session), undefined);
  member.status.stamina = 80;
  assert.equal(settle(), undefined);
  assert.equal(settle(session), 'ambition');
});

test('a break in sustained career doubt resets the clock and a conversation keeps the member active', () => {
  const { member, settle } = career();
  member.attributes.current_ability = 18;
  Object.assign(member.status,{loyalty:52,graduationRisk:25});
  assert.equal(settle(), undefined);
  member.status.loyalty = 72;
  assert.equal(settle(), undefined);
  member.status.loyalty = 52;
  assert.equal(settle(), undefined);
  assert.equal(settle(), undefined);
  assert.equal(settle(), 'ceiling');
  assert.equal(member.status.graduationRisk, 25);
  for (let week=0; week<5; week++) assert.equal(settle(), undefined);
});

function responseCareer(key) {
  const story = { id:'a', name:'A', key, week:1, detail:'技術練習後' };
  const member = { id:'a', attributes:{dance:11,vocal:12,expression:13,stage_presence:14},
    status:{stamina:80,morale:80,loyalty:60,graduationRisk:25} };
  const state = { members:{allIds:['a'],byId:{a:member}}, meta:{tick:1},
    records:{memberVoices:{stories:[story]},jobHistory:[]}, schedules:{calendar:[]} };
  function advance(week, choice, { training, practice, job, show } = {}) {
    state.meta.tick = week;
    const voiceReply = voiceReplyOptions(state).find(option => option.choice === choice);
    if (choice) assert.ok(voiceReply, choice);
    if (job) state.records.jobHistory.push(job);
    if (show) {
      state.schedules.calendar.push({id:show.id,dateKey:show.date,title:show.title,
        metadata:{voiceMcId:'a',storyWeek:week}, liveSettlement:{performance:{quality:show.quality}}});
      if (show.curtainMc) (member.history ??= {stageLives:[]}).stageLives.push({eventId:show.id,curtainMc:show.curtainMc});
    }
    const result = { recap:[] };
    settleVoiceReplies({voiceReply,plan:{memberId:'a'}}, state, result, training, job?.eventId, practice);
    return result;
  }
  return { story, member, advance, options:()=>voiceReplyOptions(state) };
}

test('a missed interview can be retried and each actual role retains its result and reflection', () => {
  const {story,advance,options} = responseCareer('variety');
  advance(2,'host');
  assert.equal(story.reply.completed,false);
  assert.equal(options().length,0);
  advance(4);
  advance(5,'guest',{job:{eventId:'guest',status:'completed',participantCount:1,quality:81,dateKey:'2026-07-29',title:'訪問'}});
  advance(7);
  advance(8,'host',{job:{eventId:'host',status:'completed',participantCount:1,quality:70,dateKey:'2026-08-19',title:'主持'}});
  const reflection = advance(10).voiceReflection;
  assert.deepEqual(story.reply.followups.map(r=>[r.choice,r.reflectionWeek]),[['guest',7],['host',10]]);
  assert.match(reflection.reply.followups[1].text,/上次我坐嘉賓位/);
  assert.equal(options().length,0);
});

test('learning in chunks and rejoining a phrase compare the same skill across weeks', () => {
  const {story,member,advance} = responseCareer('frustration');
  const training = {memberId:'a',primaryGains:{dance:.2}};
  advance(2,'split',{training,practice:{before:11,after:11.2}});
  advance(4);
  member.attributes.vocal = 9;
  advance(5,'whole',{training,practice:{before:11.2,after:11.4}});
  assert.equal(story.reply.followups[0].skill,'dance');
  assert.match(advance(7).voiceReflection.reply.followups[0].text,/駁返前後/);
});

test('a later career conversation preserves the original decision and can reopen farewell', () => {
  const {story,member,advance,options} = responseCareer('ceiling');
  advance(2,'stay');
  member.status.graduationRisk = 15;
  assert.equal(advance(4).voiceReflection.reply.intent,'stay');
  member.status.graduationRisk = 35;
  advance(5,'prepare');
  advance(7);
  assert.equal(story.reply.intent,'stay');
  assert.equal(story.reply.followups[0].intent,'leave');
  assert.deepEqual(options().map(o=>o.choice),['farewell']);
});

test('a missed curtain slot remains in the journal while the member retries and returns', () => {
  const {story,advance,options} = responseCareer('audience');
  advance(2,'mc',{show:{id:'missed',title:'改陣',date:'2026-07-08'}});
  assert.equal(story.reply.completed,false);
  assert.equal(options()[0].choice,'mc');
  advance(3,'mc',{show:{id:'first',title:'初舞台',date:'2026-07-15',quality:61,curtainMc:{memory:'台邊有掌聲。'}}});
  assert.equal(options()[0].choice,'mc-again');
  advance(4,'mc-again',{show:{id:'next',title:'再登台',date:'2026-07-22',quality:72,curtainMc:{memory:'尾排揮手。'}}});
  advance(5);
  const next = advance(6).voiceReflection.reply.followups[1];
  assert.match(next.text,/再登台.*尾排揮手/);
  assert.equal(options().length,0);
});
