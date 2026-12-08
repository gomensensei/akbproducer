import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {avatarSvg} from '../ui/v3/avatarVector.js';

const sharp=createRequire(import.meta.url)('sharp');
const data=async file=>JSON.parse(await readFile(new URL('../assets/v3/avatars/'+file,import.meta.url),'utf8'));
const [members,heads]=await Promise.all([data('roster.json'),data('vector-heads.json')]);
const ink='#333b44', background='#fbf8f2';
function words(text,x,y,size=18,color=ink,anchor='start'){
  return `<text x="${x}" y="${y}" font-family="Meiryo,Microsoft JhengHei" font-size="${size}" fill="${color}" text-anchor="${anchor}">${text}</text>`;
}
async function proof(file,title,cards,columns,cellWidth,cellHeight){
  const width=columns*cellWidth,height=Math.ceil(cards.length/columns)*cellHeight+58;
  let base=`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="${background}"/>`+words(title,22,36,23);
  const layers=[];
  for(const [i,[id,outfit,caption]] of cards.entries()){
    const member=members.find(m=>m.id===String(id)),head=heads.find(h=>h.id===member.id);
    const x=(i%columns)*cellWidth,y=58+Math.floor(i/columns)*cellHeight;
    base+=`<rect x="${x+4}" y="${y+2}" width="${cellWidth-8}" height="${cellHeight-6}" fill="${outfit==='theater_mt_opening'?'#e6e8db':outfit==='theater_mt'?'#f1e7d5':'#f3efeb'}" rx="5"/>`;
    const size=cellHeight-47,pic=await sharp(Buffer.from(avatarSvg(member,head,{outfit,reaction:'neutral',action:'idle',progress:0,accessory:true})))
      .trim({background:'#00000000',threshold:5}).resize(cellWidth-16,size,{fit:'contain',background:'#00000000'}).png().toBuffer();
    layers.push({input:pic,left:x+8,top:y+7});
    base+=words(caption??member.name,x+cellWidth/2,y+cellHeight-16,16,ink,'middle');
  }
  await sharp(Buffer.from(base+'</svg>')).composite(layers).png().toFile('artifact/v3-roster/'+file);
}
await proof('mt-opening-encore.png','M.T.に捧ぐ　／　倉野尾成美',[[6,'theater_mt_opening','開場軍裝'],[6,'theater_mt','安可羽翼裙']],2,266,408);
const ids=[38,25,46,42,24,30,5,8,33,20,6,34,40,14,18,32];
for(const [file,outfit,title] of [
  ['sukiish-prom-16.png','mv_sukiish','好きish　／　舞會制服'],
  ['sukiish-room-16.png','mv_sukiish_room','好きish　／　戀愛司令室']]){
  await proof(file,title,ids.map(id=>[id,outfit]),8,145,238);
}
