import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { avatarParts } from '../ui/v3/avatarVector.js';
import { duration } from '../ui/v3/avatarMotion.js';

const sharp = createRequire(import.meta.url)('sharp');
const read = async name => JSON.parse(await readFile(new URL('../assets/v3/avatars/'+name+'.json',import.meta.url),'utf8'));
const [roster, heads] = await Promise.all([read('roster'),read('vector-heads')]);
const examples = [
  ['1','idle','theater','待機','呼吸、換重心'],
  ['54','mark','training','數拍排練','小步交替提膝'],
  ['14','chorus','u73_resistance_2','副歌','左右踏步伸手'],
].map(([id,action,outfit,title,caption]) => ({
  member:roster.find(m=>m.id===id), head:heads.find(h=>h.id===id), action,outfit,title,caption,
}));

const width=708, height=414, frames=[], delay=60;
for(let i=0;i<150;i++){
  const time=i*delay;
  const columns=examples.map(({member,head,action,outfit,title,caption},j)=>{
    // Two breaths, five rehearsal cycles and six chorus cycles meet at the loop boundary.
    const ambientPhase=(time/4500+j/7)%1;
    const progress=action==='idle'?(time/4500)%1:(time/duration[action])%1;
    const layers=avatarParts(member,head,{action,outfit,accessory:true,reaction:'neutral',ambientPhase,progress});
    return `<g transform="translate(${j*236} 0)">
      <text x="118" y="34" font-size="22" font-weight="bold">${title}</text>
      <text x="118" y="56" font-size="14">${caption}</text>
      <path d="M14 401H222" stroke="#b3a89e" stroke-width="1.5"/>
      <svg y="58" width="236" height="354" viewBox="0 0 384 576">${Object.values(layers).join('')}</svg></g>`;
  });
  const frame=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <rect width="100%" height="100%" fill="#faf6ef"/><g text-anchor="middle" font-family="Microsoft JhengHei, Meiryo, sans-serif" fill="#453c39">${columns.join('')}</g></svg>`;
  frames.push(await sharp(Buffer.from(frame)).removeAlpha().raw().toBuffer());
}
await sharp(Buffer.concat(frames),{raw:{width,height:height*frames.length,channels:3,pageHeight:height}})
  .gif({delay:frames.map(()=>delay),loop:0,dither:0,keepDuplicateFrames:true})
  .toFile('artifact/v3-roster/grounded-motion.gif');
