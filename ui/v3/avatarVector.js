import {unitAnchor} from './unitArt.js';
import {unitLooks} from './unitCatalogue.js';
import { drawAvatarBody, group, oval, outfitAccessory, path, waveForeground } from './drawAvatarBody.js';
import {sukiWardrobe} from './sukiishWardrobe.js';
import { sampleAvatar } from './avatarMotion.js';
import { pitchedHead, pitchY } from './avatarPitch.js';

const ink='#382522';
const mix=(a,b,t)=>Math.round(a+(b-a)*t);
function tint(hex,to,t) {
  const value=[1,3,5].map(i=>mix(parseInt(hex.slice(i,i+2),16),parseInt(to.slice(i,i+2),16),t));
  return '#'+value.map(v=>v.toString(16).padStart(2,'0')).join('');
}
// Eye height, brow tilt, brow lift, lip curvature and cheek colour for each pose.
const expressions={
  neutral:[1,0,0,.47,.15], pleased:[.73,-4,2,.78,.34], celebrate:[.04,-6,6,1,.5],
  surprised:[1.52,4,9,0,.09], worried:[.82,-15,2,-.42,.17],
  sad:[.57,-17,-1,-.72,.19], frustrated:[.69,17,-2,-.25,.42], tired:[.36,-6,-3,-.05,.1],
};
// Neutral expression accents from the portrait review. Width and placement
// still come from the member's registered landmarks in every expression.
const portraitAccents={
  '6':{smile:.22},'9':{lip:1.24},'21':{smile:.27},'25':{smile:.28},
  '26':{smile:.31,eye:.94},'27':{lip:1.28,smile:.18},
  '29':{smile:.55,eye:.92},'38':{lip:1.37,smile:-.28},'46':{smile:.31,eye:.93},
};
function eyes(m,h,body,reaction) {
  const [open,angle,lift]=expressions[reaction];
  const spread=h.eyeSpan*(.31+(m.proportions.eyeSpacing-.45)*.2);
  const f=m.features, w=h.eyeSpan*(.202+2*(f.eyeWidth-.17)), baseH=w*(.64+2.1*(f.eyeOpen-.324));
  const y=pitchY(h.eyeY,54,body.pitch), aperture=open*(1-body.blink)*(1-(body.pitch||0)*.014)*(portraitAccents[m.id]?.eye??1);
  const browWidth=w*.90, browY=-baseH*1.6-lift-(f.browGap-.748)*24, browArch=5+(f.browArch-.242)*48;
  let brows='', lids='';
  for (const side of [-1,1]) {
    const x=spread*side, name=side===-1?'L':'R';
    const lip=aperture<.12 ? path(`M${-w} 0Q0 ${reaction==='celebrate'?-10:7} ${w} 0Q2 ${reaction==='celebrate'?-5:10} ${-w*.91} 2Z`,ink)
      : openEye(w,baseH,aperture);
    lids+=group('eye'+name,lip,`translate(${x} ${y}) rotate(${side*(.086-f.eyeTilt)*112}) scale(${-side} 1)`);
    const bw=browWidth;
    brows+=group('brow'+name,path(`M${-bw} 1Q${-.31*bw} ${-browArch} ${bw-2} -2Q${bw+1} -1 ${bw-1} 1.5Q${-bw*.15} ${4-browArch} ${-bw} 2.2Z`,tint(h.hair,'#98674d',.62)),
      `translate(${x} ${pitchY(h.eyeY+browY,55,body.pitch)}) rotate(${-side*angle}) scale(${-side} 1)`);
  }
  return brows+lids;
}
function openEye(w,baseH,a) {
  const H=baseH*a, low=H*.42;
  return (a>.58?path(`M${-w*.87} ${-H*.57}Q${-w*.4} ${-H*1.28} ${w*.21} ${-H*1.17}Q${-w*.46} ${-H*1.05} ${-w*.87} ${-H*.46}Z`,'#bb877c'):'')
    +path(`M${-w} 0Q${-w*.14} ${-H*1.75} ${w} 1Q${w*.55} ${low} ${-w*.8} ${low}Z`,'#fffaf5')
    +path(`M${-w*.48} ${-H*.54}Q0 ${-H*1.11} ${w*.41} ${-H*.56}Q${w*.55} 0 ${w*.32} ${low}H${-w*.36}Q${-w*.52} 0 ${-w*.48} ${-H*.54}Z`,'#4a312a')
    +path(`M${-w*.42} ${H*.08}Q0 ${H*.4} ${w*.42} 0L${w*.32} ${low}H${-w*.36}Z`,'#93664d')
    +oval(-w*.08,-H*.33,Math.min(2.35,H*.25),Math.min(2.35,H*.25),'#fffaf1')
    +oval(w*.26,H*.17,Math.min(.85,H*.1),Math.min(.85,H*.1),'#edcfad')
    +path(`M${-w*1.17} ${-H*.24}Q${-w} ${-H*.11} ${-w*.88} ${-H*.30}Q${-w*.04} ${-H*1.9} ${w} 1Q0 ${-H*1.49} ${-w*.83} 2Q${-w} 1 ${-w*1.17} ${-H*.24}Z`,ink);
}
function mouth(m,h,body,reaction) {
  const accent=portraitAccents[m.id];
  const curve=expressions[reaction][3]+(reaction==='neutral'?(accent?.smile??0):0), opened=body.viseme==='mbp'?0:body.talk;
  const width=h.mouthSpan*(.45+(m.proportions.mouthWidth-.4)*.45);
  const round=reaction==='surprised'||reaction==='tired';
  const vowel={a:[.95,15],i:[1.22,4],u:[.45,9],e:[1.1,9],o:[.59,15],mbp:[.87,0]}[body.viseme]??[1,12];
  const w=width*(round?.58:1)*(1+(vowel[0]-1)*(body.viseme?1:0));
  const smile=w*.34*curve+(m.features.smile-.07)*35, gap=opened*vowel[1]+(round?(reaction==='tired'?5:9):reaction==='celebrate'?8:0);
  const teeth=body.viseme!=='mbp' && (h.teeth||reaction==='pleased'||reaction==='celebrate');
  const opening=gap+(teeth && curve>0?7:0);
  const inner=opening>1?path(`M${-w} 0Q0 ${smile-gap*.7} ${w} 0Q0 ${smile+opening*2} ${-w} 0Z`,'#843d40'):'';
  const strip=teeth && curve>0?path(`M${-w*.80} .6Q0 ${smile-gap*.52} ${w*.8} .6Q0 ${smile+9} ${-w*.8} .6Z`,'#fff7ee'):'';
  const sheen=path(`M${-w*.27} ${smile*.53+opening+1.6}Q0 ${smile*.58+opening+3} ${w*.23} ${smile*.53+opening+1.8}Q0 ${smile*.59+opening+4} ${-w*.27} ${smile*.53+opening+1.6}Z`,'#f4aaa1');
  return group('mouth',path(`M${-w} 0Q${-w*.2} ${smile-gap*.9-2} 0 ${smile*.44-gap*.72-1}Q${w*.28} ${smile-gap*.87-2} ${w} 0Q0 ${smile+opening*2+5} ${-w} 0Z`,'#cf7775')+inner+strip+sheen,
    `translate(${h.mouthOffset} ${pitchY(h.mouthY,47,body.pitch)}) scale(1 ${(.96+(m.features.lipFullness-.278)*1.25)*(accent?.lip??1)})`);
}
export function eyeReplacement(member,h,b,reaction) { return eyes(member,h,b,reaction); }
export function mouthReplacement(member,h,b,reaction) { return mouth(member,h,b,reaction); }
export function headTransform(h,b) {
  return `translate(${b.headX} ${b.headY}) rotate(${b.tilt}) scale(1.045 1.025)`;
}
export function drawFace(member,h,b,reaction) {
  const warmth=expressions[reaction][4]+.09;
  const cheeks=[-1,1].map(s=>{
    const x=s*h.eyeSpan*.49, y=pitchY(h.eyeY+18,41,b.pitch);
    return oval(x,y,13.1,7.0,tint(h.skin,'#e38d8c',warmth*.44))
      +oval(x,y+.3,10,5.2,tint(h.skin,'#e99190',warmth*.79))
      +oval(x-1.5,y-1.3,2.3,.72,tint(h.skin,'#fff0e3',.39));
  }).join('');
  const noseH=16+(member.proportions.noseDepth-.24)*58;
  const nose=path(`M-.5 ${-noseH}Q1 ${-noseH-1} 1.5 ${-noseH+1}L-1.3 -3Q.3 0 6 -1.2Q8.4 -2 8.8 .1Q8.2 2 3.5 3.1Q-.5 4 -4.2 1.1Q-5.1 .4 -4.6 -1.2Z`,tint(h.skin,'#9f6351',.57))
    +oval(3.4,-3.3,2.2,1,tint(h.skin,'#fff3df',.53));
  return group('faceBase',path(pitchedHead(h,b.pitch).face,h.skin))+group('cheeks',cheeks)
    +eyes(member,h,b,reaction)+group('nose',nose,`translate(0 ${pitchY((h.eyeY+h.mouthY)*.5+2,70,b.pitch)}) scale(${1+(member.features.noseWidth-.164)*6} 1)`)+mouth(member,h,b,reaction);
}
export function hairArtwork(h) {
  return path(h.fringe,h.hair)+h.planes.map(([fill,d])=>path(d,fill)).join('');
}
export function accessoryPlacement(style,h,pitch=0,member){
  const anchors={theater:[.14,111,22],concert_music:[-.79,73,32],
    theater_popstar:[.55,94,27],theater_mt:[-.09,110,24],mv_sukiish:[.29,109,25],mv_sukiish_room:[-.66,70,27]};
  Object.assign(anchors,{mt_train:anchors.theater_mt,mirai_white:[-.16,101,25],reset_lace:[0,91,26]});
  const atTemple=style==='mv_sukiish'&&[5,38].includes(sukiWardrobe(member).source);
  const [side,rise,depth]=atTemple?[-.76,59,27]:(unitLooks[style]?unitAnchor(style):anchors[style])??[.74,48,34];
  return `translate(${h.eyeSpan*side} ${pitchY(h.eyeY-rise,depth,pitch)})`;
}
export function avatarParts(member,h,state) {
  const b=sampleAvatar({...state,heightScale:member.heightScale}), tx=headTransform(h,b);
  const drawing=pitchedHead(h,b.pitch);
  const extra=state.accessory ? outfitAccessory(state.outfit,member) : '';
  return {
    back:group('hairBack',path(drawing.silhouette,h.hair)+hairArtwork(drawing),tx),
    body:drawAvatarBody(b,state.outfit,h.skin,member),
    face:group('head',drawFace(member,h,b,state.reaction),tx),
    front:group('hairFront',path(drawing.front,h.hair)+drawing.frontPlanes.map(([fill,d])=>path(d,fill)).join(''),tx),
    accessory:group('outfitHairAccessory',extra?`<g transform="${accessoryPlacement(state.outfit,h,b.pitch,member)}">${extra}</g>`:'',tx),
    wave:group('wavingForearm',waveForeground(b,state.outfit,h.skin,member)),
    ...(state.microphone ? {mic:group('stageMicrophone',
      '<rect x="-4" y="-25" width="8" height="33" rx="4" fill="#342d39" stroke="#c3ac9e" stroke-width="1.5"/><ellipse cy="-28" rx="8" ry="10" fill="#665d68" stroke="#d8d3c8" stroke-width="2"/><path d="M-5 -30h10m-10 4h10" stroke="#a7a0aa" stroke-width="2"/>',
      `translate(${b.arms[1].hand.x} ${b.arms[1].hand.y}) rotate(-25)`)} : {}),
  };
}
export function avatarSvg(member,h,state) {
  return '<svg xmlns="http://www.w3.org/2000/svg" width="384" height="576" viewBox="0 0 384 576">'+Object.values(avatarParts(member,h,state)).join('')+'</svg>';
}
