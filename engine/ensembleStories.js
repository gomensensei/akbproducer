import {audienceStories} from './ensembleAudience.js';
import {businessStories} from './ensembleBusiness.js';
import {stageStories} from './ensembleStage.js';
import {nextCenterPeers} from './centerPeers.js';

// A launch or an authored setlist can be a one-week occasion. Try those
// openings before ones that can use the next ordinary theatre performance.
const stories = [...businessStories, ...stageStories, ...audienceStories];

export function journalEnsembleStories(episodes = []) {
  const storiesById = new Map();
  for (const episode of episodes) {
    for (const scene of episode.scenes ?? []) {
      if (!scene.ensemble) continue;
      const {id, title} = scene.ensemble;
      if (!storiesById.has(id)) storiesById.set(id, {id, title, scenes:[]});
      storiesById.get(id).scenes.push(scene);
    }
  }
  return [...storiesById.values()];
}

export function nextEnsembleScene(draft, state, result, archive) {
  const week = state.meta.tick;
  const tick = week - 1;
  const shows = (state.records.liveHistory ?? []).filter(show =>
    show.tick === tick && show.subtype === 'theater' && ['held','partial'].includes(show.status))
    .map(show => {
      if (show.performerIds) return show;
      const settled = state.schedules?.calendar?.find(entry => entry.id === show.eventId);
      return {...show, performerIds:settled?.availableMemberIds ?? []};
    });
  const releases = (state.records.singleHistory ?? []).filter(single => single.settledAtTick === tick);
  const ctx = {week, shows, releases, draft, state, result};
  const saved = journalEnsembleStories(archive);
  const started = new Map(saved.map(story => [story.id, story]));
  const stamp = (scene, story, part) => ({
    ...scene, chapterWeek:week, chapterDate:state.meta.date, ensemble:{id:story.id, title:story.title, part},
  });
  const canOpen = !state.flags?.runState?.locked && !(week + 2 > state.meta.maxWeeks);
  if (canOpen && releases.length) {
    for (const story of stories) {
      if (!story.launchOnly || started.has(story.id)) continue;
      const scene = story.open(ctx);
      if (scene) return stamp(scene, story, 1);
    }
  }
  const peers = nextCenterPeers(state,saved);
  if (peers) return peers;

  // Give an established cast the next eligible scene after a week apart.
  for (const entry of saved) {
    const [opening, ending] = entry.scenes;
    if (ending || week - opening.chapterWeek < 2) continue;
    const story = stories.find(item => item.id === entry.id);
    const scene = story?.follow(ctx, opening);
    if (scene) return stamp(scene, story, 2);
  }
  // A story opened on the final settlement could never have its second scene.
  if (!canOpen) return null;
  for (const story of stories) {
    if (started.has(story.id)) continue;
    const scene = story.open(ctx);
    if (scene) return stamp(scene, story, 1);
  }
  return null;
}
