import test from 'node:test';
import assert from 'node:assert/strict';
import { theaterCues, restoreTheaterCues } from '../engine/theaterCues.js';
import { theaterBlocking } from '../ui/v2/theaterBlocking.js';

const cast = Array.from({length:16},(_,i) => ({id:String(i+1),name:'成員 '+(i+1)}));
test('repeat songs keep separate cues and the MC uses the final cast', () => {
  const cues = theaterCues(['歌 A','MC：成員 12','歌 A','MC：成員99','EN01. 歌 B','EN02. 歌 C'],cast,'3');
  assert.deepEqual(cues.map(c => c.code),['OPEN','M1','MC','M2','MC','ENCORE','EN1','EN2','FIN']);
  assert.deepEqual(cues.filter(c => c.kind === 'mc').map(c => c.speakerId),['12','3']);
  assert.deepEqual(cues.filter(c => c.kind === 'song').map(c => c.title),['歌 A','歌 A','歌 B','歌 C']);
  assert.ok(!theaterCues(['歌 A','歌 B'],cast).some(c => c.kind === 'encore'));
});

test('old reports restore custom cue order once and leave adjacent work intact', () => {
  const old = ['開場','全員走位','MC','安可','謝幕'].map(stage => ({stage,title:'RESET',date:'2026-07-02',cast,metrics:[]}));
  old[2].speakerId = '4';
  old[4].setlist = ['第一首','第二首','MC','安可','最後一首'];
  const nextJob = {title:'錄影'};
  const scenes = restoreTheaterCues([...old,nextJob]);
  assert.deepEqual(scenes.slice(0,-1).map(s => s.cue.code),['OPEN','M1','M2','MC','ENCORE','EN1','FIN']);
  assert.equal(scenes[3].speakerId,'4');
  assert.equal(scenes.at(-1),nextJob);
  assert.deepEqual(restoreTheaterCues(scenes),scenes);
});

for (const size of [8,16]) test(size+' performers keep their numbers and every MC advances to the apron', () => {
  const members = cast.slice(0,size);
  for (let step=1;step<=5;step++) {
    const song = theaterBlocking(members,{kind:'song',step}).rows.flatMap(r => r.places);
    assert.deepEqual(song.map(p => p.id).sort(),members.map(m => m.id).sort());
    for (const member of members) {
      const mc = theaterBlocking(members,{kind:'mc',step,speakerId:member.id}).rows.at(-1).places;
      const original = song.find(p => p.id === member.id);
      assert.deepEqual(mc.map(p => p.id),[member.id]);
      assert.equal(mc[0].number,original.number);
      assert.equal(mc[0].x,50);
      assert.ok(mc[0].foot < original.foot);
    }
  }
});
