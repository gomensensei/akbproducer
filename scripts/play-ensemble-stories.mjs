import assert from 'node:assert/strict';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createAppRuntime} from '../app.js';
import {createFullWeekFacade} from '../engine/fullWeekFacade.js';
import {journalEnsembleStories} from '../engine/ensembleStories.js';

const canonicalMembers = JSON.parse(readFileSync(new URL('../data/canonicalMembers.json', import.meta.url)));
const runtime = await createAppRuntime({stateOptions:{canonicalMembers, difficulty:'casual', seed:20261206}});
const facade = createFullWeekFacade(runtime);
await facade.setupProducer({name:'阿禾', playstyle:'stage'});
const single = '慢一班車';
let result;
let stories = [];
let secondWeek;

async function playWeek(planner, song, omitId) {
  const brief = planner.getBriefing();
  const focus = brief.focusMembers[0];
  const plan = {memberId:focus.id, activity:'light', support:'routine'};
  if (brief.week === 1) {
    const cast = brief.singleMembers.slice(0, 8).map(person => person.id);
    Object.assign(plan, {singleTitle:single, singleCast:cast, singleCenter:cast[0],
      startGoods:true, goodsSample:'photo', goodsMember:focus.id});
  }
  // Keep the same working company while respecting each week's existing bookings.
  for (const slot of brief.weekProgram) {
    if (slot.date === brief.weekDates.at(-1)) continue;
    const available = brief.focusMembers.filter(person => person.id !== omitId && !brief.liveUnavailable[slot.date].includes(person.id));
    if (available.length < 8) continue;
    Object.assign(plan, {liveDate:slot.date, liveCast:available.slice(0,8).map(person => person.id), liveSize:8,
      setlist:['MC', song, '安可：落雨都行'].join('\n')});
    break;
  }
  const preview = planner.previewPlan(plan);
  assert.ok(preview.valid, 'W'+brief.week+' '+preview.errors?.join(' '));
  return planner.resolveWeek(plan);
}

for (let week = 1; week <= 30 && stories.filter(story => story.scenes.length === 2).length < 6; week++) {
  result = await playWeek(facade, single);
  if (week === 2) secondWeek = JSON.parse(JSON.stringify(runtime.getState()));
  const scene = result.weeklyEpisode.scenes.find(scene => scene.ensemble);
  if (scene) console.log('W'+week, scene.ensemble.title, scene.ensemble.part, scene.title);
  stories = journalEnsembleStories(runtime.getState().records.weeklyEpisodes);
}

assert.equal(stories.length,6);
assert.ok(stories.every(story => story.scenes.length === 2 && story.scenes[1].chapterWeek >= story.scenes[0].chapterWeek + 2));
const output = new URL('../output/ensemble-stories/', import.meta.url);
mkdirSync(output, {recursive:true});
const manuscript = [
  '# 劇場群像', '',
  '阿禾做製作人嗰季，出咗首《慢一班車》。以下十二幕按人物編排，幕旁嘅週數係呢一局真正遇見佢哋嘅時間。', '',
];
function addScene(scene) {
  manuscript.push('### 第 '+scene.chapterWeek+' 週 · '+scene.title, '');
  if (scene.detail) manuscript.push('*'+scene.detail+'*', '');
  for (const line of scene.lines) manuscript.push('**'+line.name+'**　'+line.text, '');
}
for (const story of stories) {
  manuscript.push('## '+story.title, '');
  story.scenes.forEach(addScene);
}
// Return to the same saved week. Only the playable cast and setlist change.
const alternate = await createAppRuntime({gameState:secondWeek});
const alternatePlanner = createFullWeekFacade(alternate);
const writer = stories.find(story => story.id === 'lunch-note').scenes[0].memory.author;
for (let week = 3; week <= 7; week++) await playWeek(alternatePlanner, '借把遮', writer.id);
const alternatives = journalEnsembleStories(alternate.getState().records.weeklyEpisodes);
manuscript.push('## 同一份存檔，另外三個收尾', '',
  '返到第二週散場。之後幾場，阿禾畀寫笑話嗰位休一休，拍檔照上，曲序換咗《借把遮》。', '');
for (const [id, title] of [['lunch-note','張紙平住返嚟'],['left-ear','冇排嗰首歌嗰晚'],['radio-dedication','電話入面張凳']]) {
  const story = alternatives.find(story => story.id === id);
  const ending = story?.scenes[1];
  assert.equal(ending?.title, title);
  assert.notDeepEqual(ending.lines, stories.find(story => story.id === id).scenes[1].lines);
  manuscript.push('**《'+story.title+'》**', '');
  addScene(ending);
}
writeFileSync(new URL('劇場群像.md',output), manuscript.join('\n'));
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({state:runtime.getState(),result}));
