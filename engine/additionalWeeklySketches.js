const rehearsal = '01-rehearsal-rest';
const mirror = '02-choreography-review';
const dressing = '21-dressing-room-b';
const lockers = '20-dressing-room-a';
const street = '22-akihabara-exterior';
const wings = '34-theater-stage-left';
const lobby = '29-theater-lobby-portal';

// Lines alternate between the member whose condition matched and the person beside her.
export const additionalWeeklySketches = [
  {
    key:'hummed-harmony', title:'一路哼一路洗杯', background:rehearsal, theme:'practice',
    when:c=>c.practice && c.a.vocal >= 14,
    dialogue:['借你把聲用一用。你照唱主音，我想搵下面嗰句和音。','啦——咦，你做咩停咗？','我冇停。你聽到第三把聲嗰下，係隔籬個水煲滾。'],
  },
  {
    key:'one-elbow', title:'今日淨係睇手踭', background:mirror, theme:'practice', prop:'phone',
    when:c=>c.practice && c.a.dance <= 12 && c.danceChange <= 0,
    dialogue:['段片可唔可以由我隻右手開始影？影晒成個人，我又會掛住執對腳。','得。你行出咗畫面我都淨係追隻手踭。','好。影完我想自己指畀你睇，邊一拍開始縮咗。'],
  },
  {
    key:'mirror-cover', title:'掛條毛巾先', background:mirror, theme:'practice', prop:'towel-open',
    when:c=>c.practice && c.a.expression >= 13,
    dialogue:['我每次唱到「笑」字都望塊鏡。你借條毛巾畀我遮住塊面嗰格。','遮好喇。你頭先嗰次，我覺得似忍笑多啲。','係呀。句詞話要扮冇事，我想知你睇唔睇得出。'],
  },
  {
    key:'applause-gap', title:'多謝後面嗰半句', background:wings, theme:'stage', prop:'setlist',
    when:c=>c.performed && c.a.talk >= 13,
    dialogue:['頭先一落台我先諗到，「多謝」後面其實仲有半句。','而家得我一個觀眾。你講吖。','多謝你喺我仲未講完嗰陣，已經笑咗出嚟。搞到我自己都想聽埋個尾。'],
  },
  {
    key:'folded-fan', title:'膝頭上面嗰把扇', background:'18-theater-penlights', theme:'stage', prop:'uchiwa-back',
    when:c=>c.enjoyedShow,
    dialogue:['今晚有個觀眾一路將把團扇擺喺膝頭。我以為佢聽到瞓着。','後尾呢？','燈一光，佢先舉畀我睇。成把扇得兩隻字，「好聽」。我返到後台仲記得隻字咩色。'],
  },
  {
    key:'laces-bench', title:'門口綁鞋帶', background:'27-backstage-doors', theme:'rest',
    when:c=>c.delta.stamina <= -10 && c.s.stamina < 50,
    dialogue:['我行到門口先發覺兩隻腳仲着住室內鞋。今日個腦收工快過我。','坐低換啦，我幫你拎住道門。','順手幫我望多眼。我怕我換到兩隻都係左腳。'],
  },
  {
    key:'alarm-break', title:'鬧鐘響咗一次', background:dressing, theme:'rest', prop:'phone',
    when:c=>c.fullRest && c.delta.stamina > 0,
    dialogue:['休息嗰日我忘記熄鬧鐘。六點半響咗，隻手自己伸咗去攞襪。','跟住有冇瞓返？','有。我醒返嗰陣仲揸住一隻襪。另一隻留喺櫃桶瞓晏覺。'],
  },
  {
    key:'radio-lunch', title:'午飯電台', background:dressing, theme:'mood',
    when:c=>c.delta.morale <= -3,
    dialogue:['今日食飯可唔可以開住收音機？我冇乜心機接話，但又唔想間房咁靜。','好。交通消息得唔得？','得呀。有人陪我聽邊條路塞車，都幾好。'],
  },
  {
    key:'receipt-smile', title:'笑到張相矇咗', background:street, theme:'mood', prop:'phone',
    when:c=>c.delta.morale >= 3,
    dialogue:['我想影張相記住今日，影咗三張都手震。','畀我影。你企定，望過嚟。','等陣。你頭先笑到蹲低嗰張傳畀我。呢張仲似今日。'],
  },
  {
    key:'unsealed-envelope', title:'個信封仲未黐', background:lockers, theme:'trust', prop:'letter-open',
    when:c=>c.delta.loyalty < 0,
    dialogue:['意見箱收唔收冇署名嘅信㗎？','收呀。你想我幫你放入去？','唔使住。我寫到半版先知自己其實想有人覆。畀我諗下寫畀邊個先。'],
  },
  {
    key:'door-nameplate', title:'名牌甩咗隻角', background:lobby, theme:'trust',
    when:c=>c.delta.loyalty > 0,
    dialogue:['門口張成員表翹起咗。我撳返平佢先。','你自己嗰行都未撳喎。','我見到第一行就一路撳落嚟㗎嘛。喂，你幫手由最底嗰行開始。'],
  },
  {
    key:'counter-display', title:'拆一盒擺出嚟', background:'07-exhibition-wall', theme:'goods',
    when:c=>c.surplus,
    dialogue:['仲有咁多貨，點解枱面淨係擺咗個盒？我企喺客人嗰邊都估唔到入面係乜。','咁你開一盒。我企返出去，話你知睇唔睇得到。','而家呢？','睇到件貨喇。價錢牌仲喺你隻手下面。'],
  },
  {
    key:'quiet-lift', title:'搭多一層', background:lockers, category:'personality',
    when:c=>c.type.startsWith('I'),
    dialogue:['啱啱部𨋢得我一個，我練咗一句一直唔敢講嘅嘢。','講完有冇舒服啲？','有。不過我掛住講，搭返咗落地下。'],
  },
  {
    key:'shop-voice', title:'門鐘一響就識接', background:street, category:'personality',
    when:c=>c.type.startsWith('E'),
    dialogue:['叮噹。歡迎光臨！……弊，我做咩幫間舖講埋。','老闆向你鞠躬喎。','佢話歡迎我聽日再嚟。聽日換你行先，我想試吓做客。'],
  },
  {
    key:'ceiling-stars', title:'坐喺地板睇星', background:'33-theater-ceiling-lights', category:'personality',
    when:c=>c.type[1]==='N',
    dialogue:['坐喺呢度望上去，嗰幾盞燈似唔似一條金魚？','我淨係見到一隻餃子。','你一講我條魚就變咗餃子。算啦，落去食嘢。'],
  },
  {
    key:'cup-sleeve', title:'杯套反轉寫', background:dressing, category:'personality',
    when:c=>c.type[2]==='F',
    dialogue:['我想喺佢個杯套入面寫句「辛苦晒」，反轉先見到。','點解唔寫出面？','佢見到人望住會唔好意思。等佢飲完拆開嗰陣，自己見到咪得。'],
  },
  {
    key:'blind-earphones', title:'閉埋眼揀耳筒', background:lockers, category:'personality', prop:'phone',
    when:c=>c.type[2]==='T',
    dialogue:['你唔好講邊副貴。播同一段，我想聽吓自己係咪真係分得出。','左邊右邊你都揀左邊。仲試唔試？','試。左右調轉。我開始懷疑係自己隻左耳貴啲。'],
  },
  {
    key:'last-train-note', title:'銀包入面張車次表', background:street, category:'personality',
    when:c=>c.type.endsWith('J'),
    dialogue:['我抄低咗兩班車。上面嗰班食唔切宵夜，下面嗰班可以買埋飯糰。','你有冇抄第三班？我想食拉麵。','有。我喺第三班隔籬寫咗「千祈唔好畀佢見到」。'],
  },
  {
    key:'ginger-soba', title:'碗底嗰啖薑', background:street, category:'everyday', theme:'food',
    dialogue:['呢間蕎麥麵啲薑沉晒落底。頭先最後一啖湯，辣到我條頸都熱埋。','咁你做咩仲飲我嗰碗？','我見你一啖都冇攪過，想知你嗰啖有幾勁。'],
  },
  {
    key:'bakery-tongs', title:'麵包鉗嘅暗號', background:street, category:'everyday', theme:'food',
    dialogue:['你頭先對住個麵包夾空氣夾咗兩下。','個個攞起把鉗都會試下㗎啦。','我以為你叫我攞兩個。嗱，你負責食多嗰個。'],
  },
  {
    key:'oden-radish', title:'蘿蔔入唔到盒', background:street, category:'everyday', theme:'food',
    dialogue:['老闆問我要唔要切開舊蘿蔔，我話唔使，成舊食先好食。','個盒蓋而家頂到成頂帳篷咁。','所以我約你喺舖門口食。你幫我拎住個蓋，湯我分你。'],
  },
  {
    key:'ramune-marble', title:'樽口粒波', background:street, category:'everyday', theme:'food',
    dialogue:['呢支波子汽水好煩，我飲親粒波都碌返嚟塞住。','轉一轉，樽頸有兩個凹位兜住粒波。','……我飲咗咁多年，每一啖都同佢鬥快。'],
  },
  {
    key:'capsule-change', title:'扭蛋機隔籬', background:street, category:'everyday',
    dialogue:['借個一百円嚟。我差一個就扭到嗰隻瞓覺貓。','你點知下一隻係貓？','唔知。但我已經有三隻枕頭，總要有人瞓啩。'],
  },
  {
    key:'word-chain', title:'淨係可以講食物', background:rehearsal, category:'everyday',
    dialogue:['休息嗰陣玩接龍吖，淨係可以講食物。我先，咖喱飯。','飯糰。','……糰。開頭兩個字我諗咗成堂，你一句就玩完。'],
  },
  {
    key:'piano-key', title:'鋼琴上面一粒糖', background:rehearsal, category:'everyday',
    dialogue:['邊個將粒薄荷糖放喺琴鍵度？我一路彈一路等佢跌。','我放㗎。你話教我搵中央 C，我留個記號。','你食咗粒糖先。我想聽一次冇包糖紙聲嘅中央 C。'],
  },
  {
    key:'camera-timer', title:'十秒夠唔夠', background:mirror, category:'everyday', prop:'phone',
    dialogue:['開十秒自拍，你唔使跑，慢慢行過嚟就得。','咁頭先張相點解淨係影到你個背脊？','我行到一半唔記得撳咗未，又行返去睇。'],
  },
  {
    key:'zipper-thread', title:'拉鏈咬住條線', background:lockers, category:'everyday',
    dialogue:['唔好再扯，你件外套條拉鏈咬住我衫袖條線。','咁我哋而家算唔算係一套衫？','算。你行慢兩步，我隻手仲喺櫃桶入面。'],
  },
  {
    key:'fridge-thursday', title:'寫住星期四嗰盒', background:dressing, category:'everyday',
    dialogue:['雪櫃嗰盒寫住「星期四」。係星期四要食，定星期四放入去？','淺藍色嗰盒？你打開睇吓。','……一對敷眼冰墊。好彩我未開包豉油。'],
  },
  {
    key:'umbrella-choir', title:'門口有把遮識唱歌', background:lobby, category:'everyday',
    dialogue:['你聽下，邊個將電話留咗喺遮架？雨聲入面有首歌。','我部電話喺度喎。等陣，係我個鬧鐘手錶。','你將隻錶扣咗喺遮柄？','驚自己漏遮嘛。把遮記得叫我，我都算成功。'],
  },
  {
    key:'dry-stamp', title:'個圈留嚟做框', background:'30-theater-lobby-marquee', category:'everyday', prop:'theater-pass',
    dialogue:['我想喺本簿蓋個紀念印，印出嚟得個圈。','你攞住個係印仔蓋。真正嗰粒喺你左手。','好。咁呢個圈就留嚟框住個印。歪少少都叫限定版。'],
  },
];
