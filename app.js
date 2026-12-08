/**
 * AKB48 Manager / AKB Producer
 * app.js
 *
 * 主幹入口與 tick bundle 組裝器。
 *
 * 責任：
 * 1. 建立或接管唯一的 GameState
 * 2. 組裝 tickEngine 需要的 phase handlers
 * 3. 提供安全 bootstrapping API，讓主幹可在缺少部分 engine 時仍然跑通 tick pipeline
 *
 * 注意：
 * - 本檔不碰 DOM，不做 UI 初始化
 * - 本檔不持有平行世界狀態；所有 phase 仍只讀寫同一份 GameState
 * - finance / live / jobs / crisis 若未實作，會以 fallback handler 安全跳過
 * - UI / artifact 模組只透過 lazy loader 暴露，不在這裡直接初始化
 */

import {
  cloneGameState,
  createInitialGameState,
} from './state/gameState.js';
import {
  DEFAULT_TICK_DAYS,
  TICK_PHASES,
  runWeeklyTick,
} from './engine/tickEngine.js';
import { runTrainingPhase } from './engine/trainingEngine.js';
import { runFanbasePhase } from './engine/fanbaseEngine.js';
import { runConflictPhase } from './engine/conflictEngine.js';
import {
  queueOwnedTikTokDrop,
  queueOwnedYoutubeEpisode,
} from './engine/storyModeEngine.js';
import { runSinglePhase } from './engine/singleEngine.js';
import { runGoodsPhase } from './engine/goodsEngine.js';
import { runScheduleResolutionPhase } from './resolver/scheduleResolver.js';

export const APP_RUNTIME_VERSION = '0.1.0';

export const APP_PHASE_KEYS = Object.freeze(
  TICK_PHASES.filter((phase) => !['preTick', 'fatigue', 'postTick'].includes(phase))
);

export const APP_UI_MODULE_PATHS = Object.freeze({
  appShell: './ui/appShell.js',
  storyDashboard: './ui/storyDashboard.js',
  operationsInbox: './ui/operationsInbox.js',
  weeklyCalendar: './ui/weeklyCalendar.js',
  trendIntelDesk: './ui/trendIntelDesk.js',
  fanbaseAnalytics: './ui/fanbaseAnalytics.js',
  weeklyOperationsPlanner: './ui/weeklyOperationsPlanner.js',
  jobsExecutionPage: './ui/jobsExecutionPage.js',
  campaignTimeline: './ui/campaignTimeline.js',
  promotionRoom: './ui/promotionRoom.js',
  singleProjectStudio: './ui/singleProjectStudio.js',
  chemistryMatrix: './ui/chemistryMatrix.js',
  liveReplayPanel: './ui/liveReplayPanel.js',
  trainingCenter: './ui/trainingCenter.js',
  medicalCenter: './ui/medicalCenter.js',
  staffManagement: './ui/staffManagement.js',
  contractNegotiation: './ui/contractNegotiation.js',
  facilitiesManager: './ui/facilitiesManager.js',
  recruitGraduation: './ui/recruitGraduation.js',
  achievementCollection: './ui/achievementCollection.js',
  recordsHall: './ui/recordsHall.js',
  goodsStudio: './ui/goodsStudio.js',
  financeDesk: './ui/financeDesk.js',
  selectionPanel: './ui/selectionPanel.js',
  memberDirectory: './ui/memberDirectory.js',
  personalityPanel: './ui/personalityPanel.js',
  producerProfile: './ui/producerProfile.js',
  textAdjustmentEditor: './ui/textAdjustmentEditor.js',
});

export const APP_ARTIFACT_MODULE_PATHS = Object.freeze({
  exportPipeline: './artifact/exportPipeline.js',
  ticketRenderer: './artifact/ticketRenderer.js',
  visualAssetRenderer: './artifact/visualAssetRenderer.js',
});

export async function createDefaultTickHandlers(options = {}) {
  const bundle = await buildTickHandlerBundle(options);
  return bundle.handlers;
}

export async function createAppRuntime(options = {}) {
  const bundle = await buildTickHandlerBundle({
    handlerOverrides: options.handlerOverrides,
  });

  const handlers = {
    ...bundle.handlers,
    ...(options.handlers ?? {}),
  };

  const handlerStatus = {
    ...bundle.status,
    ...projectOverrideStatus(options.handlers),
  };

  const gameState = createRuntimeGameState(options);
  const tickDefaults = normalizeTickDefaults(options.tickDefaults);

  return {
    version: APP_RUNTIME_VERSION,
    gameState,
    handlers,
    handlerStatus,
    tickDefaults,
    createTickOptions(overrides = {}) {
      return buildTickOptions(this, overrides);
    },
    runTick(overrides = {}) {
      return runAppTick(this, overrides);
    },
    loadUiModules() {
      return loadUiModuleBundle();
    },
    loadArtifactModules() {
      return loadArtifactModuleBundle();
    },
    queueOwnedYoutubeEpisode(payload = {}) {
      return queueOwnedYoutubeEpisode(this.gameState, payload);
    },
    queueOwnedTikTokDrop(payload = {}) {
      return queueOwnedTikTokDrop(this.gameState, payload);
    },
    getState() {
      return this.gameState;
    },
    setState(nextState, mutate = false) {
      this.gameState = mutate ? nextState : cloneGameState(nextState);
      return this.gameState;
    },
    setHandlers(nextHandlers = {}) {
      this.handlers = {
        ...this.handlers,
        ...nextHandlers,
      };
      this.handlerStatus = {
        ...this.handlerStatus,
        ...projectOverrideStatus(nextHandlers),
      };
      return this.handlers;
    },
  };
}

export function runAppTick(runtime, overrides = {}) {
  if (!runtime || typeof runtime !== 'object') {
    throw new TypeError('runAppTick(runtime) requires a runtime object.');
  }
  if (!runtime.gameState) {
    throw new Error('runAppTick(runtime) requires runtime.gameState.');
  }

  const tickOptions = buildTickOptions(runtime, overrides);
  const result = runWeeklyTick(runtime.gameState, tickOptions);

  runtime.gameState = result.gameState;
  runtime.lastTickContext = result.context;
  runtime.lastTickReport = Array.isArray(result.context?.reports)
    ? result.context.reports
    : [];

  return result;
}

export async function loadUiModuleBundle() {
  const modules = await loadModuleMap(APP_UI_MODULE_PATHS);
  return Object.freeze({
    version: APP_RUNTIME_VERSION,
    ...modules,
  });
}

export async function loadArtifactModuleBundle() {
  const modules = await loadModuleMap(APP_ARTIFACT_MODULE_PATHS);
  return Object.freeze({
    version: APP_RUNTIME_VERSION,
    ...modules,
  });
}

async function buildTickHandlerBundle(options = {}) {
  const handlerOverrides = options.handlerOverrides ?? {};
  const handlers = {
    schedule: runScheduleResolutionPhase,
    training: runTrainingPhase,
    live: createFallbackPhaseHandler(
      'live',
      'engine/liveEngine.js is not present. Phase skipped.'
    ),
    jobs: createFallbackPhaseHandler(
      'jobs',
      'No jobs engine is registered. Phase skipped.'
    ),
    single: runSinglePhase,
    goods: runGoodsPhase,
    conflict: runConflictPhase,
    fanbase: runFanbasePhase,
    finance: createFallbackPhaseHandler(
      'finance',
      'engine/financeEngine.js is not present. Phase skipped.'
    ),
    crisis: createFallbackPhaseHandler(
      'crisis',
      'No crisis engine is registered. Phase skipped.'
    ),
  };

  const status = {
    schedule: createHandlerStatus('runScheduleResolutionPhase', 'active', './resolver/scheduleResolver.js'),
    training: createHandlerStatus('runTrainingPhase', 'active', './engine/trainingEngine.js'),
    live: createHandlerStatus('fallback', 'fallback', './engine/liveEngine.js'),
    jobs: createHandlerStatus('fallback', 'fallback', null),
    single: createHandlerStatus('runSinglePhase', 'active', './engine/singleEngine.js'),
    goods: createHandlerStatus('runGoodsPhase', 'active', './engine/goodsEngine.js'),
    conflict: createHandlerStatus('runConflictPhase', 'active', './engine/conflictEngine.js'),
    fanbase: createHandlerStatus('runFanbasePhase', 'active', './engine/fanbaseEngine.js'),
    finance: createHandlerStatus('fallback', 'fallback', './engine/financeEngine.js'),
    crisis: createHandlerStatus('fallback', 'fallback', null),
  };

  const optionalFinance = await resolveOptionalPhaseHandler({
    phase: 'finance',
    relativePath: './engine/financeEngine.js',
    exportName: 'runFinancePhase',
    fallbackReason: 'engine/financeEngine.js is not present. Phase skipped.',
  });
  handlers.finance = optionalFinance.handler;
  status.finance = optionalFinance.status;

  const optionalLive = await resolveOptionalPhaseHandler({
    phase: 'live',
    relativePath: './engine/liveEngine.js',
    exportName: 'runLivePhase',
    fallbackReason: 'engine/liveEngine.js is not present. Phase skipped.',
  });
  handlers.live = optionalLive.handler;
  status.live = optionalLive.status;

  const optionalJobs = await resolveOptionalPhaseHandler({
    phase: 'jobs',
    relativePath: './engine/jobsEngine.js',
    exportName: 'runJobsPhase',
    fallbackReason: 'engine/jobsEngine.js is not present. Phase skipped.',
  });
  handlers.jobs = optionalJobs.handler;
  status.jobs = optionalJobs.status;

  const optionalCrisis = await resolveOptionalPhaseHandler({
    phase: 'crisis',
    relativePath: './engine/crisisEngine.js',
    exportName: 'runCrisisPhase',
    fallbackReason: 'engine/crisisEngine.js is not present. Phase skipped.',
  });
  handlers.crisis = optionalCrisis.handler;
  status.crisis = optionalCrisis.status;

  Object.entries(handlerOverrides).forEach(([phase, handler]) => {
    if (typeof handler !== 'function') return;
    handlers[phase] = handler;
    status[phase] = createHandlerStatus(
      handler.name || 'customHandler',
      'override',
      'runtime override'
    );
  });

  return {
    handlers,
    status,
  };
}

async function resolveOptionalPhaseHandler({
  phase,
  relativePath,
  exportName,
  fallbackReason,
}) {
  try {
    const moduleUrl = new URL(relativePath, import.meta.url).href;
    const mod = await import(moduleUrl);

    if (typeof mod?.[exportName] === 'function') {
      return {
        handler: mod[exportName],
        status: createHandlerStatus(exportName, 'active', relativePath),
      };
    }

    return {
      handler: createFallbackPhaseHandler(
        phase,
        `${relativePath} loaded but ${exportName} was not exported. Phase skipped.`
      ),
      status: createHandlerStatus('fallback', 'fallback', relativePath),
    };
  } catch (error) {
    return {
      handler: createFallbackPhaseHandler(phase, fallbackReason, error),
      status: createHandlerStatus('fallback', 'fallback', relativePath),
    };
  }
}

function createRuntimeGameState(options = {}) {
  if (options.gameState) {
    return options.mutateInitialState === true
      ? options.gameState
      : cloneGameState(options.gameState);
  }

  const stateOptions = {
    ...(options.stateOptions ?? {}),
  };

  if ('canonicalMembers' in options) {
    stateOptions.canonicalMembers = options.canonicalMembers;
  }
  if ('memberRuntimeSeeds' in options) {
    stateOptions.memberRuntimeSeeds = options.memberRuntimeSeeds;
  }
  if ('memberProfiles' in options) {
    stateOptions.memberProfiles = options.memberProfiles;
  }
  if ('memberAttributesById' in options) {
    stateOptions.memberAttributesById = options.memberAttributesById;
  }
  if ('memberContractsById' in options) {
    stateOptions.memberContractsById = options.memberContractsById;
  }
  if ('staffList' in options) {
    stateOptions.staffList = options.staffList;
  }
  if ('producer' in options) {
    stateOptions.producer = options.producer;
  }

  return createInitialGameState(stateOptions);
}

function buildTickOptions(runtime, overrides = {}) {
  const overrideHandlers = overrides.handlers ?? {};

  return {
    ...runtime.tickDefaults,
    ...overrides,
    tickDays: normalizeTickDays(overrides.tickDays ?? runtime.tickDefaults.tickDays),
    handlers: {
      ...(runtime.handlers ?? {}),
      ...overrideHandlers,
    },
  };
}

function normalizeTickDefaults(tickDefaults = {}) {
  return {
    tickDays: normalizeTickDays(tickDefaults.tickDays),
    skipCrisis: Boolean(tickDefaults.skipCrisis),
    dryRun: Boolean(tickDefaults.dryRun),
    verbose: Boolean(tickDefaults.verbose),
    mutateOriginal: tickDefaults.mutateOriginal === true,
    hooks: tickDefaults.hooks ?? {},
  };
}

function normalizeTickDays(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_TICK_DAYS;
  }
  return Math.max(1, Math.round(parsed));
}

function createFallbackPhaseHandler(phase, reason, error = null) {
  return function fallbackPhaseHandler(gameState, context, report) {
    const warning = `[app] ${phase} fallback: ${reason}`;
    if (report && Array.isArray(report.warnings) && !report.warnings.includes(warning)) {
      report.warnings.push(warning);
    }

    if (report) {
      report.stats = {
        ...(report.stats ?? {}),
        handlerStatus: 'fallback',
        fallbackPhase: phase,
        fallbackReason: reason,
      };
    }

    if (error && context && Array.isArray(context.warnings)) {
      const detail = `[app] Optional ${phase} handler unavailable: ${formatErrorMessage(error)}`;
      if (!context.warnings.includes(detail)) {
        context.warnings.push(detail);
      }
    }

    return {
      delta: {},
      gameState,
    };
  };
}

function createHandlerStatus(handler, mode, source) {
  return {
    handler,
    mode,
    source,
  };
}

function projectOverrideStatus(handlers = {}) {
  return Object.fromEntries(
    Object.entries(handlers)
      .filter(([, handler]) => typeof handler === 'function')
      .map(([phase, handler]) => [
        phase,
        createHandlerStatus(handler.name || 'customHandler', 'override', 'runtime override'),
      ])
  );
}

function formatErrorMessage(error) {
  if (!error) return 'unknown error';
  if (typeof error === 'string') return error;
  return error.message || String(error);
}

async function loadModuleMap(pathMap = {}) {
  const entries = await Promise.all(
    Object.entries(pathMap).map(async ([key, relativePath]) => {
      const moduleUrl = new URL(relativePath, import.meta.url).href;
      const mod = await import(moduleUrl);
      return [key, Object.freeze({ ...mod })];
    })
  );

  return Object.freeze(Object.fromEntries(entries));
}

export default {
  APP_RUNTIME_VERSION,
  APP_PHASE_KEYS,
  APP_UI_MODULE_PATHS,
  APP_ARTIFACT_MODULE_PATHS,
  createAppRuntime,
  createDefaultTickHandlers,
  loadUiModuleBundle,
  loadArtifactModuleBundle,
  runAppTick,
  queueOwnedYoutubeEpisode,
  queueOwnedTikTokDrop,
};
