import { readFile } from 'node:fs/promises';
import { createInitialGameState } from './state/gameState.js';
import { runWeeklyTick } from './engine/tickEngine.js';
import { createDefaultTickHandlers } from './app.js';

const canonicalMembers = JSON.parse(
  await readFile(new URL('./data/canonicalMembers.json', import.meta.url), 'utf8')
);
const state = createInitialGameState({ canonicalMembers });
const handlers = await createDefaultTickHandlers();

const result = runWeeklyTick(state, { handlers });

console.log('Tick complete');
console.log(JSON.stringify({
  consequenceSummary: result.context?.consequenceSummary ?? null,
  reports: result.context?.reports ?? result.report ?? null,
}, null, 2));
