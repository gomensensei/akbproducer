import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {avatarSvg,avatarParts} from '../ui/v3/avatarVector.js';
const sharp=createRequire(import.meta.url)('sharp'),out='artifact/v3-roster/';
const read=async f=>JSON.parse(await readFile('assets/v3/avatars/'+f,'utf8'));
const [ms,heads]=await Promise.all([read('roster.json'),read('vector-heads.json')]);
const label=(w,text)=>Buffer.from('<svg width="'+w+'" height="28"><text x="'+w/2+'" y="20" text-anchor="middle" fill="#46383b" font-family="Meiryo,Microsoft JhengHei" font-size="15">'+text+'</text></svg>');
const tile=(input,left,top)=>({input,left,top});
async function sheet(tiles,width,height,name){await sharp({create:{width,height,channels:3,background:'#f4eee7'}}).composite(tiles).png().toFile(out+name);}
const looks=['theater','concert_music','mv_other','theater_popstar','theater_mt','mv_sukiish'];
const names=['劇場公演','音樂節目 · 打歌服','名残り桜 · MV','夢のポップスター','M.T.に捧ぐ · 安可','好きish · MV'];
const render=(i,outfit,action='idle',progress=0)=>Buffer.from(avatarSvg(ms[i],heads[i],{action,progress,reaction:'neutral',outfit,accessory:true}));
const casts=[];
for(const [i,m] of ms.entries()){
  for(const style of looks){
    for(const progress of [0,.38,1]){
      const parts=avatarParts(m,heads[i],{action:'nod',progress,reaction:'neutral',outfit:style,accessory:true});
      assert.equal(parts.accessory.includes('<path'),style!=='mv_other');
      const {data,info}=await sharp(render(i,style,'nod',progress)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
      for(let x=0;x<info.width;x++)assert.equal(data[x*4+3],0,'cropped headpiece '+m.id);
    }
  }
  const x=i%7*128,y=Math.floor(i/7)*170;
  const pic=await sharp(render(i,'training')).extract({left:63,top:17,width:258,height:245}).resize(128,122).png().toBuffer();
  casts.push(tile(pic,x,y+6),tile(label(128,m.name),x,y+130));
}
await sheet(casts,896,1190,'soft-fringe-roster.png');
const example=[];
for(const [j,style] of looks.entries()){
  const i=ms.findIndex(m=>m.id==='40');
  example.push(tile(await sharp(render(i,style)).resize(240,360).png().toBuffer(),(j%3)*240,0),tile(label(240,names[j]),(j%3)*240,362));
  if(j%3===2){await sheet(example,720,396,j===2?'performance-wardrobe.png':'popstar-mt-sukiish.png');example.length=0;}
}
if(process.argv[2]){
  const fringes=[];
  for(const [j,id] of ['1','7','12','27','46','55'].entries()){
    const i=ms.findIndex(m=>m.id===id),m=ms[i];
    const before=await readFile(process.argv[2]+'/'+id.padStart(2,'0')+'-'+m.referenceFile.replace('.jpg','.svg'));
    for(const [row,source] of [before,render(i,'training')].entries()){
      const crop=await sharp(source).extract({left:74,top:22,width:236,height:226}).resize(155,148).png().toBuffer();
      fringes.push(tile(crop,j*155,row*177));
    }
    fringes.push(tile(label(155,m.name),j*155,148));
  }
  await sheet(fringes,930,330,'fringe-review.png');
}
console.log('Verified 49 members in six performance outfits and three nod positions.');
