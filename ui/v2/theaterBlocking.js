const formations = ['交錯雙排','中央箭形','左右分翼','斜線交錯'];

// Coordinates are from the audience's point of view. Badges stay with a performer
// while her row and left-to-right slot change with the choreography.
export function theaterBlocking(cast, cue) {
  if (!cast.length) return null;
  const n = cast.length;
  const step = Math.max(0, cue.step - 1);
  const shape = cue.kind === 'song' ? step % formations.length : 0;
  const offset = (step * (n > 8 ? 5 : 3)) % n;
  const castOrder = cast.map((member,i) => ({id:String(member.id), name:member.name, number:i+1}));
  const lineup = castOrder.slice(offset).concat(castOrder.slice(0,offset));
  const host = cue.kind === 'mc' && lineup.find(person => person.id === String(cue.speakerId));
  if (host) lineup.push(...lineup.splice(lineup.indexOf(host),1));

  const half = Math.ceil(n/2);
  const side = Math.round(n/3);
  let counts = [half,n-half];
  if (host) counts = [half,n-half-1,1];
  else if (shape === 1) counts = [half,Math.round((n-half)*.62),n-half-Math.round((n-half)*.62)];
  else if (shape === 3) counts = [side,n-2*side,side];
  counts = counts.filter(size => size > 0);
  let index = 0;
  const rows = counts.map((count,r) => {
    const last = r === counts.length-1;
    const row = last ? (host ? '台前' : '前排') : r === 0 ? '後排' : '中排';
    const places = Array.from({length:count}, (_,col) => {
      const centered = (col+.5)/count-.5;
      let x = 50 + centered * (counts.length === 2 ? 94 : 88);
      // Keep the apron free during songs so even a front-centre MC takes a
      // visible step towards the audience to collect the microphone.
      const depth = counts.length === 3 ? [60,34,host ? 1 : 11][r] : [46,11][r];
      let foot = depth;
      if (host && row === '中排') {
        const leftCount = Math.ceil(count / 2);
        x = col < leftCount ? 5 + (col+.5)*34/leftCount : 61 + (col-leftCount+.5)*34/(count-leftCount);
      } else if (shape === 1) {
        x = 50 + centered * [97,76,62][r];
        foot += Math.abs(centered)*8;
      } else if (shape === 2) {
        x = 50 + centered*78 + (centered < 0 ? -6 : 6);
        foot += (r % 2 ? 1 : -1) * centered * 12;
      } else if (shape === 3) {
        x += (r-1)*3;
        foot += centered*14;
      } else if (!host && count > 1) x += last ? 1 : -1;
      const height = counts.length === 3 ? [35,39,host ? 49 : 42][r] : [46,53][r];
      return {...lineup[index++], x, foot, height, layer:r+1, slot:col+1, row};
    });
    return {row,places};
  });
  return {name:host ? '台前接咪' : cue.kind === 'song' ? formations[shape] : '全員列隊', rows};
}
