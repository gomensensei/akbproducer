import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pitchedHead, pitchY } from '../ui/v3/avatarPitch.js';

const sharp=createRequire(import.meta.url)('sharp');
const source=process.argv[2] ?? 'assets/v3/avatars/vector-heads.json';
const heads=JSON.parse(await readFile(source,'utf8'));
// Lock centre at the outer brow and upper cheek, measured separately on
// each side of the original drawing, in inter-eye widths from the centre.
const routes={
  3:[[.60,.67],[.56,.64]],10:[[.62,.68],[.57,.68]],
  14:[[.62,.69],[.58,.66]],19:[[.60,.66],[.54,.64]],
  25:[[.59,.65],[.67,.67]],30:[[.60,.64],[.53,.62]],
  31:[[.65,.67],[.59,.68]],35:[[.54,.72],[.55,.72]],
  34:[[.59,.67],[.58,.66]],37:[[.66,.69],[.65,.69]],
  45:[[.62,.67],[.58,.68]],49:[[.61,.66],[.53,.63]],
  52:[[.56,.68],[.56,.73]],53:[[.72,.78],[.58,.72]],
};
function surface(x,y,pitch){
  const dome=1-(x/111)**2-((y+105)/116)**2;
  return pitchY(y,9+51*Math.sqrt(Math.max(0,dome)),pitch);
}
// Traverse each section from root to tip. For every row an ink sample
// must touch reachable ink on the preceding row. The narrow corridor
// prevents a detour through the outside of the ear or around the face.
function connected(h,mask,pitch,side,[root,tip]){
  let last=null;
  const samples=41, rows=111;
  for(let j=0;j<rows;j++){
    const t=j/(rows-1), v=-.29+t*.415;
    const centre=root+(tip-root)*t;
    const current=new Uint8Array(samples);
    for(let i=0;i<samples;i++){
      const x=side*(centre+(i/(samples-1)-.5)*.135)*h.eyeSpan;
      const y=surface(x,h.eyeY+v*h.eyeSpan,pitch);
      const px=Math.round((x+155)*2),py=Math.round((y+260)*2);
      if(mask[(py*620+px)*4+3]<175)continue;
      if(!last || last[i] || last[i-1] || last[i+1]) current[i]=1;
    }
    if(!current.some(Boolean))return false;
    last=current;
  }
  return true;
}
const misses=[];
for(const [id,pair] of Object.entries(routes)){
  const h=heads.find(h=>h.id===id);
  for(const pitch of [0,16]){
    const head=pitchedHead(h,pitch);
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="620" height="600" viewBox="-155 -260 310 300"><path d="${head.front}"/></svg>`;
    const mask=await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
    for(const [i,side] of [-1,1].entries()){
      if(!connected(h,mask,pitch,side,pair[i]))misses.push({id,side,pitch});
    }
  }
}
console.log(JSON.stringify({members:Object.keys(routes).length,lockRoutes:56,misses}));
assert.equal(misses.length,0,'Disconnected front locks');
