import assert from 'node:assert/strict';
import {randomInt} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createAppRuntime} from '../app.js';
import {createFullWeekFacade} from '../engine/fullWeekFacade.js';
import {journalEnsembleStories} from '../engine/ensembleStories.js';

const output = new URL('../output/center-peers/',import.meta.url);
const members = JSON.parse(readFileSync(new URL('../data/canonicalMembers.json',import.meta.url)));
const runtime = await createAppRuntime({stateOptions:{canonicalMembers:members,difficulty:'hardcore',seed:20261206}});
const planner = createFullWeekFacade(runtime);
await planner.setupProducer({name:'阿澄',playstyle:'stage'});
const song = '窗邊留咗位';
const arc = state => journalEnsembleStories(state.records.weeklyEpisodes).find(story => story.id === 'center-peers');
async function play(planner,change) {
  const brief = planner.getBriefing();
  const plan = {memberId:brief.focusMembers[0].id,activity:'light',support:'routine',...change?.(brief)};
  const preview = planner.previewPlan(plan);
  assert.ok(preview.valid,'W'+brief.week+' '+preview.errors?.join(' '));
  return planner.resolveWeek(plan);
}
while (runtime.getState().meta.tick < 22) await play(planner);
const checkpoint = JSON.stringify(runtime.getState());
const opening = arc(runtime.getState()).scenes;
assert.equal(opening.length,2);
const pair = opening[0].memory.pair;
const cards = [];
for (const [index,person] of pair.entries()) {
  const selection = await createAppRuntime({gameState:JSON.parse(checkpoint)});
  const planner = createFullWeekFacade(selection);
  await play(planner,b => {
    const eligible = b.singleMembers.map(m=>m.id);
    assert.ok(pair.every(p=>eligible.includes(p.id)));
    const cast = [...pair.map(p=>p.id),...eligible.filter(id=>!pair.some(p=>p.id===id)).slice(0,6)];
    return {singleTitle:song,singleCast:cast,singleCenter:person.id};
  });
  while (selection.getState().meta.tick < 29) await play(planner);
  const chosen = arc(selection.getState()).scenes.at(-1).memory.release;
  assert.equal(chosen.centerId,person.id);
  assert.equal(chosen.title,song);
  for (const encore of [false,true]) {
    const branch = await createAppRuntime({gameState:selection.getState()});
    const p = createFullWeekFacade(branch);
    let staged = false;
    let result;
    while (!arc(branch.getState()).scenes.at(-1).memory.ended && branch.getState().meta.tick < 52) {
      result = await play(p,b => {
        if (staged) return {};
        for (const slot of b.weekProgram) {
          const free = b.focusMembers.map(m=>m.id).filter(id=>!b.liveUnavailable[slot.date].includes(id));
          if (slot.date===b.weekDates.at(-1) || free.length<8 || !pair.every(person=>free.includes(person.id))) continue;
          const cast = [...pair.map(p=>p.id),...free.filter(id=>!pair.some(p=>p.id===id)).slice(0,6)];
          return {liveDate:slot.date,liveSize:8,liveCast:cast,setlist:encore ? '樓梯燈\nMC\n安可：'+song : song+'\nMC\n安可：樓梯燈'};
        }
        return {};
      });
      staged ||= branch.getState().records.liveHistory.some(row=>row.tick>=29 && row.setlist?.includes(song) &&
        ['partial','held'].includes(row.status) && pair.every(person=>row.performerIds?.includes(person.id)));
    }
    assert.ok(staged);
    const scenes = arc(branch.getState()).scenes;
    assert.equal(scenes.length,5);
    if (!cards.length && process.argv[2]) writeFileSync(process.argv[2],JSON.stringify({state:branch.getState(),result}));
    cards.push({answer:(index?'聽吸氣':'數拍子')+'做 C ／ '+(encore?'安可':'開場'),scenes});
    console.log('完成一條分線，第',scenes.at(-1).chapterWeek,'週');
  }
}
for (let i=cards.length-1;i>0;i--) {
  const j = randomInt(i+1);
  [cards[i],cards[j]] = [cards[j],cards[i]];
}
mkdirSync(output,{recursive:true});
const labels = ['甲','乙','丙','丁'];
const blind = ['# 散場盲讀','','兩位同期，一位習慣數拍，一位習慣聽人吸氣。每段估兩樣：邊位做 C？嗰首歌放喺開場定安可？',''];
const answers = [];
for (const [i,card] of cards.entries()) {
  blind.push('## '+labels[i],'',...card.scenes.at(-1).lines.map(l=>'「'+l.text+'」\n'));
  answers.push(labels[i]+' · '+card.answer);
}
writeFileSync(new URL('散場盲讀.md',output),blind.join('\n'));
writeFileSync(new URL('對照.md',output),'# 同一存檔分線對照\n\n'+answers.join('\n\n')+'\n');
const script = ['# 數到七，等你吸氣','','同一個第 22 週存檔出發，以下收錄其中一條完整路線。',''];
for (const scene of cards[0].scenes) {
  script.push('## 第 '+scene.chapterWeek+' 週 · '+scene.title,'',...scene.lines.map(l=>'**'+l.name+'**　'+l.text+'\n'));
}
writeFileSync(new URL('五幕劇本.md',output),script.join('\n'));
