import { unitLooks,unitLabels } from './unitCatalogue.js';
import { drawUnit,unitAccessory } from './unitArt.js';
import { theaterCostume, musicCostume, schoolCostume, stageFeather, musicBow, tartan,
  popstarCostume, mtCostume, mtOpeningCostume, sukiCostume, sukiRoomCostume, flower, pastelBow, goldHat } from './performanceCostumes.js';
import {sukiWardrobe} from './sukiishWardrobe.js';
import { theaterLabels } from './theaterCatalogue.js';
import { suits as ensembleSuits, stageAccessory, ensembleArt } from './theaterEnsembles.js';
import { AVATAR_RIG_V3_COMMON_OUTFITS } from './avatarRigSchema.js';
import { trainingNames } from '../../assets/v3/avatars/trainingNames.js';

const suits={...ensembleSuits,...unitLooks};
export const outfits = {
  ...Object.fromEntries(Object.entries(AVATAR_RIG_V3_COMMON_OUTFITS).map(([id, o]) => [id, o.label])),
  theater:'劇場 MC · 粉紅流蘇（公演未辨）', ...theaterLabels, ...unitLabels,
  mv_sukiish:'好きish · 舞會', mv_sukiish_room:'好きish · 戀愛司令室',
};
const colors = {
  handshake_tv: ['#fcf0da','#ddbe98','#b48b56','#f6eada'],
  training: ['#f69dbb','#232638','#fff5e3','#faf8f1'],
  concert_music: ['#b52539','#392132','#e2ba61','#302b32'],
  theater: ['#ec77af','#b24e86','#fbc5d9','#bca186'],
  mv_other: ['#3d3b47','#292831','#c2b5b7','#35313a'],
  theater_popstar:['#f4d1d7','#cabacb','#fcf2db','#fff8f2'],
  theater_mt:['#d4a545','#2b272c','#f1d688','#28252a'],
  theater_mt_opening:['#49503d','#292a28','#d1ae61','#302e2c'],
};
// The photograph shows a shared bib over several combinations of practice clothes.
const trainingKits=[
  colors.training,
  ['#f69dbb','#282838','#30303d','#faf8f1'],
  ['#f69dbb','#e8e5e3','#373642','#faf8f1'],
  ['#f69dbb','#a7aab4','#f8f3ed','#f5f3ef'],
  ['#f69dbb','#252838','#795561','#faf8f1'],
];
function palette(style,member) {
  if(suits[style])return suits[style].palette;
  if(style==='mv_sukiish'||style==='mv_sukiish_room'){
    const kit=sukiWardrobe(member);
    return style==='mv_sukiish'?[kit.prom.sleeve,'#302e39','#fff7ea','#28262c']:
      [kit.sleeve,kit.side,'#fff9ef',kit.front];
  }
  return style==='training'?trainingKits[Number(member?.id??0)%trainingKits.length]:colors[style];
}
export const path = (d,fill) => `<path fill="${fill}" fill-rule="evenodd" d="${d}"/>`;
export const group = (id,content,transform='') => `<g id="${id}"${transform ? ' transform="'+transform+'"' : ''}>${content}</g>`;
export const oval = (x,y,rx,ry,fill) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
const mix = (a,b,t) => ({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
function capsule(a,b,r1,r2,color) {
  const dx=b.x-a.x, dy=b.y-a.y, length=Math.hypot(dx,dy), nx=-dy/length, ny=dx/length;
  const edge=(p,r)=>`${(p.x+r*nx).toFixed(2)},${(p.y+r*ny).toFixed(2)}`;
  return path(`M${edge(a,r1)}L${edge(b,r2)}A${r2} ${r2} 0 0 0 ${edge(b,-r2)}L${edge(a,-r1)}A${r1} ${r1} 0 0 0 ${edge(a,r1)}Z`,color);
}
// Start inside the armhole and round onto the outer arm. The inner end follows
// the collar while the outer edge and hem turn with the arm.
function shoulderToArm(a,end,startWidth,endWidth,color) {
  const {side,shoulder:s,elbow:e}=a;
  const length=Math.hypot(e.x-s.x,e.y-s.y);
  const dx=(e.x-s.x)/length,dy=(e.y-s.y)/length;
  const nx=side*dy,ny=-side*dx;
  const at=(p,across,along=0)=>
    `${(p.x+nx*across+dx*along).toFixed(2)},${(p.y+ny*across+dy*along).toFixed(2)}`;
  const turn=Math.min(8,Math.hypot(end.x-s.x,end.y-s.y)*.5);
  const inner=`${s.x-side*17},${s.y-15}`;
  // Above horizontal the underside folds back into the armhole. Keep it
  // attached as the elbow rises past the shoulder.
  let underarm='';
  if(dy<0){
    const edge={x:s.x-nx*startWidth+dx*turn,y:s.y-ny*startWidth+dy*turn};
    const fold=mix(edge,{x:s.x-side*6,y:s.y+9},Math.min(1,-dy*3));
    underarm=`L${fold.x.toFixed(2)},${fold.y.toFixed(2)}`;
  }
  return path(`M${inner}Q${at(s,startWidth,-7)} ${at(s,startWidth,turn)}L${at(end,endWidth)}A${endWidth} ${endWidth} 0 0 ${side>0?1:0} ${at(end,-endWidth)}L${at(s,-startWidth,turn)}${underarm}Z`,color);
}
// A cuff follows its sleeve's axis and stays flat across the wrist at every angle.
function band(a,b,lo,hi,halfWidth,fill) {
  const p=mix(a,b,lo), q=mix(a,b,hi), d=Math.hypot(b.x-a.x,b.y-a.y);
  const nx=(a.y-b.y)/d*halfWidth,ny=(b.x-a.x)/d*halfWidth;
  return path(`M${p.x+nx} ${p.y+ny}L${q.x+nx} ${q.y+ny}Q${q.x} ${q.y+2} ${q.x-nx} ${q.y-ny}L${p.x-nx} ${p.y-ny}Z`,fill);
}
export function handShape(a,skin,raise) {
  if(!raise)return `<g transform="translate(${a.wrist.x} ${a.wrist.y}) rotate(${-a.side*a.angle}) scale(${a.side} 1)">${path('M-7.4 -2Q-10 4 -9.8 11Q-11.5 16 -8.4 18.6Q-6.6 19.6 -6 17Q-3 23 2.2 22.5Q10.2 21.8 9.6 13.4Q10 6 7.3 -2Z',skin)}</g>`;
  const f=raise;
  const d=`M-7 -2Q-11 4 -11 10L${-10-5*f} ${12+3*f}Q${-16-3*f} ${18+3*f} -12 18L-8 16Q-7 23 -3 24L${-3-3*f} ${25+5*f}Q-3 ${28+5*f} 0 ${24+3*f}L2 23Q4 ${28+5*f} 6 ${24+4*f}L7 21Q10 ${24+3*f} 11 19L9 11Q11 3 7 -2Z`;
  return `<g transform="translate(${a.wrist.x} ${a.wrist.y}) rotate(${-a.side*a.angle}) scale(${a.side} 1)">${path(d,skin)}</g>`;
}
function practiceForearm(e,w,p) {
  return capsule(e,mix(e,w,.78),13.7,11.7,p[2])
    +band(e,w,.81,.99,9.5,p[2])+band(e,w,.91,.94,9.5,p[2]==='#30303d'||p[2]==='#373642'?'#504e59':p[2]==='#795561'?'#866570':'#e3dacb');
}
function sleeveSegment(a,b,art) {
  const angle=Math.atan2(a.x-b.x,b.y-a.y)*180/Math.PI;
  return `<g transform="translate(${a.x} ${a.y}) rotate(${angle})">${art}</g>`;
}
function performanceForearm(e,w,style,p){
  if(style==='u73_kiseki_2')return capsule(e,mix(e,w,.81),12,10.4,p[0])
    +band(e,w,.78,.98,11.3,'#70364c')+band(e,w,.77,.80,11.4,'#aaa0a2');
  if(suits[style]?.sleeve==='long')return capsule(e,mix(e,w,.8),11.8,10.5,p[0])
    +band(e,w,.78,.99,10.2,p[0])+band(e,w,.89,.95,10.3,p[2]);
  if(style==='theater_mt_opening')return capsule(e,mix(e,w,.82),12,10.4,p[0])
    +band(e,w,.85,.99,10.2,p[0])+band(e,w,.96,1,10,'#863940')
    +[.39,.56,.73].map(f=>band(e,w,f,f+.054,11.2,p[2])).join('');
  if(style==='mv_sukiish_room')return band(e,w,.84,.99,9.3,p[2]);
  if(style==='theater_popstar')return capsule(e,mix(e,w,.78),11.7,10,p[0])
    +band(e,w,.72,.97,11,p[1])+band(e,w,.76,.79,11,p[2]);
  if(style==='training')return practiceForearm(e,w,p);
  if(style==='mv_other')return capsule(e,mix(e,w,.78),11.5,10,p[0])+band(e,w,.81,.94,10.4,'#f4efeb')
    +band(e,w,.78,.82,10.4,'#a79da2');
  if(style==='concert_music')return sleeveSegment(e,w,
    path('M-9 30Q0 28 10 30L12 42Q8 46 4 43Q0 47 -4 43Q-8 46 -12 42Z','#f6e8e7')
    +tartan([[-10,-6],[10,-6],[10,21],[14,34],[1,38],[-14,33]],.18)
    +path('M-14 32Q0 38 13 33L14 35Q1 41 -14 35Z','#d4a653'));
  return '';
}
function arm(a,style,skin,p,raise,member) {
  const side=a.side<0?'L':'R', {shoulder:s,elbow:e,wrist:w,hand:h}=a;
  let layers=group('upperArm'+side,shoulderToArm(a,e,11,9,skin))+group('forearm'+side,capsule(e,w,9,7.6,skin));
  layers+=group('hand'+side,handShape(a,unitLooks[style]?.gloves??skin,raise));
  if(suits[style]){
    const cut=style.startsWith('u74_pianist_')&&a.side>0?'bare':suits[style].sleeve;
    if(style==='u72_kaze_3'||style==='u72_kaze_2')p=[style==='u72_kaze_3'?'#e5ddc8':'#e8e1cc',p[1],p[2],p[3]];
    if(cut==='long')layers+=group('sleeveUpper'+side,shoulderToArm(a,e,13,11.8,p[0]))
      +group('sleeveLower'+side,performanceForearm(e,w,style,p));
    if(style==='u73_resistance_2')layers+=group('turnedCuff'+side,band(e,w,.67,.93,11,'#d05488')+(a.side<0?band(e,w,.92,1.04,11.6,'#db407b'):''));
    if(style==='u73_resistance_3'&&a.side<0)layers+=group('wristRibbon'+side,band(e,w,.89,1.04,12,'#8fc7d1'));
    if(style==='u72_ring_4'||(style==='u72_ring_1'&&a.side<0)){
      layers+=group('furSleeve'+side,band(s,e,.22,.43,15.4,'#f2eae0')+band(s,e,.35,.44,15,'#e1d7cc'));
    }
    if(cut==='short'||cut==='puff'){
      const radius=cut==='puff'?16:13;
      layers+=group('sleeveUpper'+side,shoulderToArm(a,mix(s,e,.25),radius,radius-1,p[0])+band(s,e,.32,.39,12,p[2]));
    }
  }else if(style==='theater_mt_opening'){
    let insignia=path('M-10 -5Q0 -9 12 -4L10 3Q1 7 -11 3Z',p[2]);
    for(let x=-9;x<11;x+=3)insignia+=path(`M${x} 2l2 0l-1 9l-1.5 1Z`,'#c3a15c');
    insignia+=path('M-8 14Q0 11 8 14L7 23Q2 28 0 28Q-5 26 -8 22Z','#353746')
      +path('M-7 15L0 19L7 15V17L0 21L-7 17ZM-7 19L0 23L7 19V21L0 25L-7 21Z','#f3eee4')
      +path('M-6 31H6L1 42H-1Z','#d6b164')+path('M-4 33H4L0 39Z','#39352e');
    layers+=group('sleeveUpper'+side,shoulderToArm(a,e,13,11.8,p[0])+sleeveSegment(s,e,insignia))
      +group('sleeveLower'+side,performanceForearm(e,w,style,p));
  }else if(style==='mv_sukiish_room'){
    const {cut}=sukiWardrobe(member);
    if(['jacket','collar','ruffle'].includes(cut)){
      const puff=cut==='jacket';
      layers+=group('sleeveUpper'+side,shoulderToArm(a,mix(s,e,puff ? .20 : .12),puff?15:12,puff?14:12,p[0])
        +band(s,e,puff ? .32 : .19,puff ? .38 : .23,puff?12.2:12,p[2]));
    }
    layers+=group('sleeveLower'+side,performanceForearm(e,w,style,p));
  }else if(style==='theater_popstar'){
    let epaulette=path('M-15 -4Q0 -9 15 -3L13 3Q0 7 -14 3Z','#fff1d8');
    for(let x=-12;x<=12;x+=3)epaulette+=path(`M${x} 2l2 -.4l-1 8l-1.6 .8Z`,'#f0dfbe');
    layers+=group('sleeveUpper'+side,shoulderToArm(a,e,13,11.7,p[0])+sleeveSegment(s,e,epaulette))
      +group('sleeveLower'+side,performanceForearm(e,w,style,p));
  }else if(style==='theater_mt'||style==='mv_sukiish'){
    const cap=shoulderToArm(a,mix(s,e,.22),14,12,p[0])+band(s,e,.25,.37,12.4,p[1])
      +band(s,e,.28,.31,12.5,p[2]);
    layers+=group('sleeveUpper'+side,cap);
  }else if(style==='training'){
    layers+=group('sleeveUpper'+side,shoulderToArm(a,e,15,13.7,p[2]));
    layers+=group('sleeveLower'+side,practiceForearm(e,w,p));
  }else if(style==='concert_music'||style==='mv_other'){
    let upper=shoulderToArm(a,e,12,11,p[0]);
    if(style==='concert_music')upper+=sleeveSegment(s,e,
      tartan([[-10,-5],[10,-4],[11,48],[-11,48]],.18)
      +tartan([[-12,-6],[10,-7],[18,7],[14,23],[1,19],[-16,23],[-18,9]],-.17)
      +path('M-16 21L1 17L15 21L14 24L1 20L-16 24Z','#402432'));
    layers+=group('sleeveUpper'+side,upper)+group('sleeveLower'+side,performanceForearm(e,w,style,p));
  }else if(style==='handshake_tv'){
    layers+=group('sleeveUpper'+side,shoulderToArm(a,mix(s,e,.49),15.5,13,p[0]));
  }else if(style==='theater'){
    layers+=group('wristband'+side,band(e,w,.87,.97,8.8,'#e88bb5'));
  }
  return layers;
}
export function waveForeground(body,style,skin,member) {
  if(!body.wave)return '';
  const a=body.arms[1], p=palette(style,member), e=a.elbow,w=a.wrist;
  let sleeve=performanceForearm(e,w,style,p);
  if(style==='u73_resistance_2')sleeve+=band(e,w,.67,.93,11,'#d05488');
  if(style.startsWith('u74_pianist_'))sleeve='';
  if(style==='u72_kaze_3'||style==='u72_kaze_2')sleeve=performanceForearm(e,w,style,[style==='u72_kaze_3'?'#e5ddc8':'#e8e1cc',...p.slice(1)]);
  return capsule(e,w,9,7.6,skin)+handShape(a,unitLooks[style]?.gloves??skin,body.wave)
    +(style==='theater'?band(e,w,.87,.97,8.8,'#e88bb5'):sleeve);
}
function resistanceSocks(hip,ankle,side,index){
  const dark='#302d39', patterned=index===1?side<0:index===2&&side>0;
  const start=patterned?.64:.49, color=patterned?(index===1?'#9c7b99':'#c96890'):dark;
  let fabric=capsule(mix(hip,ankle,start),ankle,10,8.8,color);
  if(!index){
    for(const at of [.50,.535])fabric+=band(hip,ankle,at,at+.012,10.15,'#e4dae0');
  }
  if(patterned){
    for(const at of [.66,.72,.78,.84]){
      const pt=mix(hip,ankle,at);
      for(const x of [-5,2])fabric+=path(`M${pt.x+x} ${pt.y-2}l2 2 -2 2 -2 -2Z`,dark);
    }
  }
  return fabric;
}
function legs(body,style,skin,p) {
  return body.legs.map(({side,hip,knee,ankle})=>{
    const suffix=side<0?'L':'R';
    // Project the lower-leg line backwards so existing stocking lengths still use their full-leg fractions.
    const calfOrigin=mix(ankle,knee,1/.48);
    const length=ankle.y-hip.y, slope=(ankle.x-hip.x)/length;
    const bend=side*(knee.x-hip.x-slope*(knee.y-hip.y));
    const trouserFrame=`matrix(${side} 0 ${slope} 1 ${hip.x} ${hip.y})`;
    const trouserColor=unitLooks[style]?.pants;
    const pants=style==='training';
    let layers=group('thigh'+suffix,capsule(hip,knee,14,11,skin))+group('shin'+suffix,capsule(knee,ankle,11,8,skin));
    if(trouserColor){
      const brocadeSuit=style==='u73_kiseki_2';
      const hem=style.includes('_kiseki_')&&!brocadeSuit?length*.68:length-5;
      let cut=path(`M-18 -12Q0 -19 18 -10Q${19+bend} ${length*.38} ${18+bend} ${length*.50}L16 ${hem}Q4 ${hem+5} -14 ${hem}L${-17+bend} ${length*.48}Z`,trouserColor)
        +path(`M4 6L6 ${hem-2}L8 ${hem-2}Z`,'#aa9f9a');
      if(brocadeSuit)for(const [offset,at] of [[-7,.26],[7,.43],[-5,.61],[6,.8],[-5,.91]]){
        cut+=`<g transform="translate(${offset} ${hem*at})">${flower(0,0,4,'#746974')}</g>`;
      }
      layers+=group('trousers'+suffix,cut,trouserFrame);
    }
    if(pants){
      const fold=p[1]==='#e8e5e3'?'#c9c4c4':p[1]==='#a7aab4'?'#898c97':'#393b4a';
      const fabric=path(`M-22 -5Q0 -14 22 -5Q26 30 ${23+bend} ${length*.53}L20 ${length-22}Q22 ${length-13} 15 ${length-8}L13 ${length-2}Q0 ${length+2} -10 ${length-3}L-12 ${length-10}Q-17 ${length-12} -16 ${length-20}L${-18+bend} ${length*.48}Q-20 38 -22 -5Z`,p[1])
        +path(`M19 20Q${23+bend*2} ${length*.50} 16 ${length-25}Q20 ${length-20} 16 ${length-16}L10 ${length-13}Q17 ${length-23} 15 ${length-33}Z M-11 ${length-14}Q-2 ${length-10} 10 ${length-12}Q1 ${length-7} -9 ${length-10}Z`,fold);
      layers+=group('trousers'+suffix,fabric,trouserFrame);
    }
    if(style==='theater'){
      const from=mix(calfOrigin,ankle,.51),length=ankle.y-from.y;
      let warmer=path(`M-11 0Q0 -4 11 0L15 ${length-8}Q2 ${length-3} -15 ${length-8}Z`,'#e66caa');
      for(const f of [.04,.35,.64]){
        const y=length*f,w=11.5+f*4;
        warmer+=path(`M${-w} ${y}Q0 ${y+3} ${w} ${y}L${w+1} ${y+length*.25}Q0 ${y+length*.30} ${-w-1} ${y+length*.25}Z`,'#ef81b8');
        for(let x=-w+2;x<w;x+=3)warmer+=path(`M${x} ${y+2}l1.5 0l-.3 ${length*.23}l-1 1Z`,'#db63a2');
      }
      const sandal=path('M-10 -5Q0 0 9 -5Q14 4 20 5Q25 6 23 11Q17 16 -11 12Z',skin)
        +path('M-12 10Q9 15 23 8L24 12Q12 19 -12 14ZM-10 -4L-8 -7L12 2L10 5ZM2 4L10 -2L13 0L6 7ZM12 7Q17 2 21 5L22 8Q16 6 13 10Z','#bc9b79');
      return layers+group('footwear'+suffix,`<g transform="matrix(1 0 ${(ankle.x-from.x)/length} 1 ${from.x} ${from.y})">${warmer}</g><g transform="translate(${ankle.x} ${ankle.y}) scale(${side} 1)">${sandal}</g>`);
    }
    const suit=suits[style];
    const resistance=suit?.song?.key==='resistance', sofa=suit?.song?.key==='sofa';
    const start=resistance?.88:style==='u73_kiseki_2'?.98:suit?.bootStart;
    let shaft=suit?(start<1?capsule(mix(calfOrigin,ankle,start),ankle,11.4,10.3,resistance?p[3]:suit.shaft)
      +band(calfOrigin,ankle,start,start+.018,11.5,resistance?p[3]:suit.shaft):'')
      :style==='theater_popstar'?capsule(mix(calfOrigin,ankle,.52),ankle,13,10,p[3])+band(calfOrigin,ankle,.52,.55,12.7,'#f0e4e5')
      :['theater_mt','theater_mt_opening'].includes(style)?capsule(mix(calfOrigin,ankle,.87),ankle,10.5,11,p[3])
      :style==='mv_sukiish'?capsule(mix(calfOrigin,ankle,.58),ankle,10.7,8.8,'#fcf5ed')+band(calfOrigin,ankle,.59,.61,10.7,'#e9e1dd')
      :style==='concert_music'?capsule(mix(calfOrigin,ankle,.69),ankle,12,11,p[3])
      :style==='mv_other'?capsule(mix(calfOrigin,ankle,.68),ankle,10,9,'#37343f'):'';
    if(resistance)shaft=resistanceSocks(calfOrigin,ankle,side,suit.index)+shaft;
    if(sofa&&suit.index!==1){
      const pt=mix(calfOrigin,ankle,start);
      shaft+=`<g transform="translate(${pt.x} ${pt.y})">${path('M-10 0Q-4 1 0 7Q5 1 10 0Q4 4 0 11Q-4 5 -10 0Z',suit.index===0?'#c79767':'#81665a')}</g>`;
    }
    let shoe=path('M-11 -7Q0 -13 12 -5Q14 .5 20 3.7Q28 6 26 13Q23 18 -11.5 15.5Q-15 10 -11 -7Z',p[3])
      +path('M-13 12Q5 16 26 10L26 14Q21 20 -12 16Z',p[1]);
    shoe+=style==='training'?path('M-1 -4L9 -.8L8 1L-2 -2ZM1 .2L12 3L11 5L0 2Z','#a9b1b2')
      :path('M-9 -3Q0 .5 12 -4L14 -.5Q3 4 -9 .7Z',style==='concert_music'?p[2]:p[1])+oval(8,-1,1.6,1.7,p[2]);
    shoe+=path('M12 6Q18 4 22 7Q17 6 13 7.5Z',style==='concert_music'?'#756677':'#fffcf4');
    if(style==='u73_kiseki_2')shoe+=path('M9 3Q22 1 25 10Q19 15 4 13Z','#cfc9c7');
    if(sofa)shoe=path('M-9 -6Q0 -9 9 -4Q12 3 20 5L25 8Q21 13 9 13L-2 9L-5 15L-11 15Z',p[3])
      +path('M-11 12H-5L-6 16H-11ZM6 12Q17 13 25 8Q23 14 10 15Z',suit.index===1?'#c5b9a7':'#48372e');
    return layers+group('footwear'+suffix,shaft+`<g transform="translate(${ankle.x} ${ankle.y}) scale(${side} 1)">${shoe}</g>`);
  }).join('');
}
function clothes(style,p,member,skin) {
  if(unitLooks[style])return drawUnit(style,skin);
  if(suits[style])return ensembleArt(style,skin);
  let lower='', detail='';
  if(style==='training'){
    const surname=member?.name.split(/\s+/)[0], print=trainingNames[surname];
    const hip=path('M-42 100Q0 94 42 100L42 126L24 141Q6 146 0 137Q-8 146 -25 141L-42 126Z',p[1]);
    const shirt=path('M-14 -9Q0 -3 14 -9L38 -4Q46 5 43 25L37 49H-37L-43 23Q-45 3 -37 -3Z',p[2]);
    const bib=path('M-18 -7Q-27 -8 -36 -3Q-32 21 -46 34L-44 88Q-46 106 -46 117Q-14 126 15 122Q34 122 46 118L43 87L46 34Q33 21 36 -3Q26 -8 18 -7Q13 11 0 13Q-13 11 -18 -7Z',p[0]);
    const binding=path('M-20 -7Q-15 10 0 15Q15 10 20 -7L17 -7Q12 8 0 11Q-12 8 -17 -7Z M-36 -3Q-32 19 -46 34L-44 37Q-28 22 -34 -4Z M36 -3Q32 19 46 34L44 37Q28 22 34 -4Z','#463341');
    const drape=path('M-43 39Q-42 69 -32 86Q-39 82 -42 73L-43 99L-45 113Z M43 82Q40 99 31 105Q38 103 44 96Z M-44 116Q0 126 45 116L45 118Q9 128 -44 118Z','#df85a5');
    return {lower:hip,top:shirt+bib+binding+drape+(print?group('surname',path(print,'#292532')):'')};
  }
  if(style==='theater')return theaterCostume();
  if(style==='theater_popstar')return popstarCostume();
  if(style==='theater_mt')return mtCostume();
  if(style==='theater_mt_opening')return mtOpeningCostume();
  if(style==='mv_sukiish')return sukiCostume(sukiWardrobe(member).prom);
  if(style==='mv_sukiish_room'){
    const room=sukiRoomCostume(sukiWardrobe(member));
    return {...room,top:path('M-31 48H31Q28 59 31 70Q0 75 -31 70Q-28 58 -31 48Z',skin)+room.top};
  }
  if(style==='concert_music')return musicCostume();
  if(style==='mv_other')return schoolCostume();
  const w=77,hem=173;
  lower=path(`M-35 78Q-50 103 ${-w} ${hem-6}Q0 ${hem+13} ${w} ${hem-6}Q48 97 35 78Z`,p[0]);
  for(const x of [-51,-31,-12,12,31,51])lower+=path(`M${x*.5} 83L${x} ${hem+(Math.abs(x)<32?2:-2)}l6 -1Z`,p[1]);
  lower+=path(`M${-w+4} ${hem-10}Q0 ${hem+7} ${w-4} ${hem-10}L${w-3} ${hem-8}Q0 ${hem+9} ${-w+3} ${hem-8}Z`,p[1]);
  const bodice=path('M-16 -8Q-32 -10 -42 0Q-45 14 -42 31L-35 79Q-35 91 -41 103Q0 115 41 103L36 79L42 26Q49 3 32 -4L15 -8Z',p[0])
    +path('M-40 18Q-32 44 -30 82L-34 103L-41 103L-35 79Z',p[1]);
  detail=path('M-35 74Q0 82 35 74L36 83Q0 90 -36 83Z',p[1]);
  for(const [x,y] of [[-25,28],[20,45],[-13,62],[31,96],[8,21],[-25,96]]) {
    for(let i=0;i<5;i++)detail+=oval(x+2.6*Math.cos(i*1.257),y+2.6*Math.sin(i*1.257),2.3,2.3,p[1]);
    detail+=oval(x,y,1.3,1.3,p[2]);
  }
  return {lower,top:bodice+detail};
}
export function drawAvatarBody(body,style,skin,member) {
  const p=palette(style,member), {rear,lower,top}=clothes(style,p,member,skin);
  const tx=`matrix(1 0 ${(body.hipX-body.shoulderX)/109} ${(body.hipY-body.shoulderY)/109} ${body.shoulderX} ${body.shoulderY})`;
  const neck=capsule({x:body.headX,y:body.headY-17},{x:body.shoulderX,y:body.shoulderY},13.5,14,skin)
    +`<g transform="${tx}">${path('M-12 -17Q-13 -9 -20 -6Q-31 -3 -37 2L-39 14Q-35 21 -34 29H34Q35 21 39 14L37 2Q31 -3 20 -6Q13 -9 12 -17Z',skin)}</g>`;
  return (rear?group('wingsAndTrain',rear,tx):'')+legs(body,style,skin,p)+group(style==='training'?'trouserSeat':'skirt',lower,tx)
    +group('neck',neck)+body.arms.map(a=>arm(a,style,skin,p,a.side===1?body.wave:0,member)).join('')
    +group('bodice',top,tx);
}
export function outfitAccessory(style,member) {
  if(unitLooks[style])return unitAccessory(style);
  if(suits[style])return stageAccessory(style);
  if(style==='training'||style==='mv_other'||style==='theater_mt_opening') return '';
  if(style==='theater_mt')return goldHat();
  if(style==='theater_popstar')return pastelBow('#ddc8e0','#fff2df');
  if(style==='mv_sukiish'){
    const {source,prom}=sukiWardrobe(member);
    if([5,38].includes(source)){
      const clip=(x,y,c)=>`<g transform="translate(${x} ${y}) scale(.45)">${pastelBow(c,'#ffefd8')}</g>`;
      return clip(0,0,prom.stripe)+clip(1,9,prom.sleeve);
    }
    return pastelBow(source===40?prom.ribbon:prom.main,prom.stripe);
  }
  if(style==='mv_sukiish_room')return flower(0,0,7,'#fff7e5')+flower(9,5,4,sukiWardrobe(member).front);
  const p=colors[style];
  if(style==='concert_music')return musicBow();
  if(style==='theater')return stageFeather();
  let petals='';
  for(let i=0;i<5;i++)petals+=oval(7*Math.cos(i*1.257),7*Math.sin(i*1.257),6,6,p[0]);
  return petals+oval(0,0,4,4,p[2]);
}
