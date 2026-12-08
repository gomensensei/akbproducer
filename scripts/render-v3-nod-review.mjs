import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { avatarSvg, headTransform } from '../ui/v3/avatarVector.js';
import { sampleAvatar } from '../ui/v3/avatarMotion.js';
const sharp=createRequire(import.meta.url)('sharp');
const json=async f=>JSON.parse(await readFile('assets/v3/avatars/'+f,'utf8'));
const members=await json('roster.json'),heads=await json('vector-heads.json');
const out='artifact/v3-roster/registration/';
const frameCount=36,width=684,height=288,frames=[],keyframes=[];
for (const m of members) {
  const h=heads.find(h=>h.id===m.id),base={heightScale:m.heightScale,action:'nod'};
  const first=sampleAvatar({...base,progress:0});
  for(let i=0;i<frameCount;i++) {
    const progress=i/(frameCount-1);
    const pose=sampleAvatar({...base,progress});
    const breathing=sampleAvatar({...base,progress,action:'idle'});
    assert.equal(headTransform(h,pose),headTransform(h,breathing));
  }
  assert.equal(sampleAvatar({...base,progress:.38}).pitch,16);
  assert.deepEqual(sampleAvatar({...base,progress:1}),first);
}
for(let i=0;i<frameCount;i++){
  const tiles=[];
  for(const [col,id] of ['25','29','55'].entries()){
    const k=members.findIndex(m=>m.id===id),m=members[k];
    const pic=Buffer.from(avatarSvg(m,heads[k],{action:'nod',progress:i/(frameCount-1),reaction:'neutral',outfit:['training','theater','mv_other'][col]}));
    const image=await sharp(pic).extract({left:62,top:16,width:260,height:292}).resize(226,254).png().toBuffer();
    const label=Buffer.from('<svg width="226" height="32"><text x="113" y="22" text-anchor="middle" font-family="Microsoft JhengHei,Meiryo" font-size="16" fill="#383331">'+m.name+'</text></svg>');
    tiles.push({input:image,left:col*228,top:0},{input:label,left:col*228,top:253});
  }
  const raw=await sharp({create:{width,height,channels:4,background:'#f4eee7'}}).composite(tiles).raw().toBuffer();
  frames.push(raw);
  if([0,13,22,35].includes(i)) keyframes.push({input:await sharp(raw,{raw:{width,height,channels:4}}).resize(410,173).png().toBuffer(),left:0,top:keyframes.length*173});
}
await sharp(Buffer.concat(frames),{raw:{width,height:height*frameCount,channels:4,pageHeight:height}}).gif({delay:frames.map((_,i)=>i===frameCount-1?450:40),loop:0,keepDuplicateFrames:true}).toFile(out+'nod.gif');
await sharp({create:{width:410,height:692,channels:3,background:'#f4eee7'}}).composite(keyframes).png().toFile(out+'nod-frames.png');
const pages=[];
for(let i=1;i<=5;i++) {
  const names=members.slice((i-1)*10,i*10);
  pages.push('<section id="p'+i+'"><h2>'+names[0].name+' 至 '+names.at(-1).name+'</h2><img width="1008" height="995" alt="成員逐人對照，依次為本人相、上版及今版" src="data:image/png;base64,'+(await readFile(out+'review-'+i+'.png')).toString('base64')+'"></section>');
}
const nav=pages.map((_,i)=>'<a href="#p'+(i+1)+'">'+members[i*10].name+'起</a>').join(' ');
await writeFile(out+'review.html','<!doctype html><html lang="zh-HK"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>49 位成員造型對照</title><style>html{background:#f4eee7;color:#302a27}body{font:16px system-ui,sans-serif;max-width:1008px;margin:30px auto;padding:0 12px}nav{display:flex;gap:16px;flex-wrap:wrap}a{color:#5b4435}h1{font-size:26px}h2{font-size:17px;margin:30px 0 8px}img{max-width:100%;height:auto}@media print{nav{display:none}section{break-inside:avoid}}</style><h1>49 位成員造型對照</h1><nav>'+nav+'</nav>'+pages.join('')+'</html>');
