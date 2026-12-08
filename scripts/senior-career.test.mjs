import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAppRuntime } from '../app.js';
import { createFullWeekFacade } from '../engine/fullWeekFacade.js';

const canonicalMembers = JSON.parse(readFileSync(new URL('../data/canonicalMembers.json', import.meta.url)));
for (const mentor of [true, false]) {
  test(mentor ? 'promoted pupil takes the microphone' : 'veteran gives her own farewell', async () => {
    const runtime = await createAppRuntime({stateOptions:{canonicalMembers,difficulty:'casual',seed:20261201}});
    let facade = createFullWeekFacade(runtime);
    await facade.setupProducer({name:'劇場',playstyle:'stage'});
    let veteran, lesson;
    for (let week = 1; week <= 22; week++) {
      const brief = facade.getBriefing();
      veteran ??= brief.senior;
      const senior = week === 2 ? 'reduce' : mentor && week >= 6 && !lesson ? 'mentor' : week >= (mentor ? 9 : 17) ? 'farewell' : '';
      const plan = { activity:'light', support:'routine',memberId:brief.focusMembers.find(m=>m.id!==veteran.id).id,
        assessment:week === 1 ? 'perform' : week === 5 ? 'promote' : '', senior };
      const preview = facade.previewPlan(plan);
      assert.ok(preview.valid,preview.errors?.join('、'));
      const result = await facade.resolveWeek(plan);
      const state = runtime.getState();
      const story = state.records.seniorCareer;
      if (week === 2) assert.equal(state.schedules.calendar.filter(show => show.source==='storyMode:autoTheater' && show.metadata.storyWeek===2 && show.memberIds.includes(veteran.id)).length,0);
      if (week === 8) assert.ok(result.recap.some(row => row.label==='生涯後段 · 舞蹈' && !row.text.includes('NaN')));
      if (week === 16) assert.ok(result.recap.some(row => row.label==='生涯後段 · 恢復力'));
      if (story.lessons.length) lesson = story.lessons.at(-1);
      runtime.setState(structuredClone(state),true);
      facade = createFullWeekFacade(runtime);
      if (!state.members.allIds.includes(veteran.id)) break;
    }
    const state = runtime.getState();
    const hall = state.records.hallOfFame.filter(row => row.memberId === veteran.id);
    assert.equal(hall.length,1);
    assert.equal(facade.getBriefing().senior,null);
    assert.equal(state.records.seniorCareer.scenes.at(-1).line,hall[0].farewell.line);
    if (mentor) {
      assert.equal(hall[0].farewell.successorId,state.records.traineeAssessment.memberId);
      assert.ok(hall[0].farewell.line.includes(lesson.date));
    } else assert.equal(hall[0].farewell.speaker,veteran.name);
  });
}


test('career reviews report the member’s own readings without subtracting ability on a birthday schedule',async()=>{
  const {settleSenior} = await import('../engine/seniorCareer.js');
  const member={attributes:{dance:15,recovery:12}};
  const state={members:{allIds:['v'],byId:{v:member}},meta:{tick:1},records:{}};
  const brief={id:'v',name:'甲',age:31};
  for (let week=1;week<=16;week++) {
    state.meta.tick=week;
    if (week===5) member.attributes.dance=16;
    const result={recap:[]};
    settleSenior(state,result,brief,'',null);
    if (week===8) assert.match(result.recap[0].text,/15 → 16/);
    if (week===16) assert.match(result.recap[1].text,/12 → 12/);
  }
  assert.deepEqual(member.attributes,{dance:16,recovery:12});
});
