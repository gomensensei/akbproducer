import { fill, line, dot, polygon, halfPlane, flower, goldScroll, mtCostume, goldHat } from './performanceCostumes.js';

// The sleeve follows the shoulder, elbow and wrist. Length of boot shafts is measured
// down the leg from the hip, so each cut also works on the shortest and tallest rigs.
const ivory='#fff9ef', ink='#272734', silver='#c1c7d1', gold='#dbb365';
function kit(sleeve,cloth,cuff,shoe,bootStart=1,shaft=shoe){
  return {sleeve,palette:[cloth,shoe==='#faf6ed'?'#cec8c4':'#38343c',cuff,shoe],bootStart,shaft};
}
const boot='#302d36', whiteShoe='#faf6ed';
export const suits={
  reset_stripe:kit('long',ivory,gold,boot,.55),reset_school:kit('long',ivory,'#c4bfc1',boot,.55),
  reset_neon:kit('bare','#ff9c36','#9be0d1','#249d9b',.57,'#60cbbb'),reset_lace:kit('puff',ivory,'#eadacc',whiteShoe),
  reset_plaid:kit('short','#8a3648',ink,boot,.62),reset_flip:kit('long',ivory,ink,boot,.62),
  pop_rose:kit('bare',ivory,ink,boot,.89),pop_evening:kit('puff','#b6b3b7','#3e4149',boot),
  pop_mint:kit('long','#b0ded1','#f3b7ca',whiteShoe),
  koko_royal:kit('long','#f6ead3',gold,whiteShoe),koko_lemon:kit('puff',ivory,'#e8c785',whiteShoe,.86),
  koko_silver:kit('long','#9ba4b4','#e3e6e9',boot,.84),koko_flower:kit('long','#f6e8d8','#f1d6c7',whiteShoe),
  koko_tartan:kit('long','#4b3447',ivory,boot,.83),
  mt_metal:kit('short','#9daaba','#dce3e7',boot,.81),mt_fluoro:kit('short','#322d39','#e9bd41',whiteShoe),
  mt_lavender:kit('puff','#e7c7d8','#f6e5dc',boot,.86),mt_jacket:kit('long','#f0ece8','#322e3b',whiteShoe),
  mt_pastel:kit('puff','#e7d8e7',ivory,whiteShoe),mt_train:kit('short','#d4a545','#f1d688',boot,.87),
  tewo_check:kit('long',ivory,ink,boot,.85),tewo_cheer:kit('bare',ivory,'#7194ca',whiteShoe),
  tewo_stripe:kit('long','#c7c6d0',ivory,whiteShoe,.85),tewo_white:kit('bare',ivory,'#ecdfd0',whiteShoe),
  tewo_rock:kit('long','#393543','#9c94a1',boot,.50),tewo_teal:kit('bare','#16484a',gold,boot,.50),
  mirai_check:kit('long',ivory,'#bcb5b6',boot,.83),mirai_white:kit('long','#eeeef0',ink,boot,.87),
  mirai_tartan:kit('short','#786568','#494553',boot,.84),
};

const body=[[-36,-3],[-18,-8],[0,-2],[17,-8],[36,-3],[42,18],[33,72],[-33,72],[-42,18]];
const belt=(c,y=67)=>fill(`M-34 ${y}Q-2 ${y+4} 34 ${y}v8Q0 ${y+12} -34 ${y+8}Z`,c);
const collar=(c=ivory)=>fill('M-19 -8L0 0L-10 15L-27 -1ZM19 -8L0 0L10 15L27 -1Z',c);
const tie=c=>fill('M-5 3L5 3L3 10L6 36L0 43L-5 36L-2 10Z',c);
const bow=c=>fill('M0 8Q-19 -3 -19 6L-17 16L-2 11L-11 30L-4 26L0 13L6 28L12 30L3 11L17 16L19 5Q15 0 0 8Z',c)+dot(0,9,3,c);
const dressTop=c=>fill(polygon(body),c);
const sleeveless=c=>fill('M-25 -6L-15 -8Q0 4 15 -8L26 -6Q25 16 38 22L32 76H-32L-38 22Q-25 13 -25 -6Z',c);
const pleats=(c,shade,h=145,w=66)=> {
  let art=fill(`M-33 67Q0 72 33 67Q47 96 ${w} ${h-4}Q5 ${h+10} ${-w} ${h-4}Q-48 98 -33 67Z`,c);
  for(const f of [-.82,-.52,-.21,.15,.47,.78]){
    const x=Math.round(w*f),y=h+2-Math.round(7*f*f);
    art+=fill(`M${Math.round(31*f)} 76Q${x*.8} ${h-22} ${x} ${y}l6 .2Z`,shade);
  }
  return art;
};
function weave(points,base,band,thread,grid=true,tilt=.1,interval=16){
  let art=fill(polygon(points),base);
  for(const [nx,ny] of grid?[[1,tilt],[-tilt,1]]:[[1,tilt]]){
    const coords=points.map(([x,y])=>nx*x+ny*y);
    for(let v=Math.floor(Math.min(...coords)/interval)*interval-interval;v<Math.max(...coords);v+=interval){
      for(const [offset,width,color] of [[0,interval*.29,band],[interval*.5,1,thread]]){
        const from=v+offset, slice=halfPlane(halfPlane(points,nx,ny,from),-nx,-ny,-from-width);
        if(slice.length>2)art+=fill(polygon(slice),color);
      }
    }
  }
  return art;
}
function tailored(c,edge,shirt=ivory){
  return dressTop(c)+fill('M-17 -8L0 44L18 -8Q0 -2 -17 -8Z',shirt)
    +line('M-20 -5L-26 8L-17 13L-23 18L0 46L23 17L16 12L25 6L20 -5M0 46V70M-30 52l15 2M17 54l13 -3',edge,1.7)
    +dot(1,51,2.1,edge)+dot(1,63,2.1,edge);
}
const skirtPanel=[[-34,69],[34,69],[65,139],[35,146],[-29,148],[-65,141]];
function checkSkirt(base,band,thread,tilt=.13){
  return weave(skirtPanel,base,band,thread,true,tilt)+line('M-62 139Q0 153 62 138',band,2);
}
function flowerSpray(x,y,scale,pink,leaf){
  return `<g transform="translate(${x} ${y}) scale(${scale})">`+
    fill('M-1 3Q-12 4 -15 -3Q-7 -6 -1 3ZM4 4Q10 -6 17 -5Q16 3 4 4Z',leaf)
    +flower(0,0,6.8,pink)+line('M-4 1Q-5 -6 0 -5Q7 -4 4 2Q2 5 -1 3Q-3 1 1 0',leaf,1.2)+'</g>';
}
function scatter(sites,pink,leaf){
  return sites.map(([x,y,s=1])=>flowerSpray(x,y,s,pink,leaf)).join('');
}
const lace=(y,w,c)=>Array.from({length:13},(_,i)=>{
  const x=(i-6)*w/6,py=y+4*(1-(x/w)**2);
  return line(`M${x-w/12} ${py-2}q${w/12} 8 ${w/6} 0`,c,2)+dot(x,py+2,1.3,c);
}).join('');
function petalsDress(color,fold,h=183){
  return pleats(color,fold,h,70)+fill(`M-33 72Q-35 112 -62 ${h-7}Q-37 ${h+5} -17 ${h-2}Q2 ${h+9} 18 ${h-4}Q45 ${h+2} 64 ${h-9}Q37 121 30 72Z`,color)
    +line(`M-19 86Q-23 134 -40 ${h-5}M13 87Q20 141 40 ${h-5}`,fold,1.8);
}
const buckle=(c)=>fill('M-8 66H8V76H-8Z',c)+fill('M-5 68H5V73H-5Z',ink);
const jewel=(x,y,r,c)=>fill(`M${x} ${y-r}l${r*.7} ${r}l${-r*.7} ${r}l${-r*.7} ${-r}Z`,c);
function checksTop(a,b,c){return weave(body,a,b,c);}
function ruffle(y,w,c){
  let d=`M${-w} ${y-7}Q0 ${y-2} ${w} ${y-7}l3 7`;
  for(let i=0;i<12;i++)d+=`q${-w/12} 7 ${-(w+3)/6} 0`;
  return fill(d+'Z',c);
}
function metallicPanels(h,w){
  return [-2,-1,0,1,2].map((i)=>fill(`M${i*12} 74L${i*w/3-7} ${h-4}L${i*w/3+6} ${h-3}Z`,i%2?'#cbd3de':'#7a8b9f')).join('');
}
function printPanel(x,y,w){
  const letters=fill('M1 1h1v4h3v1H1ZM6 1h4v1H7v1h2v1H7v1h3v1H6ZM11 1h1l1 3l1 -3h1l-2 5ZM16 1h4v1h-3v1h2v1h-2v1h3v1h-4Z','#252430');
  return `<g transform="translate(${x} ${y}) scale(${w/22})">`+fill('M0 0h22v8H0Z','#f7f3ec')+letters+'</g>';
}
export function ensembleArt(id,skin){
  let lower,top,rear='';
  switch(id){
    case 'mirai_check':
      lower=checkSkirt('#89858a','#403f49','#cac6c3')+weave([[9,77],[35,71],[58,123],[18,138]],'#504e57','#77767f',ivory,true,-.3);
      top=tailored('#44434c','#a4a2aa')+fill('M-30 -4L-9 39L2 45L-14 82L-37 74Z','#35343e')+tie('#45414d')+line('M9 34q7 14 19 0',silver,1.7)+dot(28,32,2.7,silver);break;
    case 'mirai_white':
      lower=pleats('#d4d3d7','#a7a8b1')+fill('M20 73L38 72Q47 120 64 179Q46 180 35 168L14 87Z','#bcbcc6');
      top=tailored('#f5f3f0',ink)+collar()+tie(ink)+line('M-37 18L-32 64L-39 88L-10 96L0 74L11 95L39 85L33 65','#eeedf0',8)+line('M-38 87L-10 95L0 75L11 94L39 84',ink,2);break;
    case 'mirai_tartan':
      lower=checkSkirt('#8e7079','#434c57','#d2aa9b')+weave([[-34,72],[24,73],[-17,136],[-59,141]],'#8b6b74','#575264','#b89e82',true,-.36);
      top=checksTop('#897179','#465463','#c5a494')+collar('#5e5a66')+belt(ink)+buckle(silver);break;
    case 'koko_royal':
      rear=fill('M-36 -3Q-53 62 -91 231Q-68 247 -41 241L-16 66H16L44 241Q67 248 93 228Q55 79 37 -3Z','#cfb77c')+line('M-89 229Q-62 205 -38 34M88 229Q60 192 37 34','#f5dda2',3);
      lower=pleats('#f4e9d4','#d6c59e',247,81)+line('M-78 235Q0 253 78 235',gold,4)+[-57,-29,0,29,57].map(x=>goldScroll(x,236-Math.abs(x)*.10,.84)).join('');
      top=dressTop('#f8efd9')+fill('M-37 -4Q-9 2 0 45Q11 1 37 -4L30 17L0 56L-31 17Z','#dfc790')+goldScroll(0,48,1.18)+belt(gold);break;
    case 'koko_lemon':
      lower=checkSkirt('#f2d564','#d9b84f','#fff0a7');
      top=dressTop('#f7dd72')+[-1,0,1].map((n)=>jewel(n*21,28,14,'#dfb950')+jewel(n*21+4,50,9,'#f9efb6')).join('')+collar()+bow('#d7ba65')+belt('#f9e5a3');break;
    case 'koko_silver':
      lower=pleats('#373942','#23232c',140)+line('M-62 134Q0 145 62 134',silver,2);
      top=tailored('#a1aaba','#f2f0f1',ink)+fill('M-33 4L-18 8L-28 37L-32 62L-38 59Z','#d6dbe1')+fill('M13 10L31 -1L26 29L14 41Z','#737f90')+line('M-8 67L23 18','#f8f5ee',2.5)+belt(ink)+buckle(silver);break;
    case 'koko_flower':
      lower=petalsDress('#f6e8d8','#d8bdaf',169)+fill('M-34 74Q2 92 34 72L69 161L32 180L11 168L-29 192L-66 155Z','#efe0ce')+scatter([[-23,109,.65],[15,113,.8],[-41,148,.72],[35,148,1],[0,163,.8],[-17,175,.55]],'#dfaeb5','#b5afa0');
      top=dressTop('#f6e8d8')+scatter([[-21,19,.74],[9,32,.6],[-14,49,.64],[24,51,.56]],'#dfb5b9','#bbb09f')+belt('#e0c8b3');break;
    case 'koko_tartan':
      lower=checkSkirt('#704756','#362f3f','#ad8e88')+weave([[5,72],[33,70],[63,136],[18,146]],'#494357','#302d3e','#b6a1a1',true,-.2);
      top=checksTop('#534052','#342f40','#a88789')+collar()+bow(ivory)+belt('#3e3441')+dot(0,42,2,gold)+dot(0,57,2,gold);break;
    case 'tewo_check':
      lower=ruffle(149,65,ink)+checkSkirt('#dcbb4f','#37343d','#f9df86');
      top=tailored(ivory,ink)+collar(ivory)+bow(ink)+fill('M-33 48l14 2v10l-14 -1ZM18 50l14 -2v11l-14 1Z',ink)+belt(ink);break;
    case 'tewo_cheer':
      lower=pleats(ivory,'#ccc7c5',139)+[-2,-1,0,1,2].map((n)=>fill(`M${n*11} 80L${n*20-7} 136L${n*20+3} 138Z`,['#dc5763','#e6ba54','#669ed3'][((n+2)%3)])).join('');
      top=sleeveless(ivory)+fill('M-34 17L0 33L34 17V27L0 43L-34 28Z','#de5966')+fill('M-33 31L0 47L33 31L31 38L0 55L-32 38Z','#609ccf')+fill('M-32 54H32L31 69H-31Z',skin)+belt('#eac65d');break;
    case 'tewo_stripe':
      lower=weave(skirtPanel,'#d6d4dd','#9696a4',ivory,false,.12,8)+ruffle(146,66,'#adaaba')+ruffle(130,59,'#d7d4df')+line('M-50 122Q0 137 52 123','#93919f',2);
      top=weave(body,'#d2d0db','#a5a3af',ivory,false,.09,8)+fill('M-24 -6L0 48L24 -6L14 -6L0 17L-14 -6Z',ivory)+bow('#dfa8bc')+belt('#868394')+fill('M-34 71L-6 78L-42 109ZM34 71L6 78L42 109Z','#9b98a8');break;
    case 'tewo_white':
      lower=petalsDress('#fffaf0','#e3d8c8',194)+lace(190,65,'#e0d8cd');top=sleeveless('#fffaf4')+line('M-18 -5Q0 11 18 -5','#d5ccbd',2)+scatter([[-18,8,.4],[-10,14,.36],[9,14,.36],[18,8,.4]],'#eee5d8','#d4caba')+belt('#eee3d1');break;
    case 'tewo_rock':
      lower=pleats('#34343c','#181a21',142)+metallicPanels(140,47).replaceAll('#cbd3de','#54525d').replaceAll('#7a8b9f','#26262f');
      top=tailored('#383440','#a49ca8','#262833')+fill('M-27 -4L4 32L-17 20L-22 26Z','#59535f')+line('M-14 69L22 19M-31 48l13 6','#d2ced3',2.5)+belt(ink)+buckle(silver);break;
    case 'tewo_teal':
      lower=pleats('#20494b','#163638',141)+line('M-64 137Q0 151 64 137',gold,2.6);
      top=sleeveless('#254747')+line('M-25 -4Q-13 8 0 12Q14 7 25 -4',gold,2)+belt(gold);break;
    case 'reset_stripe':
      lower=weave(skirtPanel,'#545c41','#303335','#bbad77',false,.14,15);
      top=weave(body,'#565d43','#303335','#b5a771',false,.05,13)+collar()+tie('#363638')+belt(ink)+buckle(gold)+line('M-37 -2l12 -2M26 -4l11 3',gold,5);break;
    case 'reset_school':
      lower=pleats('#383948','#252635',142);
      top=dressTop('#54789a')+fill('M-24 -7L0 49L24 -7Q0 3 -24 -7Z',ivory)+collar()+tie('#343f52')+line('M-24 -5L0 49L24 -5M0 49V72','#294a68',2.8)+dot(1,58,2,gold)+dot(1,67,2,gold);break;
    case 'reset_neon':
      lower=pleats('#ff923a','#d7553d',130)+fill('M-34 75L36 72L49 98L-54 119Z','#38b9ae');
      for(let x=-59;x<=57;x+=5)lower+=line(`M${x} ${125+5*(1-(x/60)**2)}l-2 ${12+(x+60)%7}`,x%2?'#f8bc47':'#ec783a',3);
      top=sleeveless('#f78d34')+fill('M-28 -3L-13 -6L34 34L31 49Z','#45c2b5')+line('M-28 8L31 58','#ffe79b',2.6)+belt('#4cbfb2');break;
    case 'reset_lace':
      lower=petalsDress('#fff5df','#e1c9b2',159)+ruffle(155,67,'#f5e6d3')+lace(154,66,'#d9c8b5')+lace(142,59,'#e2cbb4');
      top=dressTop('#fff7e7')+collar('#e9d8c1')+lace(25,27,'#e1cdb7')+bow('#dfc4aa')+belt('#e9d3bc');break;
    case 'reset_plaid':
      lower=checkSkirt('#9b4353','#373440','#d7aaa3');top=checksTop('#904453','#39353f','#ceb1a6')+collar()+tie(ink)+belt(ink);break;
    case 'reset_flip':
      lower=pleats('#f185b2','#d45e91',146)+ruffle(131,60,ink)+fill('M-34 70H34L60 123Q24 127 0 116Q-24 128 -60 123Z','#34323a')+line('M-54 122Q-22 130 0 119Q25 129 55 122','#f4eae9',2);
      top=tailored('#34303b',ivory)+collar()+tie('#34303d')+belt('#e4e0db');break;
    case 'pop_rose':
      lower=petalsDress('#f8f0df','#d8c9bb',151)+scatter([[-24,89,.9],[17,87,.76],[-4,110,1.25],[34,115,.87],[-42,126,1.18],[19,138,.88]],'#bd5261','#4d604c')+lace(148,64,ink);
      top=sleeveless('#faf1e1')+scatter([[-19,23,.79],[19,38,.8],[-12,54,.72]],'#bf5361','#4e624e')+collar(ivory)+bow(ink)+belt(ink);break;
    case 'pop_evening':
      lower=petalsDress('#404453','#777989',172)+lace(168,67,'#9ea2aa');
      top=dressTop('#474b5a')+fill('M-24 -7Q0 5 24 -7L16 15L13 69Q-1 73 -14 69L-18 16Z','#c4c2c2')+[-1,0,1,2].map(n=>goldScroll(0,n*13+26,.72).replaceAll('#e6bb58','#696b76').replaceAll('#fff0a1','#e9e5e1')).join('')+belt('#353844');break;
    case 'pop_mint':
      lower=pleats('#a2dccc','#7db9b0',143)+line('M0 77V142','#77b8ae',1.5)+[89,105,121,135].map(y=>dot(0,y,2.2,'#f8e6db')).join('');
      top=dressTop('#b3e2d4')+fill('M-17 -8L0 39L17 -8Q0 0 -17 -8Z','#f3c5d2')+collar('#f9dee3')+line('M-19 -5L0 40L18 -5M0 40V62M-30 43l13 1M17 45l13 -2','#dc9bb0',2.5)+belt('#f2becb',61);break;
    case 'mt_metal':
      lower=pleats('#a9b7c6','#62768d',143)+metallicPanels(143,63);
      top=dressTop('#9eafc1')+fill('M-38 1L-18 -5L-24 37L-34 63Z M14 8L37 0L29 40Z','#cbd6de')+line('M0 -2V70','#45576c',2)+fill('M-29 17l16 1v6l-8 4l-8 -4ZM13 18l16 -1v7l-8 4l-8 -4Z','#75879b')+belt('#617084')+buckle(silver);break;
    case 'mt_lavender':
      lower=pleats('#e5c6d7','#cdacbd',144)+ruffle(146,67,'#f4e3dc')+lace(145,66,'#d7b9c6')+ruffle(136,62,'#f7eae4')+lace(126,58,'#bd9aab');
      for(let row=0;row<4;row++)for(let x=-2;x<=2;x++)lower+=flower(x*(13+row*2)+(row%2)*3,83+row*12,3.1,'#d4b1c6');
      top=dressTop('#e9cedd')+scatter([[-24,9,.5],[23,9,.5],[-7,27,.47],[16,39,.41],[-14,55,.48]],'#d3abc4','#d7b7c6')+bow('#e4bfd3')+belt('#f6e9da');break;
    case 'mt_fluoro':case 'mt_jacket':
      lower=pleats('#282733','#46414e',128)+fill('M-32 67Q1 75 34 67L62 116Q63 150 44 170L21 146L13 98Q-4 122 -56 127Z','#eeb346')+line('M-52 124Q-15 121 13 94L24 145','#ffde80',2);
      top=dressTop('#292832')+fill('M-34 12L-15 5Q0 15 19 5L35 13L28 55L-30 54Z','#f5ba45')+line('M-21 10L-16 48M18 10L14 49M-30 53L28 55',ink,2.7)+fill('M-30 58H30L32 69H-32Z',skin)+belt(ink);
      if(id==='mt_jacket'){
        top+=fill('M-36 -3L-20 -6L-14 25L-18 72L-15 99L-44 96L-37 62L-43 19ZM21 -6L37 -2L42 20L37 65L43 97L15 99L17 71L13 25Z','#37343f');
        for(let y=3;y<91;y+=14)top+=printPanel(-36,y,16)+printPanel(18,y,16);
        top+=line('M-21 -5L-15 25L-18 70M21 -5L14 25L18 70',ivory,2);
      }
      break;
    case 'mt_pastel':
      lower=petalsDress('#e8dce9','#c3b6cf',184)+fill('M-9 74H9L16 182Q0 188 -15 182Z','#f5eaf0')+[92,110,128,146,164].map(y=>jewel(0,y,3.6,'#b8a6bd')).join('');
      top=dressTop('#ebdfeb')+line('M-23 -5Q0 11 23 -5','#f8f0f0',3)+belt('#b9a3b6')+[-23,-11,0,11,23].map(x=>jewel(x,72,3.3,'#fffaee')).join('');break;
    case 'mt_train':return mtCostume(false);
    default:throw Error('Unknown theater ensemble '+id);
  }
  return {lower,top,rear};
}

export function stageAccessory(id){
  switch(id){
    case 'mt_train':return goldHat();
    case 'mirai_white':return fill('M-39 0Q-47 -12 -28 -22Q-10 -33 17 -28Q42 -24 41 -10Q38 1 15 3L-22 9Z','#f4f1e9')+line('M-33 3Q3 7 32 -4','#c4bfc0',3);
    case 'reset_lace':return line('M-45 7Q-4 -18 45 4','#b6a590',3)+[-36,-18,0,18,36].map(x=>flower(x,-6+Math.abs(x)*.24,6.5,ivory)).join('');
    case 'tewo_white':case 'pop_evening':return flower(-3,0,7,ivory)+flower(7,4,4.5,'#e8ddd4')+fill('M-6 3Q-15 8 -14 0Q-11 -2 -6 3Z','#b2b19c');
    default:return '';
  }
}

export {body, skirtPanel, dressTop, sleeveless, belt, collar, tie, bow, pleats, weave, tailored, checkSkirt, flowerSpray, scatter, lace, petalsDress, jewel, ruffle, buckle};
