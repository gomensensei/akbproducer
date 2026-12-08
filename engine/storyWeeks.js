import {theaterCues} from './theaterCues.js';

export function isPlayerTheaterShow(show) {
  return show.subtype === 'theater' && show.eventId?.startsWith('v2_full_week_live_') &&
    ['partial','held'].includes(show.status);
}

export function latestPlayerSingle(state, fromTick) {
  return state.records.singleHistory?.findLast(row => {
    const match = /^v2_full_week_single_(\d+)$/.exec(row.id);
    return match && Number(match[1]) >= fromTick && row.settledAtTick < state.meta.tick;
  });
}

export function pairSongPlacement(state, release, pair, fromTick = 0) {
  if (!release) return 'unheard';
  const rowsOf = setlist => (Array.isArray(setlist) ? setlist : String(setlist ?? '').split(/\r?\n/))
    .map(s=>s.trim()).filter(Boolean);
  const show = state.records.liveHistory?.findLast(row => isPlayerTheaterShow(row) &&
    row.tick >= fromTick && row.tick > release.settledAtTick && row.tick < state.meta.tick &&
    pair.every(p => row.performerIds?.includes(p.id)) && rowsOf(row.setlist).length);
  if (!show) return 'unheard';
  return placedSong(rowsOf(show.setlist),release.title);
}

export function placedSong(rows,title) {
  const songs = theaterCues(rows, []).filter(cue => cue.kind === 'song');
  const cue = songs.find(c => c.title.normalize('NFKC').trim() === title.normalize('NFKC').trim());
  if (!cue) return 'omitted';
  return cue.encore ? 'encore' : cue === songs[0] ? 'opening' : 'middle';
}

export function collectStoryWeeks(state, opening, saved, endWeek, draft) {
  const pair = opening.memory.pair;
  const weeks = {...saved?.weeks};
  const start = opening.chapterWeek;
  function add(week, field, receipt) {
    if (!Number.isSafeInteger(week) || week <= start || week > endWeek || week > state.meta.tick) return;
    weeks[week] = {...weeks[week], [field]:receipt};
  }
  for (const show of state.records.liveHistory ?? []) {
    if (isPlayerTheaterShow(show) && pair.every(p => show.performerIds?.includes(p.id))) {
      add(show.tick + 1, 'stage', {date:show.dateKey, title:show.title, eventId:show.eventId});
    }
  }
  for (const job of state.records.jobHistory ?? []) {
    if (!job.eventId?.startsWith('v2_full_week_content_') || job.status !== 'completed' || job.participantCount !== 1) continue;
    const person = pair.find(p => job.memberIds?.includes(p.id));
    if (person) add(job.tick + 1, 'mic', {id:person.id, date:job.dateKey, title:job.title});
  }
  // Older saves may have a full-day calendar booking but no notebook yet.
  if (!saved && opening.chapterDate) {
    for (const entry of state.schedules?.calendar ?? []) {
      if (!entry.metadata?.fullDay || entry.subtype !== 'recoveryblock' || entry.metadata.calendarSlot !== 'pm' ||
          entry.status === 'cancelled' || !entry.dateKey) continue;
      const person = pair.find(p => entry.memberIds?.includes(p.id));
      const days = (Date.parse(entry.dateKey) - Date.parse(opening.chapterDate)) / 86400000;
      if (person && Number.isFinite(days)) add(start + Math.floor(days / 7) + 1, 'rest', {id:person.id,date:entry.dateKey});
    }
  }
  for (const project of state.records.quarterShows ?? []) {
    for (const entry of project.entries) {
      const person = pair.find(p => entry.removed?.includes(p.id));
      if (person) add(entry.week, 'release', {id:person.id, date:entry.date, title:project.title});
      if (entry.cast && pair.every(p => entry.cast.includes(p.id)) && project.pair.every(id => pair.some(p => p.id === id))) {
        add(entry.week,'quarter',{title:project.title, song:project.song, date:entry.date});
      }
    }
  }
  if (draft?.plan.support === 'full-rest' && draft.restDate && pair.some(p => p.id === draft.plan.memberId)) {
    add(state.meta.tick, 'rest', {id:draft.plan.memberId,date:draft.restDate});
  }
  return {pair,start,weeks};
}

export function measures(book) {
  const weeks = Object.values(book.weeks);
  return {
    shared:weeks.filter(w => w.stage).length,
    mic:weeks.filter(w => w.mic).length,
    lastMic:weeks.findLast(w => w.mic)?.mic,
    space:weeks.filter(w => w.rest || w.release).length,
    lastSpace:weeks.findLast(w => w.rest || w.release),
    quarter:weeks.findLast(w => w.quarter)?.quarter,
  };
}

