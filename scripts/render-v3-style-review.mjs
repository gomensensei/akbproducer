import {readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {avatarSvg} from '../ui/v3/avatarVector.js';
import {actions,duration} from '../ui/v3/avatarMotion.js';
const sharp=createRequire(import.meta.url)('sharp');
const data=async name=>JSON.parse(await readFile('assets/v3/avatars/'+name,'utf8'));
const [members,heads]=await Promise.all([data('roster.json'),data('vector-heads.json')]);
const output='artifact/v3-roster/';
const render=(id,state)=>{
  const i=members.findIndex(m=>m.id===id);
  return sharp(Buffer.from(avatarSvg(members[i],heads[i],state)));
};
const label=(width,text)=>Buffer.from(`<svg width="${width}" height="33"><text x="${width/2}" y="24" text-anchor="middle" font-family="Microsoft JhengHei, Meiryo" font-size="16" fill="#41463d">${text}</text></svg>`);
const tiles=[];
for(const [i,id] of ['1','7','54'].entries()){
  const member=members.find(m=>m.id===id);
  const after=await render(id,{action:'idle',progress:0,reaction:'neutral',outfit:['theater','training','mv_other'][i],accessory:false}).resize(576,864).png().toBuffer();
  const before=await readFile(output+'refinement/before-'+id+'.png');
  for(const [j,buf] of [before,after].entries()){
    tiles.push({input:await sharp(buf).extract({left:94,top:30,width:389,height:397}).resize(292,298).png().toBuffer(),left:22+i*310,top:48+j*337},
      {input:label(292,member.name+' · '+['調整前','調整後'][j]),left:22+i*310,top:16+j*337});
  }
}
await sharp({create:{width:956,height:689,channels:3,background:'#f0eadf'}}).composite(tiles).png().toFile(output+'refinement/face-comparison.png');
const ids=['53','54','55','56'], act=['blink','talk','nod','wave'],wear=['handshake_tv','training','mv_other','theater'];
const frames=[],w=760,h=320,n=70;
for(let i=0;i<n;i++){
  const pieces=[];
  for(const [j,id] of ids.entries()){
    const action=act[j], progress=(i*40%duration[action])/duration[action];
    const pic=await render(id,{action,progress,reaction:'neutral',outfit:wear[j],accessory:false}).resize(184,276).png().toBuffer();
    pieces.push({input:pic,left:j*190+3,top:2},{input:label(190,members.find(m=>m.id===id).name+' · '+actions[action]),left:j*190,top:278});
  }
  frames.push(await sharp({create:{width:w,height:h,channels:4,background:'#f4efe5'}}).composite(pieces).raw().toBuffer());
}
const gif=await sharp(Buffer.concat(frames),{raw:{width:w,height:h*n,channels:4,pageHeight:h}}).gif({delay:Array(n).fill(40),loop:0,effort:5}).toBuffer();
const meta=await sharp(gif,{animated:true}).metadata();
if(meta.pages!==n||meta.pageHeight!==h)throw Error('Incomplete animation preview');
await writeFile(output+'generation-22-motion.gif',gif);
