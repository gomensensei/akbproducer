// Full illustrations depict a particular cast. Scenes with playable characters
// use an empty take of the location, including when replaying an older save.
const stagePlates = new Set([
  '01-rehearsal-rest', '02-choreography-review', '04-mv-location-wide', '06-mv-classroom-set',
  '08-producer-meeting', '12-senbatsu-wide', '14-livestream-host', '15-rehearsal-stretch',
  '16-official-social', '17-entertainment-feature', '18-theater-penlights', '19-variety-news-gallery',
  '20-dressing-room-a', '21-dressing-room-b', '26-rehearsal-formation', '27-backstage-doors',
  '30-theater-lobby-marquee', '31-theater-floor-inlay', '35-theater-spotlight', '36-theater-standing-area',
]);

// Character portraits and close-ups share a stage view with room for the cast.
const stageViews = {
  '03-theater-mc':'12-senbatsu-wide',
  '05-mv-location-close':'04-mv-location-wide',
  '11-senbatsu-close':'12-senbatsu-wide',
  '23-kuranoo-megaphone':'15-rehearsal-stretch',
  '24-kuranoo-whistle':'15-rehearsal-stretch',
  '25-mv-classroom-performance':'06-mv-classroom-set',
  '28-backstage-touchup':'27-backstage-doors',
};

export function castBackdrop(scene, thumbnail = false) {
  const id = stageViews[scene] ?? scene;
  const folder = stagePlates.has(id)
    ? (thumbnail ? 'staging/thumbs' : 'staging')
    : (thumbnail ? 'thumbs' : 'flat');
  return './assets/scene-illustrations/' + folder + '/' + encodeURIComponent(id) + (thumbnail ? '.webp' : '.png');
}
