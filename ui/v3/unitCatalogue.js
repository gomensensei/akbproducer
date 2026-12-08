import { stages } from './theaterCatalogue.js';
import { unitEvidence } from './unitEvidence.js';

// A cast list credits the song. Only a variant's own performers select that look automatically.
const stageNames=Object.fromEntries(stages.map(s=>[s.number,s.name]));
const titles={
  69:['エンドロール','Bye Bye Bye','愛しさを丸めて','Stoicな美学','全力反抗期'],
  72:['Lollipop','風の待ち伏せ','クリスマスリング','２月のMermaid','振り向きざまのキッス'],
  73:['制服レジスタンス','奇跡は間に合わない','逆転王子様','明日のためにキスを','心の端のソファー'],
  74:['Glory days','この胸のバーコード','ウィンブルドンへ連れて行って','雨のピアニスト','チョコの行方'],
  75:['涙の湘南','最初の愛の物語','思い出す度につらくなる','君はペガサス','君と僕の関係'],
  76:['リスケ','制服ビキニ',"She's gone",'夢でKiss me !','負け男','月と水鏡'],
};
export const unitSongs=[],unitLooks={},unitLabels={};
const white='#fff8ed',black='#302b38',gold='#d5ad65',silver='#bac0cc',navy='#34394b',red='#af3547',pink='#e9a7bc',blue='#94bdde',mint='#b3d6c8',brown='#745248';
function look(label,a,b,c,hat='',hc=a,people='',cut='',pants=''){
  return {label,a,b,c,hat,hc,people:people.split('／').filter(Boolean),cut,pants};
}
const sources={69:['teamR',1138],72:['teamO',1191],73:['teamK',249],74:['teamO',1225],75:['teamO',1242]};
function song(show,pos,key,cast,sleeve,foot,length,shaft,looks,pre){
  const label=pre?.title??titles[show][pos-5], stage=pre?.stage??stageNames[show];
  const source=pre?.url??(show===76?'https://www.youtube.com/watch?v=CuP6-RrU6PY&t='+[2860,3290,3480,3740,3890,4220][pos-5]+'s':
    'https://s.akb48.co.jp/stagesong/'+sources[show][0]+'/'+(sources[show][1]+pos-5)+'.jpg');
  const entry={key,show,pos:pre?'前座':'M'+pos,label,stage,cast,source,looks:[],pre:!!pre};
  if(show===73){
    const revivalSources={
      resistance:'https://i.postimg.cc/sg739fJT/AKB48h2603171830-Live.jpg',
      kiseki:'https://i.postimg.cc/NfyFzVDk/AKB48h2611181900-Live.jpg',
      sofa:'https://i.postimg.cc/nLF2vq7q/AKB48h2610241300-Live.jpg',
    };
    entry.source=revivalSources[key]??'https://ameblo.jp/muutajapan/entry-12882982967.html';
  }
  if(pre){
    const appearances={19:[73,69],20:[73,69,74,72],72:[72],21:[73,74,72],22:[73,74]};
    entry.appearances=appearances[show].map(n=>stageNames[n]);
  }
  unitSongs.push(entry);
  for(const [index,v] of looks.entries()){
    const id='u'+show+'_'+key+'_'+(index+1);
    entry.looks.push(id);
    unitLooks[id]={...v,id,song:entry,index,sleeve:v.cut||sleeve,palette:[v.a,'#4a414b',v.c,foot],bootStart:length,shaft:shaft||foot};
    const suit=unitLooks[id];
    if(unitEvidence[id]){
      suit.evidence=unitEvidence[id];
      suit.people=suit.evidence.people;
    }
    if(key==='reply')suit.palette[2]='#b6bfd9';
    if(key==='pegasus'&&index===2){suit.shaft='#f3eee7';suit.palette[3]='#f3eee7';}
    if(key==='kaze'){suit.shaft=['#342f37','#f1e6d7','#ede7df','#84705c'][index];suit.bootStart=[.79,.82,.83,.53][index];suit.palette[3]='#373139';}
    if(key==='resistance')suit.palette[3]=['#282531','#cb6a95','#649cb9'][index];
    if(key==='sofa'){
      suit.shaft=['#a77549','#f6ede2','#56403a'][index];
      suit.palette[3]=suit.shaft;
      suit.bootStart=index===1?.91:.68;
    }
    unitLabels[id]=stage+' · '+entry.pos+' '+label+' · '+v.label;
  }
}
song(69,5,'endroll','八木愛月／正鋳真優／山口結愛','long',white,.88,'',[
  look('銀白針條紋西裝短褲',white,'#e0dee0',silver)]);
song(69,6,'byebye','小濱心音／橋本恵理子／迫由芽実','bare',black,.77,'',[
  look('黃格帽',black,red,'#e8bc58','plaidcap','#d6ab46','小濱心音／新井彩永'),look('紅格帽',black,red,'#e8bc58','plaidcap',red,'橋本恵理子'),look('黑帽',black,red,'#e8bc58','beret',black,'迫由芽実')]);
song(69,7,'itoshisa','水島美結／平田侑希／久保姫菜乃','long',black,.77,'',[look('黑蕾絲、白襯衫燕尾',black,white,'#696270')]);
song(69,8,'stoic','山﨑空／成田香姫奈','long',white,.75,'',[look('白銀蕾絲長袖',white,'#dce6f0',silver,'','','山﨑空'),look('白銀蕾絲短袖',white,'#dce6f0',silver,'','','成田香姫奈','short')]);
song(69,9,'hankoki','佐藤綺星／秋山由奈／新井彩永／畠山希美／布袋百椛','long',black,.88,'',[look('白水手服、紺領巾、黑褶裙',white,black,navy)]);
song(72,5,'lollipop','小栗有以／千葉恵里／山内瑞葵','puff',white,.53,'',[
  look('粉桃色', '#f3bcc4','#df939f',white,'bonnet','#f3bcc4','小栗有以'),look('薰衣草色','#c8b7de','#a994c5',white,'bonnet','#c8b7de','千葉恵里'),look('薄荷色',mint,'#88bbae',white,'bonnet',mint,'山内瑞葵')]);
song(72,6,'kaze','秋山由奈／水島美結／佐藤綺星／山﨑空','long',brown,.72,'',[
  look('奶茶拼袖、雙髮結、拼格裙','#c7b393','#a49b81','#725d49','twins','#b4a58b','山﨑空'),look('奶油外套、橄欖格裙及髮夾','#e4ddcc','#777d68','#514f42','clips','#e4d9bb'),look('駝色外套、奶油袖及淺格裙','#bca07d','#ded4c2','#aa9c84'),look('卡其褸、鼠尾草髮箍、深格裙','#ac9b83','#756b62','#dbc9a8','slim','#898c70','水島美結')]);
song(72,7,'ring','倉野尾成美／永野芹佳／下尾みう／鈴木くるみ／山口結愛','bare',black,.50,'',[
  look('雪花斜襟露腰、白毛袖及長側襬',black,'#514756',white,'flower','#28262b','','long'),look('黑短褶裙、白毛邊',black,'#514756',white,'','','永野芹佳','short'),look('露腰、銀鏈',black,'#554a59',silver,'','','倉野尾成美','long'),look('高腰黑裙、金鏈及雙側垂幅',black,'#514653',white,'','','long'),look('露腰白毛邊、階梯拖尾',black,'#584d5c',white)]);
song(72,8,'mermaid','八木愛月','long',white,.53,'',[look('白貝雷帽、雪白荷葉裙',white,'#d6e0e7','#f4f5fb','beret',white,'八木愛月')]);
song(72,9,'kiss','村山彩希／伊藤百花／向井地美音','puff','#aa4556',.55,white,[
  look('煙粉愛心裙','#d9858d','#efb7b8',white,'beret','#d9858d','向井地美音'),look('鮮紅圓點袖、粉紅襯裙','#cd4654',pink,white,'beret','#cd4654','伊藤百花'),look('紅短上衣、三層奶油裙','#c44855','#efd4bd',white,'beret','#c44855','村山彩希')]);
song(73,5,'resistance','坂川陽香／大盛真歩／徳永羚海','long',black,.55,'',[
  look('桃紅粗直間、紫領帶配綠結','#282535','#ab5081','#514760','bow','#25222e'),
  look('細直間、粉紅斜紋領帶及反袖','#282631','#ce6290','#cd6d94','bow','#293c39'),
  look('白滾邊黑褸、間條耳筒及雙襟章','#25242c','#f0e8dc','#797683','bow','#263d36')]);
song(73,6,'kiseki','岩立沙穂／正鋳真優／田口愛佳','long',black,.74,'',[look('白襯衫、黑背心及領結',white,'#3e3944','#897a82','fedora',black,'','','#423a43'),look('黑銀提花西裝、酒紅袖口及白襯衫','#312c34','#756b73','#71344f','fedora','#27232d','','','#38333b'),look('墨綠提花外套、黑領花','#245644','#192e2c','#7c9480','fedora','#26252b','','','#302e32')]);
song(73,7,'gyakuten','武藤小麟／大盛真歩／長友彩海','short',white,.66,'',[look('玫紅格、迷你帽','#bd7389','#8c4d6c',white,'mini',pink,'大盛真歩'),look('水藍格、迷你帽',blue,'#6d9cb6',white,'mini',blue,'長友彩海／迫由芽実')]);
song(73,8,'ashita','徳永羚海／坂川陽香／田口愛佳／岩立沙穂','bare',brown,.59,'#b2977b',[look('牛仔拼碎花、粉綠編織頭帶','#69778a','#a96166','#e8b777','braidband','#e4a8a9')]);
song(73,9,'sofa','長友彩海／武藤小麟／正鋳真優','puff',brown,.65,'',[look('粉色花帽、焦糖啡中筒靴',white,'#e4d3bd','#cebca9','sidepillbox','#d6a29b'),look('粉白花冠、象牙白短跟靴',white,'#eddfd0','#d8b7b6','flowerband','#e6c1c3'),look('藍綠花帽、深啡中筒靴',white,'#e3d6c4','#bead9c','sidepillbox','#78aa9f')]);
song(74,5,'glory','丸山ひなた／花田藍衣／近藤沙樹','long',black,.55,'',[look('黃黑拼幅短外套、層裙','#e5be42',black,white,'plaidcap',black)]);
song(74,6,'barcode','白鳥沙怜／伊藤百花／奥本カイリ','long',black,.57,'',[look('黑色軍校領、紅白斜紋',black,'#ad3847',white,'mini',black)]);
song(74,7,'wimbledon','川村結衣／花田藍衣／大賀彩姫','puff',white,.52,'',[look('水藍蝴蝶結',blue,'#c6e1ef',white,'bow',blue,'川村結衣／髙橋舞桜／岩立沙穂'),look('檸黃荷葉帽','#e8cd67','#f9e7a1',white,'bonnet','#efd87d','花田藍衣／渡邉葵心／黒須遥香'),look('蜜桃粉貝雷帽',pink,'#f4cbd3',white,'beret',pink,'大賀彩姫／迫由芽実')]);
song(74,8,'pianist','奥本カイリ／近藤沙樹／伊藤百花','long',black,.65,'',[
  look('紅色層裙、黑色斜肩及長袖','#312932','#ba344e','#ed5265','flower','#a93851'),
  look('黑色斜襬、紅色內裙','#302730','#962d48','#be3951','flower','#a93851')]);
song(74,9,'choco','白鳥沙怜／丸山ひなた／川村結衣／大賀彩姫','puff',black,.65,white,[look('黑蕾絲髮箍',white,'#dbcfc4',black,'band',black),look('白貝雷帽',white,'#dbcfc4',black,'beret',white)]);
song(75,5,'shonan','新井彩永／久保姫菜乃／倉野尾成美／坂川陽香／山内瑞葵','long',black,.54,'',[look('紅西裝、黑金領帶','#ae4250',black,gold)]);
song(75,6,'saisho','髙橋彩音／山口結愛／山﨑空','long',black,.55,white,[look('灰粉校褸、橄欖格裙','#ca9f99','#81816a','#eee0c2')]);
song(75,7,'omoidasu','新井彩永／倉野尾成美','long',black,1,'',[look('灰橄欖條紋、奶油長褲','#817970','#e8ddc3','#5b534b','','','新井彩永','','#e8ddc3'),look('藍條紋、紺色高腰褲','#7592a8',navy,'#c4b88d','','','倉野尾成美','',navy)]);
song(75,8,'pegasus','坂川陽香／山内瑞葵／山口結愛／山﨑空','long',black,.50,'',[
  look('藏青金流蘇、白領巾長騎裝','#243769','#354d93',gold,'rider','#293c79'),look('紫領金肩披、白金長褸及膝褲',white,'#645170','#d6b563','rider',white),look('紅邊金前幅、白長褲及紅帽羽',white,'#ad3746','#d9b75b','rider',white,'','',white),look('酒紅天鵝絨長騎裝','#823446','#543444',gold,'rider','#823446','坂川陽香／奥本カイリ')]);
song(75,9,'kimitoboku','髙橋彩音／久保姫菜乃','puff',white,.83,'',[look('粉紅蝴蝶結層裙',pink,'#f5d0d4','#f3e5b2','band',pink,'髙橋彩音'),look('冰藍蝴蝶結層裙','#d2dfed','#edf0f3','#efe4b1','band','#c8d9e7','久保姫菜乃／秋山由奈')]);
song(76,5,'risuke','小栗有以／佐藤綺星','long','#e6d7c7',1,'',[look('煙粉露肩長裙、粉髮箍','#d3a4a4','#e5bcbc','#e8ddd2','slim','#e3c1bd','小栗有以'),look('鼠尾草印花短裙','#adbaab','#d8dbca',white,'clips',silver,'佐藤綺星','puff')]);
song(76,6,'bikini','秋山由奈／福岡聖菜／山﨑空','long',black,.87,white,[look('紅格裙、紅頭結',navy,red,white,'bow',red,'秋山由奈'),look('奶油格裙、雙紅髮結',navy,'#d5b5a4',white,'twins',red,'山﨑空'),look('白邊校褸、紅心形眼鏡',navy,'#d7b6a9',white,'glasses',red,'福岡聖菜')]);
song(76,7,'gone','近藤沙樹／下尾みう／八木愛月／山内瑞葵','bare',black,.88,'',[
  look('緋紅單肩荷葉、側髮花','#b02c40','#862037','#da4c56','flower','#b72438'),
  look('紅色雙泡袖、褶帶束腰','#c42f40','#891d31','#df4c52','flower','#bc2334','','puff'),
  look('露肩細褶帶、側髮花','#bf3243','#872a37','#dc4a57','flower','#be2e40')]);
song(76,8,'yumekiss','伊藤百花','puff','#e2c7bb',.9,'',[look('粉紅公主袖、荷葉髮箍','#ebc5cf','#d6a8bc',white,'band','#e6bfce','伊藤百花')]);
song(76,9,'makeotoko','新井彩永／行天優莉奈／坂川陽香／長友彩海／成田香姫奈／小栗有以（男役）','long',black,.85,'',[look('豹紋長褸、金色頭巾','#ba926d','#51403b','#e1c4a0','knotted','#d3a54b','長友彩海'),look('酒紅毛領長褸','#673243','#4d2839','#985c68','','','坂川陽香'),look('皮褸、白長褲（男役）',black,white,silver,'','','小栗有以','',white),look('黑外衣、彩色短上衣及金紋頭巾','#312d33','#47414d',silver,'knotted','#b3a773','行天優莉奈'),look('桃紅毛外套、牛仔短裙','#d64c98','#818d9b','#ece3dd','','','成田香姫奈'),look('拼色毛外套、黑短裙','#866858','#4c4144','#bf9276','','','新井彩永')]);
song(76,10,'tsuki','倉野尾成美','short',white,1,'',[look('白雪紡及地長裙',white,'#d8dce8','#f2eff3','','','倉野尾成美')]);
const pre='研究生前座';
song(19,0,'romance','川村結衣','puff',black,.86,white,[look('綠格水手領、格紋貝雷帽',white,'#60766b','#c9c8c4','plaidcap','#61786b','川村結衣')],{stage:pre+' · 19期',title:'ロマンスかくれんぼ',url:'https://ameblo.jp/ryanryan1975/entry-12849801448.html'});
song(22,0,'reply','大西ゆな／山内利乃明／長谷川百々花／前田衣澄','puff',black,.89,white,[look('白直紋、藍褶、黃領結',white,'#c1cbdf','#ddc659','ribbonband','#323241','大西ゆな／山内利乃明／前田衣澄／長谷川百々花')],{stage:pre+' · 22期',title:'切ないリプライ',url:'https://ameblo.jp/nyan-naka213/entry-12981593075.html'});
song(20,0,'kanojo','近藤沙樹','puff',black,.87,'',[look('粉紅格紋、黑綁帶束衣','#e7a2ba','#c97b9e',black,'plaidcap','#dfa4bb','近藤沙樹')],{stage:pre+' · 20期',title:'彼女',url:'https://x.com/Saki_kondo0223/status/2045266259236004270'});
song(21,0,'mae_yumekiss','森川優','short',black,.9,white,[look('白色水手裙、薄荷綠領巾',white,'#91c8bd','#586876','sailor',white,'森川優')],{stage:pre+' · 21期',title:'夢でKiss me !',url:'https://x.com/Yu_Morikawa/status/2013587830392467780'});
song(72,0,'fairy','岩立沙穂／向井地美音／福岡聖菜','puff',black,.84,white,[
  look('格紋小禮帽、大領結','#c55a85','#2b344b','#edd5d8','tophat','#c6547e','福岡聖菜'),
  look('格紋貝雷帽、紺短背心','#d45683','#303649','#e8d5d8','plaidcap','#c95481','向井地美音'),
  look('黑網紗髮箍、格紋領帶','#bf517e','#303849','#e6d6d3','net','#e67b9a','岩立沙穂')],{stage:'ここからだ · 2026-04-24 限定前座',title:'ミニスカートの妖精',url:'https://x.com/mionnn_48/status/2047661415364997576'});
const commonLooks=['endroll','itoshisa','hankoki','barcode','shonan','saisho'];
for(const look of Object.values(unitLooks)){
  if(commonLooks.includes(look.song.key))look.people=look.song.cast.split('／');
  if(look.song.key==='fairy')look.gloves='#292933';
}
// Understudy credits refer to the onstage position. Several members have covered more than one position.
const understudies={
  u69_byebye_1:'川村結衣／工藤華純',u69_itoshisa_1:'伊藤百花',u69_hankoki_1:'工藤華純／白鳥沙怜',
  u69_stoic_1:'新井彩永',u69_stoic_2:'太田有紀／奥本カイリ',
  u72_lollipop_1:'橋本恵理子／髙橋彩音／長友彩海／佐藤綺星',u72_lollipop_2:'橋本陽菜／奥本カイリ／牧戸愛茉／布袋百椛',
  u72_lollipop_3:'花田藍衣／徳永羚海／大盛真歩／下尾みう／橋本陽菜／倉野尾成美／平田侑希／久保姫菜乃',
  u72_mermaid_1:'徳永羚海／新井彩永',u72_kiss_2:'平田侑希／大賀彩姫／永野芹佳',
  u75_pegasus_1:'山口結愛／黒須遥香',u75_pegasus_2:'正鋳真優',u75_pegasus_3:'山﨑空／近藤沙樹',u75_pegasus_4:'迫由芽実',
  u75_kimitoboku_1:'田中沙友利／太田有紀',u75_kimitoboku_2:'佐藤綺星',
  u75_omoidasu_1:'福岡聖菜／小栗有以',u75_omoidasu_2:'成田香姫奈'
};
for(const [id,people] of Object.entries(understudies))unitLooks[id].alternates=people.split('／');
export function matchesPerformer(look,name,role=false){
  const normalize=s=>s.normalize('NFKC').replace(/\s+/g,'').replaceAll('高','髙').replaceAll('崎','﨑');
  const list=role?(look.alternates??[]):look.people;
  return list.some(p=>normalize(name)===normalize(p));
}


export function chooseMemberLook(song,name,current){
  const matches=role=>song.looks.filter(id=>matchesPerformer(unitLooks[id],name,role));
  const own=matches(false);
  if(own.length)return own.includes(current)?current:own[0];
  const covers=matches(true);
  if(covers.includes(current))return current;
  return covers.length===1?covers[0]:song.looks.includes(current)?current:song.looks[0];
}
