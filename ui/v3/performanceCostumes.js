// Clothing panels in shoulder-local coordinates. Every check, sequin and embroidery
// stitch is a path so the artwork can also be opened and recoloured in Illustrator.
const fill=(d,c)=>'<path d="'+d+'" fill="'+c+'"/>';
const line=(d,c,w)=>'<path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>';
const dot=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
const polygon=pts=>'M'+pts.map(([x,y])=>x.toFixed(2)+' '+y.toFixed(2)).join('L')+'Z';
function halfPlane(points,nx,ny,offset) {
  const result=[];
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length];
    const da=a[0]*nx+a[1]*ny-offset,db=b[0]*nx+b[1]*ny-offset;
    if(da>=0)result.push(a);
    if((da>=0)!==(db>=0)){const t=da/(da-db);result.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}
  }
  return result;
}
function tartan(points,slant=.16) {
  let result=fill(polygon(points),'#b52539');
  for(const [nx,ny] of [[1,slant],[-slant,1]]){
    const v=points.map(([x,y])=>nx*x+ny*y);
    for(let base=Math.floor(Math.min(...v)/19)*19-19;base<Math.max(...v);base+=19){
      for(const [at,width,color] of [[0,5.8,'#492335'],[7.8,1,'#65243a'],[12,.85,'#d6ad58']]){
        const stripe=halfPlane(halfPlane(points,nx,ny,base+at),-nx,-ny,-base-at-width);
        if(stripe.length>=3)result+=fill(polygon(stripe),color);
      }
    }
  }
  return result;
}
function sequins(rows) {
  let art='';
  for(const [y,left,right] of rows){
    for(let x=left,i=0;x<=right;x+=9,i++){
      art+=dot(x,y+(i%2)*2,1.55,i%3?'#f8a4cb':'#fff3ed')+dot(x+2,y-1.2,0.8,'#bc4383');
    }
  }
  return art;
}
function goldScroll(x,y,scale=1){
  const side=line('M0 4Q-1 -3 -8 -4Q-14 -5 -10 -10Q-6 -13 -5 -8Q-6 -6 -8 -8M-6 -4Q-7 1 -12 0M-3 -2Q-2 -8 -4 -11','#e6bb58',1.5);
  return '<g transform="translate('+x+' '+y+') scale('+scale+')">'+side+'<g transform="scale(-1 1)">'+side+'</g>'+dot(0,3,1.8,'#fff0a1')+'</g>';
}
export function theaterCostume(){
  const top=fill('M-33 -3Q-20 13 25 -6L35 -4Q39 15 36 44L32 77L-33 78L-38 28Z','#fff4ed')
    +fill('M-33 -4Q-17 12 26 -8L38 -2Q41 8 36 16L-34 48Q-43 34 -38 15Z','#e760a6')
    +line('M-35 46Q0 30 37 14','#fdb9d9',2)+sequins([[5,21,31],[12,-20,29],[20,-32,17],[28,-32,0],[35,-33,-20]])
    +fill('M-33 57Q0 60 33 54L33 68Q0 75 -33 71Z','#ee78ae')+line('M-31 60Q1 63 30 57','#fcbad4',1.6);
  let lower=fill('M-33 74Q0 79 32 73Q42 94 63 135Q28 149 -62 140Q-44 94 -33 74Z','#e866a3')
    +fill('M-31 77Q-12 84 31 75Q18 97 -32 125L-59 135Z','#ef8bbb')
    +line('M-57 134Q-5 116 33 83','#fff0ec',2.4)
    +sequins([[87,-30,29],[97,-35,37],[107,-40,43],[117,-43,46],[127,-49,51],[135,-54,52]]);
  for(let x=-61;x<=60;x+=3.8){const y=137+6*(1-(x/64)**2);lower+=line('M'+x+' '+y+'l-1.2 9',x%2<1?'#f588bd':'#e669a9',2.6);}
  return {lower,top};
}
export function musicCostume(){
  let lower=tartan([[-34,70],[34,70],[69,145],[32,154],[-23,151],[-68,143]],.16);
  for(const x of [-46,-25,1,27,49])lower+=goldScroll(x,143-Math.abs(x)*.06,.73);
  lower+=tartan([[-35,83],[-15,89],[-42,140],[-72,170],[-61,120]],-.50)
    +line('M-15 89L-42 140L-72 170','#e9be67',1.7)
    +tartan([[33,80],[48,96],[61,120],[34,111],[16,95]],-.42);
  let top=tartan([[-38,1],[-22,-6],[24,-6],[39,2],[33,80],[-34,80]],.13)
    +fill('M-25 -7Q0 -1 24 -7L27 11Q14 22 0 17Q-12 23 -29 12Z','#fff6e9')
    +line('M-28 13Q-12 23 0 18Q13 23 27 12','#302333',2.6)
    +fill('M0 10Q-20 -1 -17 13Q-13 19 -2 13L-9 38L-3 35L0 15L7 34L12 37L3 13Q18 20 18 10Q16 3 0 10Z','#211c25')
    +dot(0,11,3,'#d5a452')+dot(0,11,1.35,'#8c2439')+goldScroll(-15,46,.92)+goldScroll(15,46,.92)
    +fill('M-34 68Q0 74 34 68L34 76Q-2 82 -34 77Z','#502331')+line('M-33 76Q0 82 33 75','#d9af55',1.4);
  return {lower,top};
}
export function schoolCostume(){
  let lower=fill('M-34 70L34 70Q41 96 58 149Q8 159 -58 149Q-44 103 -34 70Z','#34323c');
  for(const x of [-42,-24,-6,13,31,45])lower+=fill('M'+x*.64+' 81L'+x+' 149l6 1Z','#282832');
  lower+=line('M-55 147Q0 156 55 148','#9d9294',2);
  const top=fill('M-35 -3L-16 -8Q0 -2 17 -8L37 -3L41 21L33 75L40 98Q16 110 0 94Q-15 110 -39 98L-33 75L-41 22Z','#3d3b47')
    +fill('M-18 -8L0 48L18 -8Q0 -1 -18 -8Z','#faf5ed')
    +fill('M-15 -7L0 1L-8 9L-19 -4ZM15 -7L0 1L8 9L19 -4Z','#e3dde0')
    +fill('M0 7Q-13 -1 -15 6L-11 15L-2 10L-6 22L0 18L4 23L4 10Q15 16 15 8Q12 1 0 7Z','#a99a9c')
    +line('M-21 -5L-29 10L-20 14L-25 20L0 50L23 20L19 14L27 9L21 -5M0 51L0 91M-32 71L-15 73M14 73L32 70','#b3a6aa',1.4)
    +fill('M17 30L29 29L29 40Q26 46 23 47Q17 43 17 39Z','#242630')+line('M18 31L28 30L28 39Q26 43 23 45Q19 42 18 39ZM21 39l2 -5l3 5','#b7b2af',1)
    +dot(1,57,2.25,'#b7b0a9')+dot(1,72,2.25,'#b7b0a9');
  return {lower,top};
}
export function stageFeather(){
  const plume=(dx,dy,angle,fillColor)=>'<g transform="translate('+dx+' '+dy+') rotate('+angle+')">'+fill('M0 3Q-12 -6 -6 -22Q-4 -33 0 -40Q6 -23 5 -13Q6 -3 0 3Z',fillColor)+line('M0 4Q-1 -14 0 -33','#f3c99a',.9)+'</g>';
  return plume(-2,-2,-27,'#c78c55')+plume(0,0,2,'#eab685')+plume(3,0,25,'#d693aa')+dot(0,1,4,'#e774a9')+dot(1,0,1.6,'#ffe3e7');
}
export function musicBow(){
  const mesh=[];
  for(let j=0;j<3;j++)for(let i=0;i<6;i++)mesh.push(dot(-18+i*4.7+j*1.9,-9+j*4,1.05,'#56434e'));
  return '<g transform="rotate(-29)">'+mesh.join('')+tartan([[-14,-5],[-1,0],[-2,6],[-16,10]],-.24)+tartan([[2,0],[15,-6],[16,8],[3,6]],-.24)+goldScroll(0,6,.52)+dot(0,3,2.5,'#d9b45e')+'</g>';
}
export {tartan};

export function popstarCostume(){
  const lower=fill('M-33 70Q-43 103 -66 143Q-38 154 -4 150Q25 155 64 144Q43 104 32 71Z','#fff8f4')
    +fill('M-21 81Q-29 116 -44 146L-36 149Q-22 114 -17 81ZM7 79L12 150L18 149L12 80ZM26 79L49 147L55 145Z','#e8dce9')
    +line('M-63 142Q-34 152 -5 148Q28 152 61 143','#e8d4dc',1.4);
  let top=fill('M-33 -4L-15 -8Q0 -1 16 -8L34 -3Q44 4 40 23L33 59L38 80Q18 86 0 81Q-20 86 -38 80L-33 59L-41 19Z','#f4d1d7')
    +fill('M-24 1Q0 7 24 1L21 70Q0 77 -21 70Z','#c9b8ce')
    +line('M-23 3L-20 69Q0 74 20 69L23 3','#fff4df',1.4)
    +fill('M-18 -9L0 -1L-12 11L-24 -4ZM18 -9L24 -4L12 11L0 -1Z','#ffe9e4');
  for(const [i,y] of [15,28,41,54,66].entries()){
    const w=20-i*.8;
    top+=line(`M${-w} ${y}Q${-w*.5} ${y-6} 0 ${y}Q${w*.5} ${y+6} ${w} ${y}Q${w*.55} ${y-5} 0 ${y}Q${-w*.5} ${y+5} ${-w} ${y}Z`,'#fff3d6',1.8)
      +dot(-w,y,2.1,'#f9edcd')+dot(w,y,2.1,'#f9edcd');
  }
  return {lower,top};
}

function mtWing(side){
  const layers=['M24 19Q40 -38 99 -47Q108 -48 105 -42Q99 -28 83 -19Q102 -32 100 -23Q90 -4 69 6Q86 -1 84 5Q69 23 48 30L28 36Z',
    'M30 15Q53 -24 91 -35Q80 -19 57 -8Q72 -14 77 -14Q69 -1 47 11Q60 7 65 8Q50 24 35 27Z',
    'M29 21Q47 -4 66 -12Q59 0 47 7Q57 4 58 6Q48 16 34 23Z'];
  let coverts='';
  for(let i=0;i<6;i++){
    const x=48+i*7,y=-2-i*4.7;
    coverts+=fill(`M${x-8} ${y+8}Q${x-2} ${y-3} ${x+11} ${y-8}Q${x+12} ${y-4} ${x+3} ${y+3}Q${x-2} ${y+6} ${x-8} ${y+8}Z`,i%2?'#fbf5e9':'#f2eadd');
  }
  return '<g transform="scale('+(1.37*side)+' 1.20)">'+layers.map((d,i)=>fill(d,['#e6dbcc','#fff9e9','#f5eddd'][i])).join('')
    +coverts+line('M43 13Q66 -4 85 -20M53 15Q68 8 80 -3','#e3d9c7',1.1)+'</g>';
}
export function mtCostume(wings=true){
  const rear=(wings?mtWing(-1)+mtWing(1):'')+fill('M-32 62L32 62Q44 113 67 175Q48 184 27 182L16 103L-16 103L-28 180Q-50 184 -67 174Q-49 122 -32 62Z','#d3a744')
    +fill('M-33 79Q-41 139 -57 175Q-47 179 -38 178L-23 89ZM31 78Q42 127 61 174L49 178L24 87Z','#f4d583');
  const panel=[[-34,70],[33,70],[49,144],[38,149],[-40,149],[-50,143]];
  let lower=fill(polygon(panel),'#fff3d8');
  for(let row=0;row<5;row++)for(let col=-3;col<=3;col++){
    const x=col*17+(row%2)*8.5,y=77+row*15;
    let pts=panel;
    for(const [nx,ny] of [[1,.71],[-1,.71],[1,-.71],[-1,-.71]])pts=halfPlane(pts,nx,ny,nx*x+ny*y-5.6);
    if(pts.length>=3)lower+=fill(polygon(pts),'#c59a41');
  }
  lower+=line('M-49 143Q0 153 48 144','#31292c',4);
  let top=fill('M-37 -2L-18 -8Q0 -2 18 -8L37 -2L40 18L31 60L34 74Q0 81 -34 74L-31 59L-39 19Z','#fffae7')
    +fill('M-36 -3L-15 -7Q0 3 15 -7L36 -3L34 34Q16 42 2 33Q-12 41 -35 35Z','#d4a545')
    +fill('M-13 -8Q0 -2 13 -8L12 1Q0 6 -12 1Z','#29252b');
  for(const y of [10,24])top+=fill(`M-20 ${y-4}Q0 ${y-7} 20 ${y-4}L23 ${y}L18 ${y+4}H-18L-23 ${y}Z`,'#29242d')+dot(-15,y,2,'#f7d178')+dot(15,y,2,'#f7d178')+line(`M-6 ${y}H6`,'#e4be63',1.7);
  top+=fill('M-17 37L-12 37L-11 65H-17ZM12 37H18L16 65H11ZM-34 64Q0 69 34 64L35 74Q0 81 -35 74Z','#2b272c')
    +fill('M-7 65H7V75L0 79L-7 74Z','#cca545')+dot(0,71,3,'#f4d488');
  return {rear,lower,top};
}

export function mtOpeningCostume(){
  const olive='#49503d', shadow='#32392e', gold='#d1ae61', red='#863940';
  const lower=fill('M-34 66Q-52 113 -80 180Q-48 193 -20 190Q5 197 30 190Q59 191 80 179Q54 111 34 66Z',olive)
    +fill('M-32 76Q-44 131 -58 187L-45 189Q-32 137 -24 78ZM28 78Q39 132 52 189L63 186Q42 126 35 77Z',shadow)
    +fill('M-17 70H17L22 190Q1 194 -23 190Z',shadow)
    +line('M1 76L0 189',red,2.4)+line('M-77 180Q0 201 77 180','#62674d',1.6);
  let top=fill('M-37 -4L-15 -9Q0 -5 15 -9L37 -4L41 15L33 65L35 78Q0 84 -35 78L-33 64L-41 17Z',olive)
    +fill('M-18 -10L-2 0L-9 14L-25 -3ZM18 -10L25 -3L9 14L2 0Z',shadow)
    +fill('M-20 -5L-11 1L-12 5L-22 -1ZM20 -5L22 -1L12 5L11 1Z',red)
    +line('M0 1L0 77',red,2.6);
  let skirtBraid='';
  for(const [index,y] of [19,32,45,58,88,103,118,133,148].entries()){
    const width=index<4?24-index:21+(index-4)*.35;
    const braid=line(`M${-width} ${y}Q0 ${y-4} ${width} ${y}`,gold,2.9)
      +dot(-width,y,2.7,'#ac8444')+dot(width,y,2.7,'#ac8444')
      +dot(-width-.5,y-.6,1.2,'#eee1a6')+dot(width-.5,y-.6,1.2,'#eee1a6');
    if(y<70)top+=braid;else skirtBraid+=braid;
  }
  top+=fill('M-34 65Q0 72 34 65L35 76Q0 83 -35 76Z','#262725')
    +fill('M-7 69H8V79H-7Z',gold)+fill('M-4 71H5V77H-4Z','#39382d')+line('M0 74H6',gold,1.4);
  return {top,lower:lower+skirtBraid};
}

export function sukiCostume(kit){
  const panel=[[-34,68],[33,68],[64,145],[38,151],[-2,154],[-37,151],[-64,145]];
  let lower=fill(polygon(panel),kit.main);
  // The MV dress has sweeping, stepped blocks of colour across the pleats.
  for(let j=0;j<9;j++){
    const lo=-64+j*14.4,hi=lo+14.4;
    const leftSlope=lo*.47/85,rightSlope=hi*.47/85;
    const pleat=halfPlane(halfPlane(panel,1,-leftSlope,lo-151*leftSlope),-1,rightSlope,-hi+151*rightSlope);
    for(const [drop,col] of [[0,kit.stripe],[13,kit.sleeve],[32,'#fff7e9']]){
      const level=Math.max(77,158-11*j)+drop;
      const patch=halfPlane(pleat,-.07,1,level-.07*lo);
      if(patch.length>=3)lower+=fill(polygon(patch),col);
    }
  }
  for(const x of [-51,-34,-17,1,18,35,51])lower+=line(`M${x*.54} 77L${x} ${151-Math.abs(x)*.12}`,kit.fold,.9);
  let top=fill('M-35 -3L-18 -8Q0 -1 17 -8L36 -2L39 22L33 62L34 76Q0 81 -34 75L-33 61L-39 23Z',kit.stripe)
    +fill('M-27 -5L-15 -8Q0 -1 15 -8L27 -5L22 58Q0 65 -22 58Z',kit.main)
    +fill('M-18 -7L-12 -8Q0 -2 13 -8L18 -7L9 53Q0 56 -9 53Z','#fff7ea')
    +fill('M-30 -4L-13 -8L0 -1L-21 25ZM30 -4L13 -8L0 -1L21 25Z',kit.sleeve)
    +fill('M-29 -4L-13 -8L0 -1L-6 6L-26 6ZM29 -4L13 -8L0 -1L6 6L26 6Z',kit.main)
    +fill('M-26 6H-6L-12 13H-24ZM26 6H6L12 13H24Z',kit.stripe)
    +line('M-30 -4L-21 25L0 0L21 25L30 -4','#30313a',2.3)
    +line('M-15 13Q-8 4 0 10Q-7 18 -15 13ZM0 10Q10 3 15 10Q10 17 0 10ZM0 11L-7 34M1 11L6 30','#282936',2.4)
    +fill('M-33 55Q0 61 33 55L34 76Q0 81 -34 75Z',kit.main)
    +fill('M-34 68Q0 73 34 68L34 74Q0 80 -34 74Z','#33303a')+line('M-5 69H5V76H-5Z','#dac6a3',1.5);
  for(const y of [22,32,42])top+=dot(0,y,1.4,'#696575');
  return {lower,top};
}

export function sukiRoomCostume(k){
  const ivory='#fff9ef',edge='#b6a8aa';
  let lower=fill('M-33 71Q0 76 33 71L60 139Q34 151 0 147Q-36 150 -60 139Z',k.middle)
    +fill('M-33 72L-16 74L-24 146Q-44 145 -60 139Z',k.left)
    +fill('M16 74L33 72L60 139Q39 146 24 146Z',k.right);
  let top=fill('M-36 -2L-16 -8Q0 -2 16 -8L36 -2L39 21L32 60H-32L-39 21Z',k.side)
    +fill('M-19 -6Q0 0 19 -6L17 60H-17Z',k.front);
  if(k.cut==='jacket'){
    top+=fill('M-20 -8L0 -1L21 -8L16 7L8 21L0 29L-10 16Z',ivory)
      +line('M-21 -7L-22 7L-13 10L-16 15L0 30L16 15L13 10L22 7L21 -7',edge,1.3)
      +fill('M-4 30H4V77H-4Z',ivory)+line('M-32 56H32',ivory,5);
    lower+=fill('M-33 76H-18L-25 93L-42 89ZM18 76H33L42 89L25 93Z',ivory)
      +fill('M-3 75H3L4 147H-4Z',ivory);
    for(const y of [34,47,59,82,96,111,126]){const button=dot(0,y,1.9,edge)+dot(-.3,y-.4,.8,ivory);if(y<70)top+=button;else lower+=button;}
    top+=fill('M-32 59H32L34 75Q0 79 -34 75Z',k.front);
  }else{
    // The four separates show a short space between top and waist. Skin is drawn by the caller.
    top+=line('M-31 58H31',ivory,2);
  }
  if(k.cut==='collar'){
    top+=fill('M-21 -7Q0 -1 21 -7L18 9Q11 16 1 14Q-10 18 -16 10Z',ivory)
      +fill('M-12 9Q-18 1 -20 10Q-19 17 -9 15L0 11Q8 19 17 13Q21 5 14 6L0 9Z',k.side);
    lower+=fill('M-34 74H-15Q-17 94 -39 99ZM34 74H15Q17 94 39 99Z',ivory)
      +fill('M-19 102H50L59 137L-23 145Z',k.right)+line('M-20 101H48',ivory,2);
  }else if(k.cut==='ruffle'){
    top+=fill('M-15 -7Q0 3 15 -7L13 3Q20 10 13 17Q20 24 13 31Q20 38 13 45Q19 52 12 58H-12Q-19 52 -13 45Q-20 38 -13 31Q-20 24 -13 17Q-20 10 -13 3Z',ivory);
    lower+=fill('M-34 74H34L40 93Q34 101 27 94Q19 103 11 97Q1 105 -8 98Q-18 105 -25 96Q-35 102 -40 94Z',k.front)
      +fill('M-43 105H16L20 120H-50Z',k.side)+line('M-42 105H16V119H-49',ivory,1.7);
  }else if(k.cut==='scarf'){
    top=fill('M-32 -3Q-22 -11 -15 -6Q-7 -12 1 -6Q9 -12 17 -6Q26 -12 33 -4L35 15L30 58H-30L-35 15Z',k.side)
      +fill('M-31 4H9L12 58H-29Z',k.front)
      +fill('M-29 1L-20 5L-10 1L-4 6L-15 13L-7 50L-20 44L-22 16L-28 47L-34 42L-28 13L-35 8Z',k.sleeve);
    lower+=fill('M-3 78L25 75L56 134Q34 146 7 146Z',k.front);
    for(const [x,y] of [[12,87],[18,101],[23,115],[28,129]])lower+=flower(x,y,2.6,ivory);
    for(const [x,y] of [[27,81],[32,91],[37,101],[42,111],[47,121]])lower+=line(`M${x-3} ${y}l9 7m-7 -1l6 -6`,ivory,2);
  }else if(k.cut==='halter'){
    top=fill('M-18 -8Q0 -1 18 -8L26 9L32 59H-32L-26 9Z',k.side)
      +fill('M-13 28H15V58H-13Z',k.front)
      +fill('M-21 -6Q0 1 21 -6L25 8L20 14Q20 24 10 23Q3 34 -5 26Q-16 28 -17 18Q-27 19 -25 9Z',k.front)
      +fill('M-17 -6L-33 -11L-38 -4L-30 1L-36 12L-28 10L-18 -2ZM17 -6L33 -11L38 -4L30 1L36 12L28 10L18 -2Z',k.sleeve);
    lower+=fill('M-33 80H-13L-21 143Q-29 150 -36 142Q-43 149 -50 140L-58 140ZM33 80H13L21 143Q29 150 36 142Q43 149 50 140L58 140Z',k.left);
  }
  if(k.cut!=='jacket' && k.cut!=='scarf')for(const y of [13,27,41].slice(0,k.cut==='halter'?2:3))top+=flower(0,y,2.4,ivory);
  lower+=fill('M-33 69Q0 73 33 69L35 78Q0 82 -35 78Z',ivory)
    +line('M-5 71H6V78H-5Z',edge,1.2);
  return {top,lower};
}
export function flower(x,y,r,color){
  let petals='';
  for(let i=0;i<5;i++)petals+=dot(x+Math.sin(i*1.257)*r*.65,y-Math.cos(i*1.257)*r*.65,r*.62,color);
  return petals+dot(x,y,r*.37,'#e1bf83');
}
export function pastelBow(color,edge){
  return '<g transform="rotate(-13)">'+fill('M-1 0Q-9 -10 -17 -7Q-21 0 -16 7Q-9 8 -2 3L-8 17L-2 14L2 5L7 15L12 14L5 3Q13 8 19 4Q21 -2 16 -8Q8 -9 2 0Z',color)
    +line('M-14 -4Q-9 -3 -3 1M4 1Q10 -4 15 -5',edge,1.3)+dot(1,1,3,edge)+'</g>';
}
export function goldHat(){
  let hat=fill('M-22 -5L-25 -29Q-26 -36 0 -37Q23 -37 24 -31L21 -4Z','#b68b38')
    +fill('M-23 -29Q-14 -23 22 -29L20 -9Q1 -3 -20 -10Z','#d7b452')
    +fill('M-21 -10Q0 -5 22 -11L21 -4Q0 3 -22 -4Z','#8a6332')
    +fill('M-31 -6Q-25 -12 -21 -8Q-4 0 22 -8Q30 -11 34 -8Q37 -2 24 2Q-5 12 -28 4Q-36 0 -31 -6Z','#d7ae54');
  for(let i=0;i<18;i++)hat+=dot(-18+i%6*6.6, -27+Math.floor(i/6)*6+(i%2)*2,1.15,i%3?'#ffdf87':'#bd9145');
  return '<g transform="rotate(-7)">'+hat+'</g>';
}
export { fill, line, dot, polygon, halfPlane, goldScroll };
