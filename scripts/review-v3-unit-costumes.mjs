import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {unitLooks,unitSongs,unitLabels,matchesPerformer} from '../ui/v3/unitCatalogue.js';
import {unitEvidence,additionalLooks} from '../ui/v3/unitEvidence.js';
import {avatarSvg} from '../ui/v3/avatarVector.js';
import {sampleAvatar} from '../ui/v3/avatarMotion.js';
import {stages} from '../ui/v3/theaterCatalogue.js';
const sharp=createRequire(import.meta.url)('sharp');
const read=async file=>JSON.parse(await readFile('assets/v3/avatars/'+file,'utf8'));
const [roster,heads]=await Promise.all([read('roster.json'),read('vector-heads.json')]);
const dst='assets/v3/avatars/illustrator/', out='artifact/v3-roster/unit-wardrobe/';
await mkdir(out,{recursive:true});
const base='http://127.0.0.1:4173/v3-avatar-preview.html';
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;');
const label=(x,y,s,size=16,weight=400,color='#342e3c')=>'<text x="'+x+'" y="'+y+'" font-family="Meiryo,Microsoft JhengHei,sans-serif" font-size="'+size+'" font-weight="'+weight+'" fill="'+color+'">'+escape(s)+'</text>';
const canvas=(w,h,body)=>Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'">'+body+'</svg>');
const groups=[...stages.map(s=>[s.name,unitSongs.filter(u=>u.show===s.number&&!u.pre)]),['前座',unitSongs.filter(u=>u.pre).sort((a,b)=>a.show-b.show)]];
const reportLinks={
  69:'https://screenonline.jp/BIG_ONE_GIRLS/17682360',72:'https://popnroll.tv/articles/41638',73:'https://ameblo.jp/muutajapan/entry-12882982967.html',
  74:'https://ameblo.jp/hassijp2011/entry-12957129096.html',75:'https://galpo.info/feature/list/15126',76:'https://thetv.jp/news/detail/1462484/p3/',
};
const slots={69:'https://48pedia.org/AKB48_研究生「そこに未来はある」',72:'https://48pedia.org/AKB48_18th_Stage「ここからだ」',75:'https://48pedia.org/「夢のポップスター」公演'};
const preLinks={72:'https://48pedia.org/AKB48_18th_Stage「ここからだ」',19:'https://48pedia.org/AKB48_研究生「そこに未来はある」',20:'https://48pedia.org/AKB48_研究生「手をつなぎながら」',21:'https://48pedia.org/「RESET」リバイバル公演',22:'https://48pedia.org/AKB48_研究生「手をつなぎながら」'};
const notes={72:'2026 年 4 月 24 日限定演出。三款均按向井地美音當日公開的合照。',19:'RESET、そこに未来はある。圖中綠格衣亦見於川村結衣 2024 年前座及倉野尾成美同曲示範。',20:'RESET、そこに未来はある、手をつなぎながら、ここからだ。造型按近藤沙樹的照片。',21:'RESET、手をつなぎながら，另有ここからだ的演出記錄。造型按森川優照片。',22:'RESET（10 月 11 日）及手をつなぎながら（10 月 12 日）。四位研究生的後台相均可對到同款。'};
let doc='# 六個公演的 unit、個人曲及前座\n\n截至 2026 年 12 月 2 日。31 首本篇歌曲、4 首研究生前座及 1 首限定前座，共 '+Object.keys(unitLooks).length+' 款可選服裝。每套均可在 49 位成員身上試穿。\n\n';
doc+='在造型室開啟「Unit、個人曲及前座」，先揀日文公演及曲名，再揀配色或剪裁。換成員時，有具名演出記錄就會選回該款。可以手動試穿其餘款式。「配搭服裝頭飾」可獨立開關。\n\n';
doc+='Illustrator 每款的服裝層用 `wear` 開首，有頭飾的款式另設 `accessory` 層。兩者都包含公演、曲序、歌名及款名。SVG 群組 ID 用 `wear_服裝代號` 和 `accessory_服裝代號`，完整顯示名寫在 aria-label。顯示新衫前請關掉上一套衣服、頭飾及預設訓練服各層。\n\n';
doc+='「演出名單」記錄參考場次的演員。「款式穿著記錄」列出有照片或場次鏡頭可對款的人物。同一成員可隨場次換位或換衫。只有上半身相的款式，鞋履及下襬按角色比例補畫。該成員不在製作名單時，造型圖及連結使用名單內角色示範試穿。\n\n';
const originalReview=Object.keys(unitEvidence).filter(id=>!additionalLooks.has(id));
const assigned=originalReview.filter(id=>unitLooks[id].people.length);
doc+='## 原有 21 款照片覆核\n\n原有 '+originalReview.length+' 款中，'+assigned.length+' 款對到穿著者，'+(originalReview.length-assigned.length)+' 款仍待具名。另按照片拆出 '+additionalLooks.size+' 款。下表的款式特徵亦顯示在造型室。\n\n';
doc+='| 公演 · 歌曲 | 款式 | 穿著者 | 相片可核對的部分 |\n|---|---|---|---|\n';
for(const id of [...originalReview,...additionalLooks]){
  const v=unitLooks[id],e=v.evidence;
  doc+='| '+v.song.stage+' · '+v.song.label+' | '+v.label+(additionalLooks.has(id)?'（新增）':'')+' | '+(v.people.join('／')||'待具名')+' | '+e.note+' '+e.refs.map(([s,url])=>'['+s+']('+url+')').join(' · ')+' |\n';
}
doc+='\n';
const performerPhotos={
  kaze:[['山﨑空','sorara_akb48/status/1994895118856589517'],['水島美結','miyuu_mizushima/status/1994748340740001919']],
  ring:[['永野芹佳','akb48serika/status/1994689623541649811']],
  kiss:[['向井地美音','mionnn_48/status/1994738493072052416']],
  risuke:[['佐藤綺星','airi_sato0624/status/2127041124925878336']],
  bikini:[['福岡聖菜','seina_fuku48/status/2127033620095438937'],['山﨑空','sorara_akb48/status/2127049716630507854']],
  gone:[['下尾みう','miumiu_0403/status/2127031551359938949'],['近藤沙樹','Saki_kondo0223/status/2127164197989703953']],
  makeotoko:[['坂川陽香','Hiyuka_1007/status/2127045520556458219'],['長友彩海','ayamin_112/status/2127045633962054143'],['新井彩永','saechan_akb48/status/2127046926621344016'],['行天優莉奈','tenten_yurina/status/2127041120085635259'],['成田香姫奈','kohina_narita/status/2127044314970878057']],
  fairy:[['福岡聖菜','seina_fuku48/status/2047639179321078076'],['向井地美音','mionnn_48/status/2047661415364997576'],['岩立沙穂','yahho_sahho/status/2047655977940558300']]
};
const overview=[];
for(const [gi,[stage,songs]] of groups.entries()){
  const pageWidth=Math.max(872,32+Math.max(...songs.map(s=>s.looks.length))*205);
  let y=70,art=label(24,44,stage,30,700),tiles=[];
  doc+='## '+stage+'\n\n';
  if(!songs[0].pre)doc+='[演出記錄]('+reportLinks[songs[0].show]+') · [曲序](https://www.akb48.co.jp/about/song/list?stage='+songs[0].show+')\n\n';
  for(const song of songs){
    const head=song.key==='fairy'?'ここからだ · 限定前座':song.pre?song.show+'期前座':song.pos, title=head+'  '+song.label;
    art+=label(24,y+17,title,19,700,'#594553');y+=28;
    doc+='### '+title+'\n\n演出名單　'+song.cast+'。'+(song.pre?notes[song.show]:'')+' [服裝參考]('+song.source+')'+(song.pre?' · [前座記錄]('+preLinks[song.show]+')':'')+'\n\n';
    if(song.looks.some(id=>unitLooks[id].alternates))doc+='[初日及替演位置表]('+slots[song.show]+')。同位替演按演出位推薦，可在造型室手動選擇。\n\n';
    if(song.key==='lollipop')doc+='[山内瑞葵本人薄荷綠款照片](https://x.com/MizukiYamauchi/status/1994756394898374717) · [初日中央及演員](https://www.kouzu3.net/entry/2024/12/09/002216)\n\n';
    if(song.key==='kimitoboku')doc+='[髙橋彩音粉紅及秋山由奈水色替演記錄](https://ameblo.jp/nyan-naka213/entry-12983216669.html)\n\n';
    if(song.key==='wimbledon')doc+='[初日及替補位置](https://48pedia.org/AKB48_研究生「手をつなぎながら」) · [三色站位記錄](https://ameblo.jp/hassijp2011/entry-12957129096.html)\n\n';
    if(performerPhotos[song.key])doc+='成員公開照片　'+performerPhotos[song.key].map(([name,post])=>'['+name+'](https://x.com/'+post+')').join(' · ')+'\n\n';
    if(song.key==='byebye')doc+='[初日三人合照及圖說](https://thetv.jp/news/detail/1180386/12657513/) · [6 月 8 日黃格帽演出記錄](https://note.com/katopu01/n/ncfffc4e6a112)\n\n';
    if(song.key==='pegasus')doc+='[8 月 26 日紅衣演出位的觀劇記錄](https://note.com/katopu01/n/n04ead31ac1dc)\n\n';
    if(song.key==='resistance')doc+='5 月 8 日及 7 月 9 日後台照用來辨認外套和頭飾。下襬、左右襪和鞋色另對照 2025 年 8 月 30 日、10 月 10 日及 2026 年 3 月 17 日的舞台鏡頭。左右以穿著者為準。掛頸耳筒隨外套，頭飾可以獨立開關。\n\n';
    doc+='| 配色及剪裁 | 款式穿著記錄 | 可拆頭飾 | 服裝代號／造型室 |\n|---|---|---|---|\n';
    for(const [i,id] of song.looks.entries()){
      const v=unitLooks[id],member=roster.find(m=>matchesPerformer(v,m.name))??roster[0],h=heads.find(h=>h.id===member.id);
      const image=await sharp(Buffer.from(avatarSvg(member,h,{outfit:id,action:'idle',progress:0,reaction:'neutral',accessory:true}))).trim({background:'#00000000'}).resize(155,200,{fit:'contain',background:'#00000000'}).png().toBuffer();
      const x=16+i*205;tiles.push({input:image,left:x+18,top:y});
      const own=matchesPerformer(v,member.name),model=member.name.replace(/\s+/g,'');
      const caption=own?'穿著記錄　'+model:v.people.length?'實物　'+v.people[0]+' ／ '+model+'試穿':'待具名 ／ '+model+'試穿';
      art+=label(x+4,y+219,v.label,Math.min(16,Math.floor(188/v.label.length)),500)+label(x+4,y+238,caption,Math.min(13,Math.floor(192/caption.length)),400,'#776b77');
      doc+='| '+v.label+' | '+(v.people.join('／')||'待具名')+(v.alternates?'。同位替演　'+v.alternates.join('／'):'')+' | '+(v.hat?'有':'—')+' | ['+id+' · '+model+(own?'':'試穿')+']('+base+'?member='+member.id+'&outfit='+id+') |\n';
      if(song.pre||['wimbledon','pegasus'].includes(song.key))overview.push({image,desc:head+' '+song.label,title:stage+' · '+v.label});
    }
    doc+='\n';y+=264;
  }
  await sharp(canvas(pageWidth,y,'<rect width="100%" height="100%" fill="#f7f3ed"/>'+art)).composite(tiles).png().toFile(out+(songs[0].pre?'前座':stage)+'.png');
}
doc+='[全員合唱服索引](現役公演服裝索引.md) · [母檔操作說明](使用說明.md)\n';
await writeFile(dst+'公演Unit及前座服裝索引.md',doc);
const resetSong=unitSongs.find(song=>song.key==='resistance');
let detailText=label(24,43,'RESET　M5　制服レジスタンス',27,700)
  +label(24,73,'八人復演版　｜　成員後台照及三場全身鏡頭',16);
const detailTiles=[];
for(const [i,id] of resetSong.looks.entries()){
  const v=unitLooks[id],m=roster.find(m=>matchesPerformer(v,m.name))??roster[0];
  const name=m.name.replace(/\s+/g,''),state={outfit:id,action:'idle',progress:0,reaction:'neutral',accessory:true};
  const svg=avatarSvg(m,heads.find(h=>h.id===m.id),state),x=24+310*i;
  const full=await sharp(Buffer.from(svg)).trim({background:'#00000000'}).resize(185,247,{fit:'contain',background:'#00000000'}).png().toBuffer();
  const {shoulderY,hipY,ankleY,torso}=sampleAvatar({...state,heightScale:m.heightScale});
  const close=await sharp(Buffer.from(svg),{density:144}).extract({left:254,top:Math.floor(shoulderY-8)*2,width:260,height:183}).resize(260,183).png().toBuffer();
  detailTiles.push({input:full,left:x+44,top:97},{input:close,left:x+7,top:404});
  const detail=(top,height)=>sharp(Buffer.from(svg),{density:144})
    .extract({left:258,top:Math.floor(top)*2,width:252,height:Math.ceil(height)*2})
    .resize(134,139,{fit:'contain',background:'#00000000'}).png().toBuffer();
  const sockTop=hipY+(ankleY-hipY)*.43;
  detailTiles.push({input:await detail(shoulderY+61*torso,76*torso),left:x,top:624},
    {input:await detail(sockTop,ankleY+20-sockTop),left:x+139,top:624});
  detailText+=label(x,373,v.people[0],21,700)+label(x,396,name===v.people[0]?'':name+'試穿',14,400,'#766976')
    +label(x,613,v.label,16);
}
detailText+=label(24,797,'由左至右　黑短靴及雙間襪口、桃粉短靴配單邊黑襪、水藍短靴配反側黑襪。',15,400,'#685a61');
await sharp(canvas(950,821,'<rect width="100%" height="100%" fill="#f7f3ed"/>'+detailText)).composite(detailTiles).png().toFile(out+'制服レジスタンス復演三款.png');
let art=label(23,39,'Unit 配色、研究生前座及限定前座',24,700),tiles=[];
for(const [i,t] of overview.entries()){
  const x=12+i%4*235,y=58+Math.floor(i/4)*264;
  tiles.push({input:t.image,left:x+35,top:y});art+=label(x+3,y+219,t.desc,Math.min(15,Math.floor(221/t.desc.length)),700)+label(x+3,y+240,t.title,Math.min(14,Math.floor(225/t.title.length)),400);
}
await sharp(canvas(952,58+Math.ceil(overview.length/4)*264,'<rect fill="#f8f4ef" width="100%" height="100%"/>'+art)).composite(tiles).png().toFile(out+'配色及前座預覽.png');
console.log(Object.keys(unitLabels).length+' outfits, '+unitSongs.length+' songs');

