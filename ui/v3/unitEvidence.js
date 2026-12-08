// The review covers the 21 previously unassigned looks. Additions retain their own IDs.
const photo=(person,post)=>[person+'本人相','https://x.com/'+post];
const ring=['初日公演相','https://popnroll.tv/articles/41638'];
const reset=['復演初日相及曲序','https://ameblo.jp/muutajapan/entry-12882982967.html'];
const trio=photo('徳永羚海','48_RemiTokunaga/status/2052728685527171267');
const trioErii=photo('千葉恵里','erii_20031027/status/2052733960015511678');
const trioJuly=photo('山内瑞葵','MizukiYamauchi/status/2075195770786267195');
const resistanceWide=['2025-08-30 午場・第一行右，全身','https://i.postimg.cc/ydck47QG/AKB48h2508301200-Live.jpg'];
const resistanceClose=['2025-10-10・第一行右，外套至襪口','https://i.postimg.cc/DZvmh4Q3/AKB48h2510101830-Live.jpg'];
const resistanceMarch=['2026-03-17・34:52，三款全身','https://i.postimg.cc/sg739fJT/AKB48h2603171830-Live.jpg'];
const sofaOctober=['10 月 24 日午場・49:23','https://i.postimg.cc/nLF2vq7q/AKB48h2610241300-Live.jpg'];
const sofaCast=['10 月 24 日逐曲名單','https://ameblo.jp/hassijp2011/entry-12982523558.html'];
const sofaAugust=['8 月 4 日・49:23，坐姿靴側面','https://i.postimg.cc/h45x4yyT/AKB48h2608041830-Live.jpg'];
const augustCast=['8 月 4 日逐曲名單','https://ameblo.jp/hassijp2011/entry-12974751169.html'];
const positions=['復演三人站位','https://note.com/akb_theater_otk/n/n312f7ce12aa9'];
const februaryDouble=['2 月 7 日午場・中排左 M6、中排中 M9','https://i.postimg.cc/vTK10RWT/AKB48h2602071300-Live.jpg'];
const februaryCast=['2 月 7 日逐曲名單','https://ameblo.jp/hassijp2011/entry-12955921830.html'];
const glory=['具名公演相','https://thetv.jp/news/detail/1325590/16153125/'];
const piano=['三人公演相','https://thetv.jp/news/detail/1325590/16153128/'];
const choco=['四人公演相','https://thetv.jp/news/detail/1325590/16153129/'];
const pegasus=['8 月 26 日四人全身相','https://ameblo.jp/hi-kun380/entry-12976885236.html'];
const pegOpening=['初日全身圖及曲序','https://galpo.info/feature/list/15126'];
const pegRoles=['8 月 26 日替演位置','https://note.com/katopu01/n/n04ead31ac1dc'];
const sofaBlue=photo('正鋳真優','mayuu_masai0301/status/2093648692461068732');
const ringGroup=photo('鈴木くるみ','akb48kururun/status/2001452913374142668');
const ringMiu=photo('下尾みう','miumiu_0403/status/2001296639169077418');
const record=(names,note,...refs)=>({people:names?names.split('／'):[],note,refs});
export const unitEvidence={
  u72_kaze_2:record('佐藤綺星','本人全身相可見淺奶油外套、橄欖格短裙及白色髮夾。',photo('佐藤綺星','airi_sato0624/status/1994751167205970235'),ring),
  u72_kaze_3:record('秋山由奈','本人全身相可見駝色前幅、淺色袖及米色拼格裙。',photo('秋山由奈','yunachan_akb48/status/1994757177035428254'),ring),
  u72_ring_1:record('下尾みう','可從本人近照的雪花刺繡斜襟、黑網領及不對稱白毛袖對到初日全身相最左的露腰長側襬。',ringMiu,ring),
  u72_ring_4:record('鈴木くるみ','兩位成員公開的原班五人合照可逐款比對。此款有連身高腰、腰側金鏈和蕾絲長袖，對應初日相右二。',ringGroup,ringMiu,ring),
  u72_ring_5:record('山口結愛','本人相的露肩白毛邊與金飾對應初日全身相右端的階梯拖尾。',photo('山口結愛','yuichi_akb48/status/1994742255115255821'),ring),
  u73_resistance_1:record('大盛真歩','5 月 8 日後台照可對到紫色雙領帶、綠結及金腰帶。復演全身鏡頭見深色彩紋短下襬、雙腿黑色及膝襪，襪口兩道淺間，配黑色短靴。',trio,trioJuly,resistanceWide,resistanceMarch),
  u73_resistance_2:record('千葉恵里','5 月 8 日粉紅耳筒、反袖直間褸。舞台上配淺底圖案短裙、桃粉短靴。穿著者左腳是黑色長襪，右腳是花紋襪。圖案細節按角色比例簡化。',trioErii,trioJuly,resistanceClose,resistanceWide,resistanceMarch),
  u73_resistance_3:record('徳永羚海','白滾邊黑褸、彩色耳筒及雙襟章。7 月合照可見白底黑黃藍印花裙。舞台遠鏡見水藍短靴，穿著者右腳是黑色長襪，左腳是粉紅花紋襪。',trio,trioJuly,resistanceClose,resistanceWide,resistanceMarch),
  u73_kiseki_1:record('畠山希美','本人指明這是此曲服裝。第一張相可見白襯衫、黑背心、寬黑領結及黑帽。',photo('畠山希美','nonchan_akb48/status/2090421552852652107'),reset),
  u73_kiseki_2:record('正鋳真優／新井彩永／平田侑希','原標「深色襯衫」。正鋳真優 7 月 29 日 40:54 的鏡頭見白襯衫領、酒紅內搭、黑銀提花外套及反袖。11 月 18 日新井彩永的全身鏡頭可見同布長褲、淺色鞋尖。4 月 22 日中央平田侑希亦穿這款。正鋳真優另有穿墨綠款的本人相，兩款均可選。',['7 月 29 日・40:54 正鋳真優','https://i.postimg.cc/MKGhX04S/AKB48h2607291900-Live.jpg'],['7 月 29 日逐曲名單','https://ameblo.jp/hassijp2011/entry-12974133990.html'],['11 月 18 日・39:50 全身','https://i.postimg.cc/NfyFzVDk/AKB48h2611181900-Live.jpg'],['同場 M6 具名近鏡','https://x.com/onigiridouga3/status/2123002895109071003'],['4 月 22 日・41:26','https://i.postimg.cc/brnTfdMk/AKB48h2604221900-Live.jpg'],['4 月 22 日逐曲名單','https://ameblo.jp/hassijp2011/entry-12963817480.html']),
  u73_kiseki_3:record('坂川陽香／正鋳真優','兩人的復演後台相均見墨綠提花外套、黑色裝飾、黑禮帽及白襯衫。褲腳未入鏡。',photo('坂川陽香','Hiyuka_1007/status/2058887193897374163'),photo('正鋳真優','mayuu_masai0301/status/2108905752278782319')),
  u73_ashita_1:record('徳永羚海','本人相可見牛仔拼花上衣、粉綠編織頭帶。初日雙人公演相補對腰巾及裙形。',photo('徳永羚海','48_RemiTokunaga/status/2061792309767975279'),reset),
  u73_sofa_1:record('長友彩海／佐藤綺星','8 月 4 日下手長友彩海、10 月 24 日午場下手佐藤綺星。粉色側帽配焦糖啡中筒西部靴，坐姿可見靴尖及側面。',sofaAugust,augustCast,sofaOctober,sofaCast,positions),
  u73_sofa_2:record('武藤小麟','10 月 24 日午場中央。粉白花冠、垂墜珠飾及分層白裙，配露小腿的象牙白短跟靴。',sofaOctober,sofaCast,photo('武藤小麟','muto_orin/status/2070844077109920128')),
  u73_sofa_3:record('正鋳真優／福岡聖菜／平田侑希','2 月 7 日午場上手正鋳真優穿深啡中筒西部靴，本人近照可見藍綠側帽及珠鏈。8 月 4 日同位平田侑希及 10 月 24 日午場福岡聖菜亦可對到深啡靴。',februaryDouble,februaryCast,sofaBlue,sofaOctober,sofaCast,sofaAugust,augustCast,positions),
  u74_glory_1:record('近藤沙樹／森川優／渡邉葵心','2 月 8 日三人相及圖說確認同組黃黑舞台服。圖中三人的拼色面積及袖長有別，角色示範共通款。',glory),
  u74_pianist_1:record('奥本カイリ','2 月 8 日中央位。紅色貼身前幅及紅荷葉短裙，下襬外疊黑紗。',piano,['公演報道','https://www.scketto.com/news/20260208-1']),
  u74_pianist_2:record('牧戸愛茉／近藤沙樹','同場兩側位同見黑前幅、斜襬露出紅色內裙。此圖示兩側共同剪裁。',piano),
  u74_choco_1:record('田中沙友利','2 月 8 日中央位的黑白蕾絲頭飾。本人訪問亦提到這首歌的頭飾。',choco,['成員訪問','https://www.scketto.com/news/202602101'],['中央位記錄','https://ameblo.jp/hassijp2011/entry-12956085409.html']),
  u74_choco_2:record('森川優','本人服裝相可對到黑領巾、紅玫瑰及袖上的小黑結白絨球。與田中沙友利的同場雙人全身相亦見森川的白貝雷帽。另一位白帽穿著者仍待具名。',photo('森川優','Yu_Morikawa/status/2021207865931817155'),['同場雙人全身相','https://www.scketto.com/news/202602101'],choco),
  u75_pegasus_1:record('下尾みう','11 月 14 日本人相的深藍天鵝絨闊帽、金流蘇橫襟及胸針白領巾，對應全身相的藍色長褸。',photo('下尾みう','miumiu_0403/status/2121570543321375003'),pegasus,pegRoles),
  u75_pegasus_2:record('山内瑞葵','8 月 31 日及 10 月 15 日兩張後台合照均見紫領、金白肩披及銀扣。舞台相見金邊裙襬、膝褲和深靴。',photo('山内瑞葵','MizukiYamauchi/status/2094421524312977648'),photo('下尾みう','miumiu_0403/status/2110711831887274034'),pegOpening,pegRoles),
  u75_pegasus_3:record('工藤華純','本人兩次公演相均見紅滾邊金前幅、肩穗、白色闊帽及紅羽。短上衣及長白褲可對到舞台全身相。',photo('工藤華純','kasumin_akb48/status/2094415704661582016'),photo('工藤華純','kasumin_akb48/status/2121588569223676232'),pegOpening,pegRoles),
  u76_gone_1:record('近藤沙樹','本人後台相可見一側肩頭露出、另一側紅色荷葉及紅髮花。',photo('近藤沙樹','Saki_kondo0223/status/2127164197989703953')),
  u76_gone_2:record('下尾みう','本人相可見雙邊紅泡袖、黑紅胸褶，以及同色腰封。',photo('下尾みう','miumiu_0403/status/2127031551359938949')),
  u76_gone_3:record('八木愛月','本人相可見雙側露肩細褶帶及紅色側髮花。',photo('八木愛月','azuki_yagi0322/status/2127034291930730538')),
};
export const additionalLooks=new Set(['u73_resistance_2','u73_resistance_3','u73_kiseki_3','u74_pianist_2','u76_gone_3']);
