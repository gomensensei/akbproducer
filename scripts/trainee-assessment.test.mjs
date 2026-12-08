import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAppRuntime } from '../app.js';
import { createFullWeekFacade } from '../engine/fullWeekFacade.js';

const canonicalMembers = JSON.parse(readFileSync(new URL('../data/canonicalMembers.json', import.meta.url)));
for (const choice of ['perform', 'recast']) {
  test(choice + ' survives reload and has its own assessment', async () => {
    const runtime = await createAppRuntime({ stateOptions: { canonicalMembers, difficulty: 'casual', seed: 20261201 } });
    let checkpoint;
    const save = { write(state, result) { checkpoint = structuredClone({state, result}); } };
    let facade = createFullWeekFacade(runtime, {save});
    await facade.setupProducer({ name:'考察', playstyle:'stage' });
    for (let week = 1; week <= 8; week++) {
      const brief = facade.getBriefing();
      const assessment = week === 1 ? choice : brief.assessment?.phase === 'encore' ? 'encore' :
        brief.assessment?.phase === 'candidate' ? (week === 5 ? 'defer' : 'promote') : '';
      const plan = { activity:'light', support:'routine', memberId:brief.focusMembers[0].id, assessment };
      const preview = facade.previewPlan(plan);
      assert.ok(preview.valid, preview.errors?.join('、'));
      if (week === 1) assert.equal(runtime.getState().records.traineeAssessment, undefined);
      const result = await facade.resolveWeek(plan);
      const story = checkpoint.state.records.traineeAssessment;
      if (week === 1) {
        assert.equal(story.appeared, choice === 'perform');
        assert.equal(story.choice, choice);
        runtime.setState(structuredClone(checkpoint.state), true);
        facade = createFullWeekFacade(runtime, {save});
      }
      if (week === 4) {
        assert.equal(result.assessmentScene.speaker, '總監督');
        assert.match(result.assessmentScene.line, choice === 'perform' ? /推薦佢入昇格候選/ : /決定改陣/);
        assert.ok(result.assessmentScene.line.includes(story.name));
      }
      if (week === 4) {
        const old = structuredClone(checkpoint.state);
        delete old.records.traineeAssessment.phase;
        runtime.setState(old, true);
        facade = createFullWeekFacade(runtime, {save});
      }
      if (assessment === 'defer') {
        assert.equal(story.phase, 'candidate');
        assert.notEqual(checkpoint.state.members.byId[story.memberId].profile.membership, 'regular');
      }
      if (assessment === 'encore') {
        const encore = story.encores.at(-1);
        assert.equal(encore.appeared, true);
        assert.ok(Number.isFinite(encore.quality));
      }
      if (assessment === 'promote') {
        assert.match(result.assessmentScene.line, choice === 'perform' ? /差啲唔記得/ : /錄低/);
        assert.equal(checkpoint.state.members.byId[story.memberId].profile.membership, 'regular');
        runtime.setState(structuredClone(checkpoint.state), true);
        facade = createFullWeekFacade(runtime, {save});
      }
      if (week === 8) {
        assert.equal(story.phase, 'promoted');
        assert.equal(story.scenes.filter(s => s.title === '20期正式昇格發表').length, 1);
        assert.equal(facade.getBriefing().assessment, null);
      }
    }
  });
}
