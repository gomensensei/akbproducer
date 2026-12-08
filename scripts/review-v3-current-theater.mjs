import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { stages } from '../ui/v3/theaterCatalogue.js';
import { avatarSvg } from '../ui/v3/avatarVector.js';
import { outfitAccessory } from '../ui/v3/drawAvatarBody.js';

const sharp=createRequire(import.meta.url)('sharp');
const data=async file=>JSON.parse(await readFile('assets/v3/avatars/'+file,'utf8'));
const [members,heads]=await Promise.all([data('roster.json'),data('vector-heads.json')]);
const folder='assets/v3/avatars/illustrator/';
const stills={
  69:['teamR',1136,1145,1149],72:['teamO',1187,1188,1197,1199,1201],
  74:['teamO',1221,1223,1231,1233,1235,1236],75:['teamO',1238,1248,1250,1251],
};
const mtFrames=[1000,1200,1870,4780,5240,5960,6620,6960];
const resetArchive=[245,246,255,257,258,259];
function source(show,i){
  if(show.number===76)return '[初日影片]('+show.sources[0]+'&t='+mtFrames[i]+'s)';
  if(show.number===73){
    const archive='[原版劇照](https://s.akb48.co.jp/stagesong/teamK/'+resetArchive[i]+'.jpg)';
    if(i===2||i===4)return archive+' · [現場記錄]('+show.sources[2]+')';
    return '[成員後台影片]('+show.sources[0]+') · '+archive;
  }
  const [team,...ids]=stills[show.number];
  return '[當代劇照](https://s.akb48.co.jp/stagesong/'+team+'/'+ids[i]+'.jpg)';
}
const notes={
  73:'直間套裝取橄欖綠代表色，校服背心取藍色，翻裙取螢光粉紅。M10–12 的流蘇及 EN1 的紅黑格紋剪裁參考原版 Team K 劇照。現役演出的配色及細節仍可按近照修訂。',
  75:'M13 有多款晚裝，這份採銀灰刺繡、深色腰帶及小花髮夾。當代劇照以半身為主，裙長按角色比例補畫。',
  72:'M1 保留及地斗篷，M13 的尖角花紗下襬另畫。銀灰外套與暗紅拼格紋是兩次不同換裝。',
  76:'按 2026 年 11 月 29 日初日官方影片分段。M12 有穿脫外套的演出，兩種狀態都可選。EN2 已有卸翼畫面，金色拖尾及禮帽可以繼續使用。',
  74:'M10–12 的領帶／領結隨期別有色差，此處採 21 期生的粉紅代表色。M13 白裙、EN1–2 黑外套及 EN3 無袖裙各有獨立圖層。',
  69:'前段有數款灰黑拼格，中段部分成員戴白色貝雷帽。衣櫃以一款灰黑背心及一款有側幅的白西裝示範。'
};
let doc='# AKB48 劇場全員合唱服裝索引\n\n截至 2026 年 12 月 2 日。下表按上台次序列出六個公演的 32 款造型。款式名稱用於遊戲選衫和尋找圖層。M 為本篇曲序，由第一首歌起計，EN 為安可曲序。日期是排期例子。十二月已排演出五個公演，另一個見十一月排期。[十二月官方排期](https://sousenkyo.akb48.co.jp/news/detailpage/497975022) · [十一月官方排期](https://www.akb48.co.jp/news/detailpage/489596266/)\n\n';
doc+='## 換裝及交接\n\n49 位成員（包括 22 期四人）的同名 AI 和 SVG 都有下表款式。各款採全員合唱時的一種代表配色，實際演員可有不同衣袖、裙長及頭飾。造型室可按公演、曲段及款名選衫，另有「配搭服裝頭飾」開關。\n\n';
doc+='在 Illustrator 關閉上一套服裝和頭飾，再顯示表內的服裝及所需頭飾。SVG 的群組名稱把圖層名中的空格寫成底線。程式按 outfit ID 選衫，例如 `v3-avatar-preview.html?member=1&outfit=mt_lavender`。舊款 `theater` 來自 MC 粉紅流蘇服參考，場次未辨。\n\n';
for(const stage of stages){
  doc+='## '+stage.name+'\n\n排期例子 '+stage.date+'。'+notes[stage.number]+'\n\n';
  doc+='| 段落與曲名 | 服裝 | outfit ID | Illustrator 服裝層 | 可拆頭飾層 | 服裝參考 |\n|---|---|---|---|---|---|\n';
  stage.looks.forEach(([id,sec,song,name],i)=>{
    const layer=id.replaceAll('_',' '),accessory=outfitAccessory(id,members[0]);
    doc+='| '+sec+' '+song+' | '+name+' | `'+id+'` | `wear '+layer+'` | '+(accessory?'`accessory '+layer+'`':'—')+' | '+source(stage,i)+' |\n';
  });
  doc+='\n'+(stage.number!==76?'[官方曲序](https://www.akb48.co.jp/about/song/list?stage='+stage.number+') · ':'')+
    stage.sources.map((url,i)=>'['+({69:['公演圖輯','官方安可影片'],72:['首日報道','官方影片'],73:['永野芹佳後台影片','原版曲序及劇照','現役演出觀眾記錄'],74:['首日報道及期別代表色'],75:['首日報道及全身造型'],76:['官方初日影片','首日劇照','首日曲序']}[stage.number][i])+']('+url+')').join(' · ')+'\n\n';
}
doc+='## 專案入口\n\n曲段、顯示名及代號集中在 `ui/v3/theaterCatalogue.js`。新增款式的身體向量圖在 `ui/v3/theaterEnsembles.js`，早期的夢のポップスター開場、MT 軍裝及有翼安可在 `ui/v3/performanceCostumes.js`。操作全員動畫見同目錄的[使用說明](使用說明.md)。\n';
await writeFile(folder+'現役公演服裝索引.md',doc);
const cellW=186,cellH=238,groupW=cellW*4+18,groupH=cellH*2+62,width=groupW*2,height=groupH*3;
const text=(x,y,size,label,color,weight=400)=>`<text x="${x}" y="${y}" font-family="Meiryo,Microsoft JhengHei,sans-serif" font-size="${size}" font-weight="${weight}" fill="${color}">${label}</text>`;
const backgrounds=['#f3eae3','#f8e9eb','#f7f0dd','#eeedf4','#e8f1ee','#eeeef0'];
let base=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#fffaf5"/>`;
const tiles=[];
for(const [j,stage] of stages.entries()){
  const gx=j%2*groupW,gy=Math.floor(j/2)*groupH;
  base+=`<rect x="${gx+3}" y="${gy+3}" width="${groupW-6}" height="${groupH-6}" fill="${backgrounds[j]}" rx="8"/>`+text(gx+16,gy+37,25,stage.name,'#322f39',700);
  const member=members.find(m=>m.id===['1','6','40','6','54','53'][j]),head=heads.find(h=>h.id===member.id);
  for(const [i,[id,section,,label]] of stage.looks.entries()){
    const x=gx+8+i%4*cellW,y=gy+49+Math.floor(i/4)*cellH;
    const pic=await sharp(Buffer.from(avatarSvg(member,head,{outfit:id,action:'idle',progress:0,reaction:'neutral',accessory:true}))).trim({background:'#00000000'}).resize(cellW-10,187,{fit:'contain',background:'#00000000'}).png().toBuffer();
    tiles.push({input:pic,left:x+5,top:y});
    base+=text(x+9,y+204,14,section,'#68586a',700)+text(x+9,y+224,Math.min(15,Math.floor((cellW-10)/label.length)),label,'#302d34');
  }
}
await sharp(Buffer.from(base+'</svg>')).composite(tiles).png().toFile('artifact/v3-roster/現役公演32款合唱服.png');

