import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {lastSlotScenes} from '../ui/v2/lastSlotStory.js';
import {resolveStoryArt} from '../ui/v2/storyArtwork.js';

const story = {
  juniorId:'j', juniorName:'後輩姓名', incumbentId:'i', incumbentName:'原位姓名',
  source:{role:'soloMC', title:'首演公演'}, singleTitle:'新單曲', openingWeek:2, decisionTiming:'before-bill',
  show:{date:'2026-07-16', title:'試位公演', juniorAvailable:true}, showWeek:3,
};
const spoken = scenes => scenes.flatMap(scene => scene.lines.map(line => line.text));

test('after-show scenes retain a common heading and put all identity labels outside the dialogue', () => {
  const texts = new Set();
  for (const outcome of ['kept', 'performed', 'replaced', 'missed', 'cancelled']) {
    const [scene] = lastSlotScenes({...story, outcome}, 'afterShow');
    assert.equal(scene.title, '散場之後');
    assert.equal(scene.chapterDate, story.show.date);
    assert.equal(scene.chapterWeek, story.showWeek);
    assert.deepEqual(new Set(scene.lines.map(line => line.id)), new Set(['j', 'i']));
    const dialogue = spoken([scene]).join('\n');
    assert.doesNotMatch(dialogue, /後輩姓名|原位姓名|試位公演|\d/);
    texts.add(dialogue);
  }
  assert.equal(texts.size, 5);
  const absent = {...story, outcome:'replaced', show:{...story.show, juniorAvailable:false}};
  assert.doesNotMatch(spoken(lastSlotScenes(absent, 'afterShow')).join(''), /我喺幕邊/);
  assert.deepEqual(lastSlotScenes(story, 'afterShow'), []);
});

test('release scenes use the actual single credits even when the selected trialist did perform', () => {
  const release = {week:8, title:'唱片', senbatsuIds:['i']};
  const trial = {...story, nomination:'trial', outcome:'performed', selectedId:'j'};
  assert.deepEqual(lastSlotScenes(trial, 'release'), []);
  const scenes = lastSlotScenes({...trial, release}, 'release');
  assert.equal(scenes.length, 2);
  assert.deepEqual(scenes.map(scene => scene.lines[0].id), ['j', 'i']);
  assert.match(scenes[0].lines[0].text, /冇我個名/);
  assert.match(scenes[1].lines[0].text, /我個名嗰頁/);
  const changed = lastSlotScenes({...trial, release:{...release, senbatsuIds:['j']}}, 'release');
  assert.doesNotMatch(changed[0].lines[0].text, /冇我個名/);
  assert.match(changed[1].lines[0].text, /冇我/);
  for (const scene of [...lastSlotScenes(story,'opening'), ...scenes, ...changed]) {
    for (const [beat] of scene.lines.entries()) {
      const art = resolveStoryArt(scene, beat);
      for (const url of [art.background, art.prop].filter(Boolean)) {
        assert.ok(existsSync(new URL('../' + url, import.meta.url)), url);
      }
    }
  }
});
