// Measure feature placement for drawing. Only the 68-point landmark model is loaded.
import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const [stage,extraPortraits]=process.argv.slice(2);
if(!stage||!extraPortraits)throw Error('Pass Stage Lab directory and the generation-22 portrait directory.');
const require=createRequire(import.meta.url), sharp=require('sharp');
const face=require(path.resolve(stage,'node_modules/face-api.js'));
await face.nets.faceLandmark68Net.loadFromDisk(path.resolve(stage,'public/models/face-api'));
const referenceFile=new URL('../artifact/v3-roster/references/appearance.json',import.meta.url);
const references=JSON.parse(await readFile(referenceFile,'utf8'));
const fringeLandmarks={};
const dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const average=(a,b)=>(a+b)/2;
for(const ref of references){
  const source=path.join(ref.generation==='22期生'?extraPortraits:path.join(stage,'members img'),ref.referenceFile);
  const [x,y,r,b]=ref.faceBox;
  const {data,info}=await sharp(source).extract({left:x,top:y,width:r-x,height:b-y}).removeAlpha().raw().toBuffer({resolveWithObject:true});
  const tensor=face.tf.tensor3d(new Uint8Array(data),[info.height,info.width,3],'int32');
  let points;
  try{points=(await face.nets.faceLandmark68Net.detectLandmarks(tensor)).positions;}finally{tensor.dispose();}
  fringeLandmarks[ref.id]=[36,45].map(i=>[Math.round(points[i].x+x),Math.round(points[i].y+y)]);
  const angle=Math.atan2(points[45].y-points[36].y,points[45].x-points[36].x);
  const p=points.map(v=>({x:v.x*Math.cos(angle)+v.y*Math.sin(angle),y:v.y*Math.cos(angle)-v.x*Math.sin(angle)}));
  const w=dist(p[0],p[16]),left=dist(p[36],p[39]),right=dist(p[42],p[45]);
  const eye=average(left,right);
  const vertical=(a,b)=>p[a].y-p[b].y;
  const metrics={eyeWidth:eye/w,
    eyeOpen:average(dist(p[37],p[41])/left,dist(p[44],p[46])/right),
    eyeTilt:average(vertical(39,36)/left,vertical(42,45)/right),
    browArch:average((average(p[17].y,p[21].y)-p[19].y)/left,(average(p[22].y,p[26].y)-p[24].y)/right),
    browGap:average(vertical(37,19),vertical(44,24))/eye,
    noseWidth:dist(p[31],p[35])/w,
    lipFullness:dist(p[51],p[57])/dist(p[48],p[54]),
    smile:((p[62].y+p[66].y)/2-(p[48].y+p[54].y)/2)/dist(p[48],p[54]),
    jawRatio:dist(p[4],p[12])/w};
  ref.features=Object.fromEntries(Object.entries(metrics).map(([k,v])=>[k,Number(v.toFixed(3))]));
}
await writeFile(referenceFile,JSON.stringify(references,null,2)+'\n');
await writeFile(new URL('../artifact/v3-roster/style-masters/fringe-landmarks.json',import.meta.url),JSON.stringify(fringeLandmarks)+'\n');
console.log(`Measured eyes, brows, nose, lips and jaw on ${references.length} named reference portraits`);
