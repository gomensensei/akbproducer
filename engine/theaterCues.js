// Resolve names against the cast that actually performed, including any reserves.
const nameKey = name => String(name ?? '').normalize('NFKC').replace(/\s+/g,'').toLowerCase();

export function theaterCues(lines, cast, hostId) {
  const cues = [];
  const defaultHost = cast.find(member => member.id === hostId) ?? cast[0];
  let songs = 0, encoreSongs = 0, encore = false;
  function song(title) {
    const order = ++songs;
    const code = encore ? 'EN' + (++encoreSongs) : 'M' + order;
    cues.push({kind:'song', title, code, step:order, encore});
  }
  function call() {
    encore = true;
    cues.push({kind:'encore', title:'觀眾安可呼聲', code:'ENCORE', step:songs, encore});
  }
  cues.push({kind:'opening', title:'開場', code:'OPEN', step:0});
  for (const raw of lines.length ? lines : ['全員走位','MC','安可']) {
    const line = raw.normalize('NFKC').trim();
    const mc = /^MC(?:\s*\d+)?(?:\s*[:(（・\-]\s*|\s+|$)(.*)$/i.exec(line);
    if (mc) {
      const requested = nameKey(mc[1].replace(/[)）]$/,''));
      const named = requested && cast.find(m => [m.name,m.alias,m.id].some(s => nameKey(s) === requested));
      const host = named || defaultHost;
      cues.push({kind:'mc', code:'MC', title:raw, step:songs, encore, speakerId:host?.id});
      continue;
    }
    const encoreLine = /^(?:安可(?:曲)?|アンコール|ENCORE)(?:\s*[:・\-]\s*(.+))?$/i.exec(line);
    if (encoreLine) {
      call();
      if (encoreLine[1]) song(encoreLine[1]);
    } else {
      const numbered = /^EN\s*\d+[.、:・\-\s]+(.+)$/i.exec(line);
      if (numbered && !encore) call();
      song(numbered ? numbered[1] : raw);
    }
  }
  cues.push({kind:'bow', title:'謝幕', code:'FIN', step:songs, encore});
  return cues;
}

// Replay, the producer's notes and the after-show scene share the settled cast and host.
export function settledTheaterProgram(state,show,previous=state) {
  const cast=(show.performerIds ?? []).map(id=>{
    const profile=(state.members.byId[id] ?? previous.members.byId[id])?.profile;
    return {id,name:profile?.name_ja || id,alias:profile?.name_zh_hk};
  });
  const entry=state.schedules?.calendar?.find(e=>e.id===show.eventId);
  const incident=state.records.liveIncidents?.find(e=>e.eventId===show.eventId && e.type==='mc_slip');
  const songs=Array.isArray(show.setlist)?show.setlist:String(show.setlist || show.printedSetlist || '').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  const cues=theaterCues(songs,cast,entry?.metadata?.voiceMcId || incident?.targetMemberId);
  for (const part of show.songParts ?? []) {
    const cue=cues.find(c=>c.kind==='song' && c.step===part.step && c.title===part.title);
    if (cue && part.performed) cue.songPart=part;
  }
  return {cast,cues};
}

// A blank setlist uses stock stage directions in playback. Only a printed
// song title can be remembered in a later conversation.
export function namedSetlistSongs(setlist) {
  const rows = Array.isArray(setlist) ? setlist : (setlist || '').split(/\r?\n/);
  const lines = rows.map(row => row.trim()).filter(Boolean);
  return lines.length ? theaterCues(lines, []).filter(cue => cue.kind === 'song').map(cue => cue.title) : [];
}

const cueStyle = {
  opening:['開場','wave'], song:['全員走位','chorus'], mc:['MC','talk'], encore:['安可','wave'], bow:['謝幕','nod'],
};

export function stageScene(base, cue, metrics) {
  const [stage,action] = cueStyle[cue.kind];
  return {...base, stage, action, cue, speakerId:cue.speakerId,
    outfit:cue.encore ? 'theater_popstar' : 'theater', metrics};
}

// Earlier weekly reports kept the setlist on the final curtain only.
export function restoreTheaterCues(scenes) {
  const restored = [];
  for (let i=0; i<scenes.length; i++) {
    const scene = scenes[i];
    const old = !scene.cue && scene.stage === '開場' && scenes.slice(i,i+5);
    if (old && old.map(s => s.stage).join('/') === '開場/全員走位/MC/安可/謝幕' &&
        old.every(s => s.title === scene.title && s.date === scene.date)) {
      for (const cue of theaterCues(old[4].setlist ?? [],scene.cast,old[2].speakerId)) {
        const template = old.find(s => s.stage === cueStyle[cue.kind][0]);
        restored.push(stageScene(template,cue,template.metrics));
      }
      i += 4;
    } else restored.push(scene);
  }
  return restored;
}
