// Osare Company's two production sheets, published by Shinobu Kayano on 14 July.
// A–E refer to the prom drawing. The control-room sheet labels all sixteen looks.
const prom={
  A:{main:'#f39b60',sleeve:'#6e9ab8',stripe:'#b9e2ef',fold:'#ac785e',ribbon:'#eec396'},
  B:{main:'#e77aa4',sleeve:'#9aaeda',stripe:'#f5d2be',fold:'#b47e9c',ribbon:'#ed9fb5'},
  C:{main:'#75c8de',sleeve:'#84c5ab',stripe:'#ccc9e6',fold:'#679fad',ribbon:'#aedcca'},
  D:{main:'#40ac96',sleeve:'#f4dd83',stripe:'#efbab4',fold:'#6b9d8c',ribbon:'#f0c382'},
  E:{main:'#818acb',sleeve:'#eac0d7',stripe:'#a2dadd',fold:'#8086af',ribbon:'#efbc77'},
};
const blue='#a9d4ee', lavender='#b4c3e8', mint='#b5e3ca', pink='#f2c8dc', yellow='#f9e69f';
// Sleeve, bodice front, bodice side, left skirt, middle skirt, right skirt.
const room={
  30:['collar',lavender,lavender,yellow,lavender,yellow,mint],
  34:['ruffle',mint,pink,yellow,mint,mint,yellow],
  25:['jacket',lavender,mint,pink,lavender,pink,mint],
  8:['scarf',pink,blue,lavender,blue,blue,pink],
  18:['halter',pink,lavender,yellow,pink,lavender,pink],
  14:['halter',blue,blue,mint,blue,pink,blue],
  46:['jacket',mint,blue,yellow,mint,blue,mint],
  20:['ruffle',blue,blue,yellow,blue,blue,lavender],
  32:['collar',mint,mint,pink,mint,pink,blue],
  42:['jacket',blue,pink,yellow,blue,pink,blue],
  33:['scarf',blue,lavender,yellow,lavender,yellow,mint],
  5:['scarf',blue,lavender,mint,lavender,mint,lavender],
  24:['jacket',pink,yellow,mint,pink,yellow,pink],
  40:['collar',pink,pink,blue,pink,lavender,blue],
  38:['halter',blue,yellow,blue,yellow,mint,yellow],
  6:['ruffle',yellow,yellow,lavender,yellow,yellow,pink],
};
// Each uncast member borrows a named control-room design for the game's wardrobe.
const borrowed=[32,34,25,8,18,14,46,20,42,33,5,24,30,38,6];
const promAssignment={5:'C',6:'D',8:'C',14:'E',18:'E',20:'D',24:'B',25:'A',30:'B',32:'E',33:'C',34:'D',38:'A',40:'E',42:'B',46:'A'};
export function sukiWardrobe(member){
  const id=Number(member?.id??40);
  const source=Object.hasOwn(room,id)?id:borrowed[id%borrowed.length];
  const [cut,sleeve,front,side,left,middle,right]=room[source];
  return {source,prom:prom[promAssignment[source]],cut,sleeve,front,side,left,middle,right};
}
