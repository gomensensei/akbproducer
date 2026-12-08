import {unitLabels} from '../ui/v3/unitCatalogue.js';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { avatarParts, accessoryPlacement, drawFace, headTransform, eyeReplacement, mouthReplacement } from '../ui/v3/avatarVector.js';
import { drawAvatarBody, group, outfits, outfitAccessory, oval, handShape } from '../ui/v3/drawAvatarBody.js';
import { sampleAvatar, reactions } from '../ui/v3/avatarMotion.js';

const base=fileURLToPath(new URL('../assets/v3/avatars/',import.meta.url));
const destination=path.join(base,'illustrator');
const roster=JSON.parse(await readFile(path.join(base,'roster.json'),'utf8'));
const heads=JSON.parse(await readFile(path.join(base,'vector-heads.json'),'utf8'));
await mkdir(destination,{recursive:true});
const options=(prefix,markup)=>markup.replace(/id="([^"]+)"/g,(_,id)=>`id="${prefix}__${id}"`);
const layer=(name,markup,active=false)=>`<g id="${name}"${unitLabels[name.replace(/^(wear|accessory)_/,'')]?' aria-label="'+unitLabels[name.replace(/^(wear|accessory)_/,'')]+'"':''}${active?'':' display="none"'}>${options(name,markup)}</g>`;
for(const m of roster){
  const h=heads.find(h=>h.id===m.id), state={outfit:'training',reaction:'neutral',action:'idle',progress:0};
  const b=sampleAvatar({...state,heightScale:m.heightScale}), tx=headTransform(h,b);
  const parts=avatarParts(m,h,state);
  const down=avatarParts(m,h,{...state,action:'nod',progress:.38,ambientPhase:0});
  const groups=[parts.back,layer('nod_back',down.back)];
  for(const id of Object.keys(outfits))groups.push(layer('wear_'+id,drawAvatarBody(b,id,h.skin,m),id==='training'));
  for(const id of Object.keys(reactions))groups.push(layer('face_'+id,`<g transform="${tx}">${drawFace(m,h,b,id)}</g>`,id==='neutral'));
  groups.push(layer('nod_face',down.face));
  groups.push(layer('switch_blink',`<g transform="${tx}">${eyeReplacement(m,h,{...b,blink:1},'neutral')}</g>`));
  for(const id of ['mbp','a','i','u','e','o'])groups.push(layer('lip_'+id,`<g transform="${tx}">${mouthReplacement(m,h,{...b,talk:1,viseme:id},'neutral')}</g>`));
  groups.push(parts.front,layer('nod_front',down.front));
  groups.push(layer('switch_wave_hand',handShape(b.arms[1],h.skin,1)));
  for(const id of Object.keys(outfits).filter(id=>outfitAccessory(id,m)))groups.push(layer('accessory_'+id,
    `<g transform="${tx}"><g transform="${accessoryPlacement(id,h,0,m)}">${outfitAccessory(id,m)}</g></g>`));
  const pivots=[['neck',192,b.headY],...b.arms.flatMap(a=>Object.entries({shoulder:a.shoulder,elbow:a.elbow,wrist:a.wrist}).map(([n,p])=>[n+(a.side<0?'L':'R'),p.x,p.y]))];
  groups.push(layer('guides_pivots',pivots.map(([n,x,y])=>group(n,oval(x,y,2.5,2.5,'#ff2780'))).join('')));
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="384" height="576" viewBox="0 0 384 576">${groups.join('')}</svg>`;
  await writeFile(path.join(destination,m.id.padStart(2,'0')+'-'+m.referenceFile.replace(/\.jpg$/,'')+'.svg'),svg);
}
console.log(`Built ${roster.length} layered vector masters.`);
