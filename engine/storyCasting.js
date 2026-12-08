// Count appearances, not lines: a longer reply in the same scene is still one turn.
export function sceneAppearances(episodes = [], currentScenes = []) {
  const counts = new Map();
  function count(scenes) {
    for (const scene of scenes) {
      const cast = new Set(scene.lines.map(line => line.id).filter(Boolean));
      for (const id of cast) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  for (const episode of episodes) count(episode.scenes);
  count(currentScenes);
  return counts;
}

// Begin at a different place each week so equal totals don't favour the roster's first ID.
export function leastShown(members, counts, offset) {
  let choice, lowest = Infinity;
  for (let i = 0; i < members.length; i++) {
    const member = members[(offset + i) % members.length];
    const total = counts.get(member.id) ?? 0;
    if (total < lowest) {
      choice = member;
      lowest = total;
    }
  }
  return choice;
}
