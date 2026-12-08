import { createAppRuntime } from '../../app.js';
import { createCozyBusinessFacade } from '../../engine/cozyBusinessFacade.js';
import { createCozyWeekFacade } from '../../engine/cozyWeekFacade.js';
import { createFullWeekFacade } from '../../engine/fullWeekFacade.js';
import { reconcileAchievementTiming } from '../../engine/achievementEngine.js';
import { createAppV2 } from './appV2.js';
import { FullWeekSaveError, openFullWeekSave } from './fullWeekSave.js';
import { createMemberVisualPilotManifest } from './memberVisualPilot.js?v=cozy-v2-sprites-20260820';
import { createSceneDirector } from './sceneDirector.js?v=cozy-v2-sprites-20260820';

const target = document.getElementById('app');

bootstrap().catch((error) => {
  console.error('[AKB Producer V2] bootstrap failed', error);
  if (!target) return;
  target.innerHTML = `
    <section class="v2-boot-error" role="alert">
      <p data-v2-boot-message>製作人辦公室暫時未能開啟。</p>
      <button type="button" data-v2-retry>再試一次</button>

    </section>
  `;
  if (error instanceof FullWeekSaveError) {
    target.querySelector('[data-v2-boot-message]').textContent = error.message;
  }
  target.querySelector('[data-v2-retry]')?.addEventListener('click', () => location.reload());
});

async function bootstrap() {
  if (!target) throw new Error('Missing #app mount target.');

  const response = await fetch(new URL('../../data/canonicalMembers.json', import.meta.url));
  if (!response.ok) {
    throw new Error(`Member data request failed with HTTP ${response.status}.`);
  }
  const canonicalMembers = await response.json();
  const mode = new URL(location.href).searchParams.get('mode');
  const seat = new URL(location.href).searchParams.get('first-eight');
  const trial = mode === 'dome' && /^[ABC]$/.test(seat)
    ? (await import('./firstEightTrial.js')).createTrial(seat) : null;
  const difficulty = mode === 'dome' ? 'hardcore' : 'casual';
  const fullWeek = mode !== 'cozy';
  const runtime = await createAppRuntime({
    stateOptions: {
      canonicalMembers,
      difficulty,
      ...(trial ? {seed:919} : {}),
    },
  });
  const save = fullWeek ? await openFullWeekSave(difficulty,trial ? seat : '') : null;
  if (save?.restored) {
    reconcileAchievementTiming(save.restored.state);
    runtime.setState(save.restored.state, true);
    runtime.lastTickReport = runtime.gameState.records.tickLogs.at(-1)?.phaseReports ?? [];
  }
  const core = fullWeek ? createFullWeekFacade(runtime, { save:trial ? trial.recordSave(save) : save }) : createCozyWeekFacade(runtime);
  const facade = trial ? trial.observe(core,runtime) : core;
  const businessFacade = fullWeek ? null : createCozyBusinessFacade(runtime);
  const memberState = runtime.gameState?.members;
  const members = Array.isArray(memberState?.allIds)
    ? memberState.allIds.map((memberId) => memberState.byId?.[memberId]).filter(Boolean)
    : canonicalMembers;
  const memberVisualManifest = createMemberVisualPilotManifest(members);
  const sceneDirector = createSceneDirector({ members, assetManifest: memberVisualManifest });
  const app = await createAppV2({
    target,
    runtime,
    facade,
    businessFacade,
    sceneDirector,
    members,
    fullWeek,
    careerMode: fullWeek ? difficulty : null,
    restoredResult: save?.restored?.result ?? null,
    recoveredSave: save?.recovered ?? false,
    fullWeekUrl: fullWeek ? '' : './index.html?mode=full-week',
  });

  globalThis.akbRuntimeV2 = runtime;
  globalThis.akbCozyFacade = facade;
  globalThis.akbCozyBusinessFacade = businessFacade;
  globalThis.akbSceneDirector = sceneDirector;
  globalThis.akbMemberVisualPilot = memberVisualManifest;
  globalThis.akbAppV2 = app;
  trial?.start(runtime);
}
