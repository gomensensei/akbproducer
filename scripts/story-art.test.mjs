import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {everydayVignettes} from '../engine/everydayVignettes.js';
import {additionalWeeklySketches} from '../engine/additionalWeeklySketches.js';
import {resolveStoryArt} from '../ui/v2/storyArtwork.js';
import {castBackdrop} from '../ui/v2/sceneBackdrop.js';

function file(url) {
  return new URL('../' + url.replace(/^\.\//, ''), import.meta.url);
}

test('saved everyday stories and their sequels retain the specifically assigned theatre and rehearsal cameras', () => {
  const rows = [
    ...everydayVignettes.map(([key,,background,prop]) => ({key, background, prop})),
    ...additionalWeeklySketches,
  ];
  for (const scene of rows) {
    for (const key of [scene.key, scene.key+'-return', scene.key+'-sequel']) {
      for (const thumbnail of [false, true]) {
        const art = resolveStoryArt({...scene, key}, 0, {thumbnail});
        assert.ok(existsSync(file(art.background)), key);
        if (scene.background !== '22-akihabara-exterior') {
          assert.equal(art.background.split('/').at(-1), scene.background + (thumbnail ? '.webp' : '.png'), key);
        }
        for (let beat=0; beat<4; beat++) {
          const {prop} = resolveStoryArt({...scene, key}, beat);
          if (prop) assert.ok(existsSync(file(prop)), key+' '+prop);
        }
      }
    }
  }
});

test('props change on the spoken reveal and replay correctly when stepping backward', () => {
  const scene = {key:'taiyaki', background:'22-akihabara-exterior', prop:'photo'};
  for (const [beat, id] of [[0,'taiyaki'], [1,'taiyaki-bitten'], [2,'taiyaki-bitten'], [0,'taiyaki']]) {
    assert.equal(resolveStoryArt(scene, beat).prop, './assets/story-art/props/'+id+'.webp');
  }
  assert.equal(resolveStoryArt({...scene,key:'taiyaki-return'}).prop, './assets/story-art/props/taiyaki-pair.webp');
  assert.equal(resolveStoryArt({key:'piano-key-sequel',background:'01-rehearsal-rest'}).prop, './assets/story-art/props/bare-keys.webp');
});

test('the animated voice and journal use the same reference image in both sizes', () => {
  for (const key of ['ceiling','ambition','frustration','variety','audience']) {
    const card = resolveStoryArt({key:'voice-'+key},0,{thumbnail:true});
    const episode = resolveStoryArt({key:'voice-'+key+'-member-42',background:'20-dressing-room-a'});
    const filename = path => path.split('/').at(-1).split('.')[0];
    assert.equal(filename(card.background), filename(episode.background));
    assert.equal(card.background, castBackdrop(filename(episode.background), true));
    assert.equal(episode.background, castBackdrop(filename(episode.background)));
    assert.ok(existsSync(file(card.background)) && existsSync(file(episode.background)));
    assert.equal(card.prop,episode.prop);
  }
});

test('cast scenes use the matching clean take in both sizes while the illustrated originals remain available', () => {
  const catalog = JSON.parse(readFileSync(new URL('../assets/scene-illustrations/catalog.json', import.meta.url)));
  const gallery = readFileSync(new URL('../assets/scene-illustrations/index.html', import.meta.url), 'utf8');
  for (const {id, slug} of catalog) {
    const key = id + '-' + slug;
    for (const small of [false, true]) {
      assert.ok(existsSync(file('./assets/scene-illustrations/' + (small ? 'thumbs/' + key + '.webp' : 'flat/' + key + '.png'))), key);
      assert.ok(existsSync(file(castBackdrop(key, small))), key);
    }
    assert.ok(gallery.includes('href="flat/' + key + '.png"'), key);
  }
  for (const key of ['20-dressing-room-a','21-dressing-room-b','26-rehearsal-formation','30-theater-lobby-marquee']) {
    const scene = {key:'saved-scene',background:key};
    assert.equal(resolveStoryArt(scene).background, './assets/scene-illustrations/staging/' + key + '.png');
    assert.equal(resolveStoryArt(scene,0,{thumbnail:true}).background, './assets/scene-illustrations/staging/thumbs/' + key + '.webp');
  }
  assert.equal(castBackdrop('11-senbatsu-close'), castBackdrop('12-senbatsu-wide'));
  assert.equal(castBackdrop('34-theater-stage-left'), './assets/scene-illustrations/flat/34-theater-stage-left.png');
});

test('each published image is present and listed in the offline art gallery', () => {
  const catalog = JSON.parse(readFileSync(file('assets/story-art/catalog.json'),'utf8'));
  const gallery = readFileSync(file('assets/story-art/index.html'),'utf8');
  for (const [folder, ids] of [['props', Object.values(catalog.sheets).flat().map(p=>p.id)],['places',Object.keys(catalog.places)]]) {
    for (const id of ids) {
      assert.ok(existsSync(file('assets/story-art/'+folder+'/'+id+'.webp')), id);
      assert.ok(gallery.includes('href="'+folder+'/'+id+'.webp"'), id);
    }
  }
});
test('journal and weekly replays use the booking from that week and distinguish a missed curtain call from the later performance',()=>{
  const scene={key:'voice-audience-7',lines:[{},{}]};
  const missed={week:3,completed:false,reflectionWeek:5};
  const played={week:9,completed:true,reflectionWeek:11};
  const stories=[{key:'audience',id:'8',reply:{week:3,completed:true}},
    {key:'audience',id:'7',reply:{...missed,followups:[played]}}];
  for (const [week,attempt,reflection,item,place] of [
    [3,missed,false,'schedule-board','20-dressing-room-a'],
    [5,missed,true,'schedule-board','20-dressing-room-a'],
    [9,played,false,'microphone','34-theater-stage-left'],
    [11,played,true,'setlist','20-dressing-room-a'],
  ]) {
    const live=resolveStoryArt(scene,0,{week,stories});
    const card=resolveStoryArt({key:'voice-audience'},0,{attempt,reflection,thumbnail:true});
    assert.ok(live.background.includes(place));
    assert.ok(live.prop.includes('/'+item+'.'));
    assert.equal(card.prop,live.prop);
    assert.ok(card.background.includes(place));
    assert.ok(existsSync(file(live.prop)));
  }
});

test('practice bookings show the skill actually chosen',()=>{
  for (const [skill,item] of [['dance','trainers'],['vocal','lyrics'],['expression','phone']]) {
    const attempt={choice:'split',skill,completed:true};
    assert.match(resolveStoryArt({key:'voice-frustration'},0,{attempt}).prop,new RegExp('/'+item+'\\.'));
  }
});

test('mentoring, graduation and assessment share the props used in their replays',()=>{
  const scene={key:'career',title:'同後輩練接咪'};
  const first=resolveStoryArt(scene,0);
  assert.equal(first.microphone,true);
  assert.equal(first.outfit,'theater');
  const backstage=resolveStoryArt(scene,1);
  assert.deepEqual(backstage,resolveStoryArt({...scene,backstageReplay:true},0));
  assert.equal(backstage.microphone,false);
  assert.match(backstage.prop,/setlist\.png$/);
  assert.notEqual(first.background,backstage.background);
  assert.match(resolveStoryArt({key:'career',title:'畢業公演延期'}).prop,/schedule-board/);
  assert.match(resolveStoryArt({key:'assessment',title:'第一次被點名'}).prop,/schedule-board/);
  assert.match(resolveStoryArt({key:'assessment',title:'20期正式昇格發表'}).prop,/microphone/);
  assert.equal(resolveStoryArt({key:'umbrella-choir',background:'29-theater-lobby-portal'}).outfit,'training');
});
