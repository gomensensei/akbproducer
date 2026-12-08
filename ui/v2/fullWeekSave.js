import { GAME_STATE_VERSION } from '../../state/gameState.js';

const DB_NAME = 'akb-producer-full-week';
const STORE = 'checkpoints';
const FORMAT = 1;

export class FullWeekSaveError extends Error {}

export async function openFullWeekSave(difficulty = 'casual', trialSeat = '') {
  const slot = /^[ABC]$/.test(trialSeat) ? 'first-eight-'+trialSeat : difficulty === 'hardcore' ? 'tokyo-dome' : 'career';
  let db;
  try {
    db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Save database is blocked.'));
    });
    db.onversionchange = () => db.close();
    const saved = await transact(db, slot, 'readonly', selectCheckpoint);
    let expectedId = saved.checkpoint?.id ?? null;

    return {
      restored: saved.checkpoint,
      recovered: saved.recovered,
      async write(state, result) {
        const id = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
        try {
          await transact(db, slot, 'readwrite', (record, store) => {
            const { checkpoint } = selectCheckpoint(record);
            if ((checkpoint?.id ?? null) !== expectedId) {
              throw new FullWeekSaveError('另一個分頁已儲存較新進度。請重新整理本頁再繼續。');
            }
            const next = { format: FORMAT, id, state, result };
            if (!isValidCheckpoint(next)) throw new Error('Invalid career state.');
            store.put({ current: next, previous: checkpoint }, slot);
          });
          expectedId = id;
        } catch (error) {
          if (error instanceof FullWeekSaveError) throw error;
          throw new FullWeekSaveError('未能自動儲存，進度維持在上次存檔。請確認瀏覽器允許儲存，再試一次。');
        }
      },
    };
  } catch (error) {
    db?.close();
    if (error instanceof FullWeekSaveError) throw error;
    throw new FullWeekSaveError('未能讀取試玩存檔。請確認瀏覽器允許此網站儲存進度，再試一次。');
  }
}

function transact(db, slot, mode, useRecord) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const store = transaction.objectStore(STORE);
    const request = store.get(slot);
    let result;
    let failure;
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('Save transaction aborted.'));
    request.onsuccess = () => {
      try {
        result = useRecord(request.result, store);
      } catch (error) {
        failure = error;
        transaction.abort();
      }
    };
  });
}

function selectCheckpoint(record) {
  if (record === undefined) return { checkpoint: null, recovered: false };
  if (record?.current?.format > FORMAT || record?.current?.state?.schemaVersion &&
    record.current.state.schemaVersion !== GAME_STATE_VERSION) {
    throw new FullWeekSaveError('試玩存檔版本與目前遊戲不同，請用相容版本開啟。');
  }
  if (isValidCheckpoint(record?.current)) return { checkpoint: record.current, recovered: false };
  if (isValidCheckpoint(record?.previous)) return { checkpoint: record.previous, recovered: true };
  throw new FullWeekSaveError('試玩存檔未能讀取，亦沒有可用備份。');
}

function isValidCheckpoint(checkpoint) {
  if (checkpoint?.format !== FORMAT || typeof checkpoint.id !== 'string') return false;
  const { state, result } = checkpoint;
  if (!state || state.schemaVersion !== GAME_STATE_VERSION || state.meta?.saveVersion !== GAME_STATE_VERSION) return false;
  const { meta, producer, members, schedules, finance, goods } = state;
  return Number.isSafeInteger(meta.tick) && meta.tick >= 0 && Number.isFinite(meta.seed) &&
    typeof meta.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(meta.date) &&
    Number.isFinite(state.global?.funds) && state.global.funds >= 0 &&
    producer?.setup?.completed === true && typeof producer.name === 'string' &&
    Array.isArray(members?.allIds) && members.allIds.length > 0 &&
    members.allIds.every((id) => members.byId?.[id]?.status && members.byId[id]?.queues) &&
    Array.isArray(schedules?.calendar) && Array.isArray(schedules?.goodsProjects) &&
    Array.isArray(goods?.activeProjects) && Array.isArray(finance?.ledger) && Array.isArray(finance?.pending) &&
    Array.isArray(state.records?.tickLogs) && Boolean(state.flags && state.fanbase?.segments) &&
    (result === null || typeof result?.headline === 'string' && Array.isArray(result?.recap));
}
