import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { avatarSvg } from '../ui/v3/avatarVector.js';
import { sampleAvatar } from '../ui/v3/avatarMotion.js';
const sharp=createRequire(import.meta.url)('sharp');
const output='artifact/v3-roster/registration';
const baseline=process.argv.includes('--capture-before');
await mkdir(output+'/before',{recursive:true});
const load=async p=>JSON.parse(await readFile(p,'utf8'));
const members=await load('assets/v3/avatars/roster.json');
const heads=await load('assets/v3/avatars/vector-heads.json');
const refs=await load('artifact/v3-roster/references/appearance.json');
const state={action:'idle',outfit:'training',reaction:'neutral',progress:0};
const sheetWidth=1008,cellWidth=504,cellHeight=199;
const notes={
  6:'收窄並置中嘴形',8:'補回眉上薄瀏海',9:'修正唇寬及厚度',11:'延長額前髮束',
  14:'補回額前碎髮',18:'扶正眼線及修側分瀏海',19:'延長齊瀏海',21:'修薄瀏海及笑口',
  25:'正面短髮輪廓及嘴角',26:'正面半束髮、眼形及唇線',27:'重畫淺髮分界及薄瀏海',
  28:'扶正眼線及側分瀏海',29:'正面臉形、馬尾、笑眼及嘴角',30:'校正唇形位置',
  38:'修正合唇厚度及弧度',46:'重畫齊瀏海及笑眼',48:'重畫額前髮束',50:'重畫薄瀏海',
  53:'扶正眼線及馬尾前髮',55:'重畫側分瀏海末端',
};
const tiles=[];
for (const [i,m] of members.entries()){
  const b=sampleAvatar({...state,heightScale:m.heightScale});
  const pic=await sharp(Buffer.from(avatarSvg(m,heads[i],state))).extract({left:56,top:Math.round(b.headY)-240,width:272,height:264}).resize(142,138).png().toBuffer();
  const before=output+'/before/'+m.id+'.png';
  if(baseline) await writeFile(before,pic);
  const folder=m.generation==='22期生'?join(homedir(),'AppData/Local/Temp/akb-v3-portraits-22'):'../../AKB Tools Website/Tool48 Stage Lab/members img';
  const ref=sharp(join(folder,m.referenceFile));
  const info=await ref.metadata();
  const [l,t,r,bottom]=refs[i].faceBox,w=r-l,h=bottom-t;
  const left=Math.max(0,Math.floor(l-.31*w)),top=Math.max(0,Math.floor(t-.42*h));
  ref.extract({left,top,width:Math.min(info.width,Math.ceil(r+.31*w))-left,height:Math.min(info.height,Math.ceil(bottom+.14*h))-top});
  const x=(i%2)*cellWidth,y=Math.floor(i%10/2)*cellHeight;
  const label=Buffer.from(`<svg width="498" height="26"><text x="12" y="19" font-family="Meiryo,Microsoft JhengHei" font-size="15" fill="#342e2d">${m.name}　·　${notes[m.id]??'沿用原稿'}</text></svg>`);
  const footer=Buffer.from('<svg width="498" height="24"><g text-anchor="middle" font-family="Microsoft JhengHei,Meiryo" font-size="13" fill="#59504a"><text x="75" y="17">本人相</text><text x="226" y="17">上版</text><text x="383" y="17">今版</text></g></svg>');
  tiles.push({input:footer,left:x,top:y+167});
  tiles.push({input:label,left:x,top:y},{input:await ref.resize(130,136,{fit:'contain',background:'#eee9e2'}).png().toBuffer(),left:x+10,top:y+29},{input:await readFile(before),left:x+155,top:y+29},{input:pic,left:x+312,top:y+29});
  if(i%10===9 || i===members.length-1){
    await sharp({create:{width:sheetWidth,height:cellHeight*5,channels:3,background:'#f4eee7'}}).composite(tiles).png().toFile(output+'/review-'+(Math.floor(i/10)+1)+'.png');
    tiles.length=0;
  }
}

