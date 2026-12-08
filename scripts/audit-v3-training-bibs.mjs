import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {avatarSvg} from '../ui/v3/avatarVector.js';
import {sampleAvatar} from '../ui/v3/avatarMotion.js';
import {trainingNames} from '../assets/v3/avatars/trainingNames.js';
const sharp=createRequire(import.meta.url)('sharp');
const load=async file=>JSON.parse(await readFile('assets/v3/avatars/'+file,'utf8'));
const members=await load('roster.json'),heads=await load('vector-heads.json');
const samples=['40','1','7','53','54'], tiles=[];
let frames=0;
for(const [i,m] of members.entries()){
  const render=(action,progress)=>avatarSvg(m,heads[i],{action,progress,reaction:'neutral',outfit:'training'});
  const surname=m.name.split(/\s+/)[0];
  assert.ok(trainingNames[surname]);
  const neutral=render('idle',0);
  assert.ok(neutral.includes(trainingNames[surname]),m.name);
  for(const progress of [0,.12,.24,.38,.5,.63,.76,.89,1]){
    const state=sampleAvatar({heightScale:m.heightScale,action:'wave',progress});
    const {data,info}=await sharp(Buffer.from(render('wave',progress))).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    for(const arm of state.arms) {
      for(const t of [.4,.8,.94,.99,1.06,1.13]){
        const x=Math.round(arm.elbow.x+(arm.wrist.x-arm.elbow.x)*t),y=Math.round(arm.elbow.y+(arm.wrist.y-arm.elbow.y)*t);
        const pos=(y*info.width+x)*4;
        assert.ok(data[pos+3]>230,m.name+' wrist seam');
      }
      if(arm.side===1 && progress>.2 && progress<.8) {
        const near=(t)=>{const x=Math.round(arm.elbow.x+(arm.wrist.x-arm.elbow.x)*t),y=Math.round(arm.elbow.y+(arm.wrist.y-arm.elbow.y)*t);return data.subarray(4*(y*info.width+x),4*(y*info.width+x)+3).toString('hex')};
        assert.notEqual(near(.65),heads[i].skin.slice(1),m.name+' uncovered sleeve');
        assert.equal(near(1.31),heads[i].skin.slice(1),m.name+' covered palm');
      }
    }
    frames++;
  }
  const col=samples.indexOf(m.id);
  if(col>=0) {
    const pic=col===0||col===3?render('wave',.52):neutral;
    tiles.push({input:await sharp(Buffer.from(pic)).resize(186,279).png().toBuffer(),left:col*186,top:0});
    const tag=Buffer.from('<svg width="186" height="28"><text x="93" y="21" text-anchor="middle" font-family="Meiryo,Microsoft JhengHei" font-size="15" fill="#342d31">'+m.name+'</text></svg>');
    tiles.push({input:tag,left:col*186,top:282});
  }
}
await sharp({create:{width:930,height:316,channels:3,background:'#f4efe9'}}).composite(tiles).png().toFile('artifact/v3-roster/training-bibs.png');
console.log(members.length+' member prints and '+frames+' training wave frames verified');
