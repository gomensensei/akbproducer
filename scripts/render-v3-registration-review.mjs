import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
const sharp = createRequire(import.meta.url)('sharp');
const root = 'assets/v3/avatars/1/production/modular/v1';
const out = process.argv[2] || 'artifact/v3-rig-audit/20260908-registration';
await mkdir(out, { recursive: true });
for (const outfit of ['handshake_tv', 'training', 'concert_music', 'theater', 'mv_other']) {
  const layers = [];
  const add = async (file, dx=0, dy=0) => {
    let input = await sharp(path.join(root,file+'.png')).png().toBuffer();
    if (dx || dy) {
      const source = await sharp(input).ensureAlpha().raw().toBuffer({resolveWithObject:true});
      const shifted = Buffer.alloc(source.data.length);
      for(let y=0;y<768;y++) for(let x=0;x<384;x++) {
        const nx=x+dx,ny=y+dy;
        if(nx>=0&&nx<384&&ny>=0&&ny<768) source.data.copy(shifted,(ny*384+nx)*4,(y*384+x)*4,(y*384+x)*4+4);
      }
      input=await sharp(shifted,{raw:source.info}).png().toBuffer();
    }
    layers.push({input,left:0,top:0});
  };
  await add('base/hairBack');
  for(const p of ['lowerLegL','lowerLegR','upperLegL','upperLegR']) await add('base/'+p);
  await add('base/handL',outfit==='theater'?20:0,outfit==='theater'?8:0);
  await add('base/handR',outfit==='theater'?-20:0,outfit==='theater'?8:0);
  if(outfit!=='theater') for(const p of ['lowerArmL','lowerArmR','upperArmL','upperArmR']) await add('base/'+p);
  await add('base/torso');
  const order=outfit==='theater'
    ? ['outfitFootL','outfitFootR','outfitLowerLegL','outfitLowerLegR','outfitUpperLegL','outfitUpperLegR']
    : ['outfitLowerLegL','outfitLowerLegR','outfitUpperLegL','outfitUpperLegR','outfitFootL','outfitFootR'];
  for(const p of [...order,'outfitLowerArmL','outfitLowerArmR','outfitUpperArmL','outfitUpperArmR','outfitTorso']) await add(`outfits/${outfit}/${p}`);
  await add('base/head');
  for(const p of ['eyes','brows','nose','mouth']) await add('face/neutral/'+p);
  await add('base/hairFront');
  await add(`outfits/${outfit}/outfitAccessory`);
  const composite=await sharp({create:{width:384,height:768,channels:4,background:'#ecddbc'}}).composite(layers).png().toBuffer();
  await sharp(composite).extract({left:40,top:270,width:304,height:498}).resize(608,996).png().toFile(path.join(out,`${outfit}-closeup.png`));
}
console.log(out);
