import { fill, line, dot, flower, goldScroll } from './performanceCostumes.js';
import { body, skirtPanel, dressTop, sleeveless, belt, collar, tie, bow, pleats, weave, tailored, checkSkirt, flowerSpray, scatter, lace, petalsDress, jewel, ruffle, buckle } from './theaterEnsembles.js';
import { unitLooks } from './unitCatalogue.js';

const white='#fff8ed',black='#302b38',gold='#dcb676',silver='#bdc1c9';
const position=(x,y,scale,drawing)=>'<g transform="translate('+x+' '+y+') scale('+scale+')">'+drawing+'</g>';
const seam=(y,w,c)=>line('M-'+w+' '+y+'Q0 '+(y+13)+' '+w+' '+y,c,2);
const studs=(x,ys,c)=>ys.map(y=>dot(x,y,2,c)).join('');
const corset=(c)=>line('M-12 24L12 38L-12 49L12 60M12 24L-12 38L12 49L-12 60',c,2.8);
const bib=(c)=>fill('M-21 -5Q0 4 21 -5L18 21Q13 31 0 33Q-14 31 -18 21Z',c);
const sailor=(c,d)=>fill('M-30 -5L-16 -8L0 3L16 -8L31 -4L0 35Z',c)+line('M-26 -3L0 28L26 -3',d,2)+tie(c);
const shorts=(c,d)=>fill('M-32 66Q0 73 32 66L46 124L7 132L0 111L-6 132L-46 124Z',c)+line('M0 76L0 111M-42 121L-9 128M9 128L42 121',d,1.8);
const tiers=(a,b,c,h=148)=>pleats(b,c,h,66)+ruffle(h-4,65,b)+pleats(a,b,h-18,60)+ruffle(h-19,59,a)+lace(h-18,58,c);
const panels=(a,b,h=157)=>fill('M-34 65L32 66L55 '+(h-22)+'L25 '+h+'L2 95L-25 '+(h-8)+'L-53 '+(h-21)+'Z',a)+line('M-26 77L-43 '+(h-27)+'M26 76L45 '+(h-25),b,1.8);
const floralSites=[[-17,20,.51],[18,36,.53],[-10,52,.6],[-18,91,.7],[28,106,.8],[-37,128,.72],[6,143,.63]];
const beads=(c)=>[[-26,12],[-16,19],[0,23],[15,19],[25,12],[-19,34],[8,41],[-8,55],[26,51],[-32,95],[16,104],[-13,126],[41,123]].map(([x,y])=>jewel(x,y,2,c)).join('');
const jacket=(a,c)=>fill('M-38 -3L-19 -7L-12 25L-16 78L-40 88L-36 48L-42 18ZM19 -7L37 -3L42 18L37 50L41 88L16 78L12 26Z',a)+line('M-20 -6L-26 4L-19 12L-23 17L-13 27M20 -6L26 4L19 12L23 17L13 27M-17 25L-18 75M17 26L18 75',c,1.8);
const heart=(x,y,s,c)=>position(x,y,s,fill('M0 8Q-18 -2 -14 -11Q-8 -20 0 -10Q9 -20 15 -10Q19 -2 0 8Z',c));
function gems(x,y,c){return position(x,y,.6,goldScroll(0,0,1))+dot(x,y,1.8,c);}
export function drawUnit(id,skin){
  const {a,b,c,index:i,song}=unitLooks[id];
  let top='',lower='',rear='';
  switch(song.key){
    case 'endroll':
      lower=shorts(a,b)+line('M-25 81l-7 42M-17 82l-5 43M21 82l4 42M29 81l6 41',b,1.3);
      top=weave(body,a,'#dad9db','#eeedef',false,.02,10)+tailored(a,c).replace(dressTop(a),'')+collar()+tie('#e4e1e1')+belt(c)+buckle(white);break;
    case 'byebye':
      lower=checkSkirt(c,'#99733c',black)+ruffle(142,65,c)+weave([[-32,71],[33,71],[54,112],[29,120],[-22,118],[-53,113]],b,'#623546','#c18b80')+ruffle(117,54,b);
      top=sleeveless(a)+line('M-4 0q-7 8 0 14t0 14t0 14t0 14',gold,3)+studs(3,[12,26,41,56],gold)+belt(black);break;
    case 'itoshisa':
      lower=pleats(a,black,137,47)+fill('M-34 70L-14 72L-37 164L-54 145ZM19 71L33 68L61 147L46 165Z',b);
      top=dressTop(a)+bib(b)+collar()+tie(black)+jacket(a,c)+scatter(floralSites.slice(0,3),c,black);break;
    case 'stoic':
      lower=petalsDress(b,'#c1cedb',156)+pleats(a,'#e5e0dc',143,61)+lace(143,59,c);
      top=dressTop(a)+collar('#eeebe7')+belt(c)+buckle(white)+beads(white)+line('M-31 12Q-10 18 0 26Q12 17 30 12','#d3ced0',1.6);break;
    case 'hankoki':
      lower=pleats(b,'#464451',139);top=dressTop(a)+sailor(c,a)+line('M-24 1L0 25L24 1',white,1.5)+seam(71,32,'#dad9df');break;
    case 'lollipop':
      lower=tiers(a,b,white,155)+ruffle(113,51,a)+lace(112,50,white)+position(-30,115,.52,bow(b))+position(30,115,.52,bow(b));
      top=dressTop(a)+bib(white)+lace(26,16,b)+bow(b)+belt(white)+corset(b);break;
    case 'kaze':
      lower=checkSkirt(b,c,'#ede1c9',i%2?.17:-.10);
      top=tailored(a,c,'#e9ddc6')+fill('M-34 0Q-26 -8 -18 -7L0 23L18 -8L34 -2L26 8L0 36L-25 9Z',b)+line('M-30 53l13 -5M18 48l12 5',b,3)+fill('M15 14h11v4h-3v12h-5V18h-3Z',c)+belt(b);
      if(i===1||i===2)top=dressTop(white)+collar()+tie('#443d3b')+jacket(a,c)+line('M-34 51l13 -3M21 48l13 3',c,2)+fill('M-31 14l8 -1v8l-4 3l-4 -3Z',i===2?'#6b805c':'#8f8069');
      break;
    case 'ring':
      if(i===3)rear=fill('M-36 69L31 70L63 178L40 186L28 126H-21L-35 180L-62 172Z',b);
      if(!i||i===4)rear=fill('M9 67L34 65L68 209Q44 212 18 163Z',b);
      lower=pleats(a,b,i===1?131:143,55)+seam(128,52,c)+line('M-29 76Q-3 107 29 78M-25 77Q-3 96 26 77',silver,1.7);
      top=sleeveless(a)+fill('M-34 9L-17 -5Q0 12 17 -5L34 9L23 19L0 12L-24 20Z',c)+lace(17,25,c)+(i===2||i===4?fill('M-32 55Q0 60 32 53L31 67H-32Z',skin):'')+belt(a);
      if(i===0||i===3){
        top=dressTop(a)+fill('M-16 -6Q0 6 16 -6L11 9L0 18L-12 9Z','#51434c');
        if(i===0)top+=fill('M-24 3L18 26L-21 24Z','#49424b')+line('M-21 4L19 26L-22 24',gold,1.2)+[[-15,14],[-5,18],[8,20]].map(([x,y])=>flower(x,y,2.7,'#e1d8c8')).join('')+fill('M-32 53Q0 59 33 52L31 69H-32Z',skin);
        top+=line('M-21 26Q0 43 19 28M-21 30Q2 55 17 33',gold,1.4);
        if(i===3)lower+=line('M-27 76Q-16 90 0 84M0 84Q11 95 29 76',gold,1.8);
      }
      break;
    case 'mermaid':
      lower=tiers(a,b,white,140)+ruffle(105,48,white);
      top=dressTop(a)+fill('M-38 -2Q-15 -8 0 1Q20 -8 38 -2Q26 23 0 26Q-22 22 -38 -2Z',white)+lace(23,26,b)+belt(white);break;
    case 'kiss':
      lower=tiers(i===2?b:a,i===2?white:b,c,146)+(i===0?heart(0,116,1.65,c)+heart(0,115,1.37,b):seam(115,49,c));
      top=dressTop(a)+bib(c)+bow(b)+heart(0,42,.7,a)+(i===2?fill('M-31 55Q0 60 31 54V69H-31Z',skin):belt(b));
      if(i===1)top+=beads(white);
      break;
    case 'resistance': {
      lower=pleats(i===0?'#484352':'#f1ebe0',i===0?'#332f3d':'#cfc8c2',130,54);
      if(i===0){
        lower+=fill('M-29 78l18 6 -15 10 5 10 -17 -4ZM16 94l19 -9 -6 12 12 6 -20 7Z','#896683')
          +line('M-36 108l22 -11 -7 8m23 -20l14 6m4 19l19 -3','#a59b9b',3);
      }else{
        lower+=line('M-30 82l34 11 -18 -1M10 87l22 12m-41 4l37 10',black,3.3)
          +line('M-33 99l18 9m20 5l26 6',i===1?'#827483':'#d9b541',4)
          +line('M-42 116l18 4m31 -18l16 3',i===1?'#8e8098':'#509dbd',3.6);
      }
      top=dressTop('#ede9e3')+collar()+jacket(a,i===1?b:'#e8dfdd');
      for(const side of [-1,1]){
        if(i<2){
          for(const x of [22,29,35])top+=line('M'+side*x+' 18l'+side*2+' 55',i===0?b:'#a98c99',i===0?1.8:.7);
        }
        top+=line('M'+side*21+' 54l'+side*13+' -2',b,2.3);
      }
      top+=position(-3,0,1.22,tie(i===0?c:'#25222b'))+position(3,1,1.07,tie(i===0?'#454254':i===1?c:'#b87b90'))
        +line('M0 14l6 -3M1 21l6 -3M1 28l6 -3M0 35l7 -4',i===0?'#d6cfce':'#272532',2.3);
      if(i===0)top+=position(-1,-2,.55,bow('#88936d'))+dot(0,30,1.8,silver)+belt('#b29b70',68)+buckle(gold);
      if(i>0)top+=studs(-4,[17,23,29,35],'#aa9eab');
      if(i>0){
        top+=line('M-17 -7q0 12 7 16m20 0q8 -6 8 -15',i===1?'#bd4079':'#748d96',3);
        for(const side of [-1,1])top+=dot(12*side,10,5,i===1?'#e04a8a':'#383b44')+dot(12*side,10,3.2,i===1?'#bb3874':'#e5e1d6');
      }
      if(i===2)top+=line('M-13 8l4 3M10 9l4 3','#5599a9',1.7)+dot(25,22,5,'#d5407a')+dot(23,31,4.4,'#8faccb')+line('M20 47q3 2 4 -2t3 1t4 -2','#d96692',1.8);
      break;
    }
    case 'kiseki':
      lower=shorts(b,c)+belt(black);top=dressTop(a)+weave([[-26,-4],[-15,-7],[0,21],[14,-7],[27,-4],[29,18],[33,70],[15,83],[1,72],[-14,83],[-34,71],[-30,17]],b,'#5e5660',c,true,.21,18)+collar(a)+bow(i===0?'#28272e':'#a59aa3')+studs(0,[33,46,60],silver);
      if(i===2)top=dressTop(white)+collar()+tie(black)+jacket(a,b)+scatter([[-27,17,.48],[31,27,.53],[-23,49,.62],[27,57,.56]],b,c)+flowerSpray(22,8,.75,black,b);
      if(i===1){
        lower=fill('M-33 65L33 65L40 99L17 94L4 78L-6 90L-38 100Z',white);
        top=dressTop(white)+fill('M-21 -4L0 13L19 -5L24 55L8 72L-2 64L-13 73L-26 58Z','#462b38')
          +scatter([[-10,22,.45],[10,35,.48],[-9,48,.42],[4,60,.4]],'#753f57','#553242')
          +collar(white)+tie('#3a343e')+jacket(a,b)
          +scatter([[-28,16,.56],[30,24,.57],[-28,46,.6],[26,58,.63],[-30,72,.46]],b,'#9a8c90')
          +line('M-21 -4l-5 13 11 14M21 -4l5 13 -11 14','#78465a',3);
      }
      break;
    case 'gyakuten':
      lower=tiers(a,b,c,140)+weave([[-33,73],[17,74],[-17,125],[-54,132]],a,b,c,true,.2);
      top=dressTop(c)+weave(body,a,b,c,true,-.14)+fill('M-14 -6L0 17L13 -6L14 52L31 55L32 69H-32L-31 54L-13 52Z',c)+corset(b)+bow(a);break;
    case 'ashita':
      lower=petalsDress(a,b,147)+fill('M-30 74L9 89L-14 153L-47 175L-59 144ZM13 87L32 72L62 138L37 151Z',c)+scatter(floralSites.slice(3),'#ac5e4d','#77816a')+seam(132,53,b);
      top=sleeveless(a)+line('M-28 14L18 58M-20 18L23 57','#abb7c6',2.3)+scatter(floralSites.slice(0,3),b,c)+fill('M-33 56Q0 64 32 54V69H-32Z',skin)+belt(b);break;
    case 'sofa':
      lower=tiers(a,b,c,159)+fill('M-34 71Q-9 84 -27 164L-48 171L-45 119Z',a)+lace(138,56,white);
      top=dressTop(a)+bib(b)+lace(23,22,white)+belt(b)+scatter(floralSites.slice(0,3),white,c);
      top+=i===1?line('M-21 1Q-2 27 22 1M-12 9Q-6 33 -3 44','#90a8a1',2.8)
        :line('M-23 0Q-1 36 22 0M-20 2Q0 24 19 3','#c0ae93',2)+jewel(0,16,3,'#c4ad91');
      break;
    case 'glory':
      lower=tiers(b,a,white,140)+weave([[-33,68],[32,69],[46,99],[-45,103]],a,black,c,true,.16);
      top=tailored(b,a,white)+fill('M-36 -3L-23 -6L-14 39L-24 35ZM22 -6L36 -3L24 37L15 40Z',a)+tie(black)+belt(a)+studs(-22,[41,55],gold)+studs(22,[41,55],gold);break;
    case 'barcode':
      lower=pleats(a,'#453942',151)+weave([[-32,74],[-21,75],[-35,146],[-64,143]],b,'#e7c5bd',a,false,.63,11)+weave([[22,74],[33,73],[62,143],[38,146]],b,'#edd5c6',a,false,-.65,11);
      top=tailored(a,c)+tie(silver)+belt(b)+buckle(gold)+studs(-16,[31,44,56],gold)+studs(16,[31,44,56],gold);break;
    case 'wimbledon':
      lower=tiers(a,b,c,147)+ruffle(120,53,b)+seam(106,46,white);
      top=dressTop(b)+fill('M-25 -5L0 18L25 -5L33 11L22 27L0 17L-23 27L-33 11Z',c)+position(0,10,i===0?1.07:.73,bow(a))+belt(a)+studs(0,[36,47,58],c);break;
    case 'pianist':
      lower=tiers(b,c,'#7b283c',145)+fill(i?'M-33 67L33 68L56 167Q9 145 -51 109Z':'M-33 67L33 68L47 151Q17 135 -44 86Z',a)+line('M-29 72Q-3 96 40 130','#54414c',2);
      top=sleeveless(i?a:b)+fill('M-37 -3L-17 -7L31 42L29 56L-31 13Z',a)+flowerSpray(-22,4,.85,b,c)+belt(black);break;
    case 'choco':
      lower=pleats(a,'#eadfd2',159,61)+ruffle(158,60,b)+lace(159,61,white)
        +line('M-55 144q13 10 21 0t-2 -13q-6 0 -2 9q10 15 21 8t1 -18q-7 -2 -5 7q8 21 20 13t2 -19q-7 -3 -6 5q8 23 22 13t0 -20q-6 0 -4 9q8 19 22 7t-1 -15q-5 3 -1 10q7 10 20 2',c,1.5)
        +seam(150,58,c)+fill('M-34 88l17 2l-2 5l-16 -2ZM19 90l16 -2l1 5l-17 2Z',c);
      top=dressTop(a)+bib(white)+line('M-9 3Q-5 26 -8 67M8 3Q4 31 8 67',c,1.4)+studs(0,[15,28,41,54],c)+belt(c);
      if(i)top+=bow(c)+flower(0,7,3.8,'#94394b');
      break;
    case 'shonan':
      lower=pleats(b,'#514654',148);top=tailored(a,b)+fill('M-28 -4L-17 -7L0 41L-22 20L-17 13ZM28 -4L17 -7L0 41L22 20L17 13Z',b)+collar()+tie(b)+line('M-2 15l5 3M-3 22l6 3M-4 29l8 3',gold,1.8)+studs(-14,[48,61],c)+studs(14,[48,61],c);break;
    case 'saisho':
      lower=checkSkirt(b,'#575647',c);top=tailored(a,'#b38783')+collar()+tie('#918878')+line('M-29 43l12 1M17 44l13 -2',white,1.5);break;
    case 'omoidasu':
      lower=shorts(b,b);top=weave(body,a,'#b1ada3','#d5d3c4',false,.04,10)+collar(a)+tie(c)+fill('M-6 7L1 12L-17 85L-25 94Z',c)+belt(b,58)+buckle(gold);break;
    case 'pegasus':
      rear=fill('M-35 42L34 41L69 198Q45 207 26 183L8 109H-6L-25 187Q-41 202 -66 194Z',a)+seam(191,62,c);
      lower=shorts(i===1||i===2?white:b,c)+panels(a,c,i===2?119:163);top=tailored(a,c)+collar(b)+tie(c)+belt(b)+buckle(c)+gems(-24,25,c)+gems(24,25,c)+[26,37,48].map(y=>line('M-21 '+y+'Q0 '+(y+15)+' 22 '+(y-1),c,1.7)+dot(-21,y,2,c)).join('');
      if(i===0)top+=fill('M-7 1L7 1L14 38L5 36L1 45L-12 38Z',white)+dot(0,3,3.7,silver)+[-1,1].map(side=>[23,35,47].map(y=>line('M'+side*15+' '+y+'h'+side*17,c,2.6)+[17,20,23,26,29].map(x=>line('M'+side*x+' '+y+'v5',c,1)).join('')).join('')).join('');
      if(i===1)top+=fill('M-32 -4L-15 -7L0 2L18 -7L36 -3L42 10L22 16L7 12L1 24L-8 12L-24 17L-42 10Z',c)+collar(b)+studs(10,[28,43,57],silver);
      if(i===2)top=dressTop(white)+jacket(a,c)+[-1,1].map(side=>fill('M'+side*28+' -2L'+side*8+' -6L'+side*8+' 64L'+side*23+' 73Z',c)+line('M'+side*8+' -5L'+side*8+' 65L'+side*23+' 73',b,1.9)+studs(side*18,[12,25,38,51],silver)).join('')+collar(b);
      break;
    case 'kimitoboku':
      lower=tiers(a,b,white,153)+lace(130,58,white)+position(-28,109,.5,bow(white))+position(28,109,.5,bow(white));
      top=dressTop(b)+bib(white)+bow(c)+belt(a)+position(0,67,.58,bow(white));break;
    case 'risuke':
      lower=i?petalsDress(a,b,155)+scatter(floralSites.slice(3),b,'#89977f'):petalsDress(a,b,231)+seam(167,55,b)+seam(201,63,b);
      top=dressTop(a)+(i?bib(c)+collar(c)+scatter(floralSites.slice(0,3),b,'#84967e'):fill('M-37 0L-19 -6Q0 7 19 -6L37 0L31 13Q0 20 -31 12Z',skin)+ruffle(15,31,b))+belt(c)+buckle(silver);break;
    case 'bikini':
      lower=checkSkirt(b,'#a76e77',white)+ruffle(142,63,white);
      top=weave(body,b,'#c3908e',white,true,.04)+heart(0,32,.65,'#bd414f')+jacket(a,c)+collar(c);break;
    case 'gone':
      lower=petalsDress(a,b,165)+scatter(floralSites.slice(3),b,c)+ruffle(158,64,a);
      top=sleeveless(a)+fill(i?'M-35 -1Q0 15 35 -1L31 13Q0 27 -32 12Z':'M-31 13L22 -6L35 0L-30 32Z',b)+belt(b,58);
      top+=i===0?position(28,0,.73,ruffle(5,19,c)):i===1?position(1,6,.64,bow(b)):line('M-32 3Q0 18 33 3M-31 7Q0 23 32 8',c,2.4);
      break;
    case 'yumekiss':
      lower=petalsDress(a,b,162)+ruffle(157,67,b)+lace(156,65,white);
      top=dressTop(a)+bib('#f3dce0')+lace(25,19,c)+bow(b)+belt('#f4dfe3')+position(-25,71,.67,bow(b));break;
    case 'makeotoko':
      lower=i===2?shorts(white,white):pleats(i===3?black:b,'#4f4144',130,48);
      if(i===2)top=tailored(a,silver,'#48434a')+line('M-16 70L24 16M-32 51l15 -4',silver,2.6);
      else{
        top=(i===4?dressTop(white)+scatter(floralSites.slice(0,3),black,'#77707a'):dressTop(black))+jacket(a,b)+panels(a,b,i===3?106:i===4?105:i===5?130:185)+jacket(a,b)+fill('M-29 -6L-16 -8L-2 30L-20 17L-29 24L-36 9ZM29 -6L16 -8L2 30L20 17L29 24L36 9Z',b);
        if(i===4||i===5){
          for(const side of [-1,1])for(let j=0;j<6;j++)top+=position(side*(27+j*.9),16+j*13,.75,fill('M-8 -8Q0 -13 8 -7L11 12L6 8L3 16L-1 9L-6 15L-9 3Z',i===4?(j%2?'#ca428f':'#db5ca3'):['#854235','#c18040','#686d50','#51403c','#b97d8f','#c4c2ae'][(j+(side===1?2:0))%6]));
          top+=belt(black)+buckle(silver);
        }
        if(i===3)top+=fill('M-17 19L17 19L15 43Q0 47 -15 43Z','#5d4747')+scatter([[-9,26,.4],[4,34,.4],[10,24,.3]],'#d28762','#74a399')+fill('M-17 44Q0 48 17 44V53H-17Z',skin);
        if(!i)for(let row=0;row<13;row++)for(const side of [-1,1]){const x=side*(24+row*1.34);top+=line('M'+x+' '+(8+row*13)+'q-5 -4 -6 2t7 3',b,2.5)+dot(x+4,13+row*13,1.7,b);}
      }break;
    case 'tsuki':
      lower=petalsDress(a,b,245)+fill('M-15 70L4 75Q-2 160 20 247Q-12 254 -33 243Q-13 162 -15 70Z','#f2f0f1')+seam(241,66,b);
      top=dressTop(a)+fill('M-39 -2L-18 -8Q0 18 21 -7L39 -1L26 19L7 39L-4 28L-26 16Z',c)+belt('#e6e2e7');break;
    case 'kanojo':
      lower=checkSkirt(a,b,white)+ruffle(145,64,a);top=dressTop(a)+fill('M-33 -3L-24 -5L-16 24H16L24 -5L33 -3L26 32L32 70H-32L-26 32Z',black)+fill('M-17 17H17L13 63H-13Z',a)+corset(black)+collar(white)+bow(black);break;
    case 'mae_yumekiss':
      lower=pleats(a,'#ded9cc',151)+seam(139,60,b)+seam(145,63,c);
      top=dressTop(a)+sailor(b,c)+position(0,8,.85,bow(b))+belt('#dedacb');break;
    case 'fairy': {
      lower=checkSkirt(a,b,c)+ruffle(143,66,b)+weave([[-33,69],[33,69],[53,110],[19,122],[-51,114]],a,b,c,true,.33,13)
        +position(i===2?23:-24,98,.66,bow(black));
      top=dressTop(white)+collar(white)+(i===1?jacket(b,b):'')+(i===0?bow(a):tie(a))
        +line('M-3 20l6 3M-3 27l7 3M-3 34l7 3',b,1.5)+belt(b);
      if(i!==2)top+=position(-20,68,.6,corset(black));
      break;
    }
    case 'romance':
      lower=checkSkirt(b,'#424959',c)+seam(138,62,white);
      top=dressTop(a)+sailor(b,'#353e52')+position(0,1,.85,bow(white))+weave([[-33,53],[-14,54],[-13,74],[-34,74]],b,'#44495b',c)+weave([[14,54],[32,53],[34,74],[13,74]],b,'#44495b',c)+studs(-7,[57,68],silver)+studs(7,[57,68],silver);break;
    case 'reply':
      lower=weave(skirtPanel,a,'#e6e4df','#a4a1a0',false,.035,12)+[-2,-1,1,2].map(n=>fill('M'+(12*n)+' 74L'+(23*n-5)+' 141L'+(23*n+6)+' 142Z',b)).join('');
      top=weave(body,a,'#e8e5df','#a19da0',false,.03,11)+collar(white)+line('M-21 -6L-10 12L0 2L10 12L21 -6','#cac6c2',1)+fill('M-4 5L1 10L-7 46L-15 44ZM3 6L8 8L14 43L7 45Z',c)+position(0,5,.76,bow(c))+seam(70,33,black);break;
    default:throw Error('Missing artwork '+song.key);
  }
  return {lower,top,rear};
}
export function unitAnchor(id){
  const kind=unitLooks[id]?.hat;
  if(kind==='sidepillbox')return [-.65,76,27];
  if(['fedora','rider','sailor','band','bonnet','ribbonband','flowerband','net','slim','twins','glasses','knotted','braidband'].includes(kind))return [0,96,26];
  if(['beret','plaidcap','mini','tophat'].includes(kind))return [-.25,99,26];
  return [.69,69,28];
}
export function unitAccessory(id){
  const {hat,hc:c,b}=unitLooks[id];
  switch(hat){
    case 'beret':case 'plaidcap':case 'mini':{
      const cap=fill('M-40 1Q-50 -15 -27 -26Q-4 -37 19 -28Q43 -21 38 -8Q29 5 -18 8Z',c)+line('M-32 4Q-1 8 30 -5',b,3);
      return hat==='mini'?position(0,0,.57,cap+position(22,-8,.56,bow(white))):cap+(hat==='plaidcap'?line('M-30 -20l35 23M-10 -28L21 -3M-31 -2L9 -27M-15 3l42 -26',unitLooks[id].song.key==='romance'?'#c9caca':b,1.7):'');
    }
    case 'bonnet':return fill('M-49 11Q-44 -25 0 -28Q39 -27 48 9L40 17Q32 -9 2 -13Q-29 -12 -39 18Z',c)+lace(-9,31,white)+position(-41,12,.6,bow(c))+position(41,12,.6,bow(c));
    case 'tophat':return fill('M-16 3Q0 8 17 1L13 -2L11 -23L-11 -22L-9 -1Z',c)+line('M-10 -17L11 -21M-10 -9l21 -4M-9 -4l22 -4',b,2.5)+flower(10,0,4,white);
    case 'net':return line('M-44 8Q-10 -26 40 4',b,3)+fill('M-23 -8L-40 -28L-19 -22L-11 -34L-6 -15Z','#514454')+flowerSpray(-21,-10,.95,c,gold);
    case 'twins':return position(-35,-8,.48,bow(c))+position(35,-8,.48,bow(c));
    case 'slim':return line('M-45 9Q-32 -25 0 -24Q32 -25 45 8',c,3.8);
    case 'braidband':return line('M-45 9Q-31 -27 0 -24Q29 -26 45 8',c,8)+[-37,-28,-18,-8,2,12,22,32].map(x=>line('M'+x+' '+(-23+x*x*.012)+'l4 -4','#90b1a4',3)).join('');
    case 'knotted':return line('M-44 8Q-29 -24 1 -23Q27 -23 44 7',c,7)+line('M-34 -7l5 -3M-24 -15l6 -3M10 -22l6 2M24 -16l5 3',b,2)+position(25,-18,.54,bow(c));
    case 'glasses':return position(-14,-20,.84,heart(0,0,1,c)+heart(0,-1,.72,'#70545b'))+position(14,-20,.84,heart(0,0,1,c)+heart(0,-1,.72,'#70545b'))+line('M-5 -24Q0 -28 5 -24',c,2);
    case 'ribbonband':return line('M-46 10Q-33 -24 0 -23Q31 -24 45 9',c,3)+line('M13 -23l13 3','#e5d77b',3.4)+line('M31 -17l7 7','#e5d77b',2.5);
    case 'flowerband':return line('M-42 6Q0 -28 41 4','#d7cabe',3)+[-28,-15,0,15,28].map((x,i)=>flowerSpray(x,-16+Math.abs(x)*.25,1,i%2?c:white,'#beb5a4')).join('');
    case 'sidepillbox':return '<g transform="rotate(-35)">'+fill('M-31 1Q-28 -5 -20 -7Q-18 -17 -6 -18Q11 -24 19 -10L29 -6Q36 -2 25 2Q-2 12 -31 5Z',c)+line('M-28 3Q0 9 29 -4','#d3ba97',2.4)+flowerSpray(7,-12,1.05,'#e0c8a1','#ae8e72')+flowerSpray(-12,-7,.76,'#cc9f88','#b39379')+'</g>';
    case 'band':return line('M-46 11Q-31 -25 1 -24Q34 -24 47 9',c,5)+[-30,-19,-8,4,16,27].map(x=>flower(x,-23+Math.abs(x)*.24,4.5,c)).join('');
    case 'bow':return position(0,0,1.12,bow(c))+line('M-14 7l9 2M5 9l11 -4',white,1);
    case 'flower':return flowerSpray(0,0,1.9,c,b)+flowerSpray(11,8,.83,c,b);
    case 'clips':return line('M-9 -3L8 0M-9 4L7 7',c,3.8);
    case 'rider':case 'fedora':return position(0,-2,hat==='rider'?1.52:1.19,fill('M-48 1Q-35 0 -28 -6L-22 -27Q-18 -32 -5 -26Q13 -37 24 -26L29 -8Q40 -4 50 -11Q50 4 24 8Q-17 16 -48 4Z',c)+line('M-26 -8Q0 -1 28 -11',hat==='rider'?gold:b,4)+(hat==='rider'?fill('M23 -11Q29 -32 45 -37Q40 -22 25 -10Z',b):''));
    case 'sailor':return fill('M-38 -4Q-37 -22 -10 -25Q20 -33 37 -14L30 1Q0 11 -34 7Z',c)+line('M-33 4Q0 8 29 -1','#759ca2',3);
    default:return '';
  }
}

