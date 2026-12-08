import {unitLooks} from '../ui/v3/unitCatalogue.js';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import { avatarSvg, drawFace } from '../ui/v3/avatarVector.js';
import { actions, reactions, sampleAvatar } from '../ui/v3/avatarMotion.js';
import { drawAvatarBody, outfits } from '../ui/v3/drawAvatarBody.js';
import { theaterLabels } from '../ui/v3/theaterCatalogue.js';
const sharp=createRequire(import.meta.url)('sharp');
const data=async filename=>JSON.parse(await readFile(new URL('../assets/v3/avatars/'+filename,import.meta.url),'utf8'));
const out=new URL('../artifact/v3-roster/',import.meta.url);
await mkdir(out,{recursive:true});
const [roster,heads]=await Promise.all([data('roster.json'),data('vector-heads.json')]);
assert.deepEqual(heads.map(h=>h.id),roster.map(m=>m.id));
const modes=Object.keys(actions).filter(x=>x!=='idle'), clothes=Object.keys(outfits), faces=Object.keys(reactions);
const heightExtremes=[...roster].sort((a,b)=>a.heightCm-b.heightCm);
const ids=new Set(['1',heightExtremes[0].id,heightExtremes.at(-1).id,'53','54','55','56']);
const failures=[], rosterTiles=[], motionTiles=[], gen22Tiles=[];
let rendered=0, probes=0;
function pointsAlong(from,to,intervals=12) {
  return Array.from({length:intervals+1},(_,i)=>[from.x+(to.x-from.x)*i/intervals, from.y+(to.y-from.y)*i/intervals]);
}
function inkAt(pixels,x,y,threshold=190) {
  return pixels[(Math.round(y)*384+Math.round(x))*4+3]>threshold;
}
async function audit(m,h,state) {
  const svg=avatarSvg(m,h,state), buffer=Buffer.from(svg);
  const pixels=await sharp(buffer).ensureAlpha().raw().toBuffer();
  rendered++;
  const b=sampleAvatar({...state,heightScale:m.heightScale}), centers=[];
  for(const a of b.arms){
    centers.push(...pointsAlong(a.shoulder,a.elbow),...pointsAlong(a.elbow,a.wrist),...pointsAlong(a.wrist,a.hand));
  }
  centers.push(...pointsAlong({x:b.headX,y:b.headY-4},{x:b.shoulderX,y:b.shoulderY+8}));
  for(const {side,hip,knee,ankle} of b.legs){
    centers.push(...pointsAlong(hip,knee),...pointsAlong(knee,ankle));
    if(!inkAt(pixels,ankle.x+side*7,ankle.y+7))failures.push({id:m.id,...state,missingShoe:side});
    if(b.ankleY-ankle.y>9 && inkAt(pixels,ankle.x+side*10,b.ankleY+14))failures.push({id:m.id,...state,shoeTrail:side});
  }
  for(const [x,y] of centers){
    probes++;
    if(!inkAt(pixels,x,y)||!inkAt(pixels,x+2,y)||!inkAt(pixels,x-2,y)){
      failures.push({id:m.id,...state,x,y});break;
    }
  }
  if(b.wave>.5){
    const a=b.arms[1], x=Math.round(a.hand.x), y=Math.round(a.hand.y);
    const index=(y*384+x)*4;
    const target=[1,3,5].map(i=>parseInt((unitLooks[state.outfit]?.gloves??h.skin).slice(i,i+2),16));
    if(target.some((v,i)=>Math.abs(v-pixels[index+i])>3))failures.push({id:m.id,...state,occludedPalm:[x,y]});
  }
  for(const [x,y] of [[0,0],[383,0],[0,575],[383,575]])assert.equal(pixels[(y*384+x)*4+3],0);
  return buffer;
}
function label(str,w) {
  return Buffer.from(`<svg width="${w}" height="28"><text x="${w/2}" y="19" text-anchor="middle" font-family="Microsoft JhengHei, Meiryo, sans-serif" font-size="15" fill="#323e3a">${str}</text></svg>`);
}
if(process.argv.includes('--shoulders')){
  const poses=[['idle',0],['idle',.5],['nod',.38],['wave',.59],['chorus',.27],['chorus',.77],['mark',.25],['pose',.35,'celebrate']];
  for(const [i,m] of roster.entries()){
    const wardrobe=new Set(['training','handshake_tv','mv_sukiish','mv_sukiish_room',...clothes.filter((_,j)=>j%roster.length===i)]);
    for(const outfit of wardrobe)for(const [action,progress,reaction='neutral'] of poses){
      const b=sampleAvatar({heightScale:m.heightScale,action,progress,reaction});
      // Back hair can hide daylight in a sleeve joint and alter the outer contour.
      const body=drawAvatarBody(b,outfit,heads[i].skin,m);
      const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="384" height="576">${body}</svg>`;
      const pixels=await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
      for(const {side,shoulder,elbow,wrist} of b.arms){
        const at=`${m.name} ${outfit} ${action}@${progress} ${reaction} side=${side}`;
        const collar={x:b.shoulderX+11*side,y:b.shoulderY+2};
        const offsets=elbow.y<shoulder.y?[[0,-2],[0,0],[0,2],[-2,0],[2,0]]:[[0,-2],[0,0],[0,2]];
        for(const [from,to] of [[collar,shoulder],[shoulder,elbow],[elbow,wrist]]){
          for(const [x,y] of pointsAlong(from,to,elbow.y<shoulder.y?12:8))for(const [dx,dy] of offsets){
            assert.ok(inkAt(pixels,x+dx,y+dy,229),`Open joint (${x+dx}, ${y+dy}): ${at}`);
            probes++;
          }
        }
        if(action==='idle')for(const dx of [37,40,43]){
          const x=b.shoulderX+side*dx;
          for(let dy=-20;dy < -8;dy++){
            assert.ok(!inkAt(pixels,x,b.shoulderY+dy,170),`Outer shoulder above collar: ${at}`);
          }
        }
      }
      rendered++;
    }
  }
  console.log(JSON.stringify({members:roster.length,outfits:clothes.length,rendered,probes,failures:[]}));
  process.exit(0);
}
if(process.argv.includes('--footwork')){
  for(const [i,m] of roster.entries()){
    for(const action of Object.keys(actions)){
      const sample=progress=>sampleAvatar({heightScale:m.heightScale,action,progress});
      const rest=sample(0),dance=action==='mark'||action==='chorus';
      assert.equal(rest.hipX,sample(1).hipX);
      assert.deepEqual(rest.legs,sample(1).legs);
      assert.notEqual(rest.shoulderX,sample(.25).shoulderX);
      assert.ok((rest.shoulderY-rest.hipY)-(sample(.5).shoulderY-sample(.5).hipY)>2);
      for(let f=0;f<=40;f++){
        const pose=sample(f/40);
        for(const [j,leg] of pose.legs.entries())if(leg.ankle.y===rest.ankleY)assert.deepEqual(leg.ankle,rest.legs[j].ankle);
        assert.ok(pose.legs.filter(leg=>leg.ankle.y===rest.ankleY).length>=(dance?1:2));
      }
      if(dance){
        for(const [j,t] of [[0,.27],[1,.77]]){
          const pose=sample(t);
          assert.ok(rest.ankleY-pose.legs[j].ankle.y>11);
          assert.ok((pose.hipX-192)*pose.legs[j].side<0);
        }
      }
    }
    const wardrobe=new Set(['training','u73_kiseki_2','u73_resistance_2','u73_sofa_3','theater',
      ...clothes.filter((_,j)=>j%roster.length===i)]);
    for(const outfit of wardrobe)for(const action of ['idle','mark','chorus'])for(const progress of [.27,.5,.77]){
      await audit(m,heads[i],{outfit,action,progress,reaction:'neutral',accessory:true});
    }
  }
  const summary={members:roster.length,outfits:clothes.length,rendered,probes,failures};
  await writeFile(new URL('footwork-audit.json',out),JSON.stringify(summary,null,2));
  console.log(JSON.stringify({...summary,failures:failures.slice(0,3)}));
  assert.equal(failures.length,0);
  process.exit(0);
}
if(process.argv.includes('--units')){
  for(const [i,m] of roster.entries()){
    for(const outfit of Object.keys(unitLooks)){
      for(const [action,progress] of [['blink',.50],['talk',.68],['nod',.38],['wave',.59]]){
        await audit(m,heads[i],{action,progress,outfit,reaction:'neutral',accessory:true});
      }
    }
  }
  const summary={members:roster.length,outfits:Object.keys(unitLooks).length,rendered,probes,failures};
  await writeFile(new URL('unit-motion-audit.json',out),JSON.stringify(summary,null,2));
  assert.equal(failures.length,0,JSON.stringify(failures.slice(0,3)));
  console.log(JSON.stringify(summary));
  process.exit(0);
}
for(const [i,m] of roster.entries()){
  const h=heads[i];
  const svg=avatarSvg(m,h,{action:'idle',progress:0,reaction:'neutral',outfit:clothes[i%clothes.length],accessory:false});
  const x=i%7*155,y=Math.floor(i/7)*260;
  rosterTiles.push({input:await sharp(Buffer.from(svg)).resize(155,232).png().toBuffer(),left:x,top:y},
    {input:label(m.name,155),left:x,top:y+231});
  if(m.generation==='22期生'){
    const x=(Number(m.id)-53)*230;
    gen22Tiles.push({input:await sharp(Buffer.from(svg)).resize(230,345).png().toBuffer(),left:x,top:0},
      {input:label(m.name+' · '+m.heightCm+' cm',230),left:x,top:346});
  }
}
await sheet(rosterTiles,1085,1820,'all-members.png');
await sheet(gen22Tiles,920,384,'generation-22.png');
if(process.argv.includes('--roster-only'))process.exit(0);
for(const [i,m] of roster.entries()){
  const h=heads[i];
  for(const outfit of Object.keys(theaterLabels)){
    for(const [action,progress] of [['blink',.5],['talk',.68],['nod',.38],['wave',.59]]){
      await audit(m,h,{action,progress,outfit,reaction:'neutral',accessory:true});
    }
  }
  for(const outfit of ['theater_mt_opening','mv_sukiish','mv_sukiish_room']){
    for(const [action,progress] of [['blink',.5],['talk',.68],['nod',.38],['wave',.2],['wave',.59],['wave',.85]]){
      await audit(m,h,{action,progress,outfit,reaction:'neutral',accessory:true});
    }
  }
  for(const [j,action] of modes.entries()){
    const reaction=faces[(i+j)%8], outfit=clothes[(i+j)%clothes.length];
    for(const progress of [0,.18,.35,.5,.68,.82,1])await audit(m,h,{action,reaction,outfit,progress,accessory:false});
  }
  if(ids.has(m.id)) {
    for(const outfit of clothes)for(const action of modes)for(const progress of [.24,.5,.76]){
      await audit(m,h,{action,outfit,progress,reaction:'neutral',accessory:outfit!=='training'});
    }
  }
}
for(const [j,outfit] of clothes.entries())for(const [i,action] of modes.entries()){
  const progress={blink:.5,talk:.66,nod:.35,wave:.59,mark:.27,chorus:.27,pose:.60}[action];
  const image=await audit(roster[0],heads[0],{action,outfit,progress,reaction:'neutral',accessory:outfit!=='training'});
  const x=i*175,y=j*281;
  motionTiles.push({input:await sharp(image).resize(168,252).png().toBuffer(),left:x+3,top:y},
    {input:label(actions[action]+' · '+outfits[outfit].split('／')[0],175),left:x,top:y+251});
}
async function sheet(tiles,w,h,file){
  await sharp({create:{width:w,height:h,channels:3,background:'#f0eade'}}).composite(tiles).png().toFile(fileURLToPath(new URL(file,out)));
}
await sheet(motionTiles,modes.length*175,clothes.length*281,'motion-seams.png');
// Fix the crop and head position so body pose cannot account for a distinct expression.
const reactionTiles=[];
for(const [i,m] of roster.entries()){
  const faceImages=new Set();
  for(const [j,reaction] of faces.entries()){
    const state={reaction,action:'idle',progress:0,outfit:'training'}, b=sampleAvatar({...state,heightScale:m.heightScale});
    const face=drawFace(m,heads[i],b,reaction);
    const png=await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="130" viewBox="-100 -130 200 130">${face}</svg>`)).png().toBuffer();
    faceImages.add(png.toString('base64'));
    if(i===0){
      const x=j%4*190,y=Math.floor(j/4)*247;
      const crop=await sharp(Buffer.from(avatarSvg(m,heads[i],state))).extract({left:77,top:26,width:230,height:260}).resize(187,212).png().toBuffer();
      reactionTiles.push({input:crop,left:x+1,top:y},{input:label(reactions[reaction],190),left:x,top:y+212});
    }
  }
  assert.equal(faceImages.size,8,`Duplicate face raster for member ${m.id}`);
}
await sheet(reactionTiles,760,494,'eight-reactions.png');
const summary={members:roster.length,generation22:roster.filter(m=>m.generation==='22期生').map(m=>m.id),
  reactions:faces,actions:modes,outfits:clothes,renderedFrames:rendered,jointSamples:probes,
  distinctFaceRenders:roster.length*faces.length,ensembleOutfitsPerMember:Object.keys(theaterLabels).length,extraCoverage:[...ids],failures,
  method:'Alpha at joint centreline and two lateral offsets, visible raised-palm colour, transparent corners, and isolated face rasters at fixed registration.'};
await writeFile(new URL('motion-audit.json',out),JSON.stringify(summary,null,2));
console.log(JSON.stringify({rendered,probes,failures:failures.length}));
assert.equal(failures.length,0,JSON.stringify(failures.slice(0,4)));
