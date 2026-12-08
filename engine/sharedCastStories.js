import {isPlayerTheaterShow, placedSong} from './storyWeeks.js';
import {namedSetlistSongs} from './theaterCues.js';

// Each object asks one question. In the last beat the same object can pay off
// through a pair's shared timing, one member's initiative, or a quiet rehearsal.
const motifs = [
  {
    title:'張相邊個企歪', prop:'張斜相',
    open:['你望張相。鏡框係直，地下條線都係直，點解我睇極都覺得自己企歪？','你貼住張相望緊自己隻腳。拎遠少少，你見唔見到隔籬有個人笑緊？'],
    turn:['我遮住隻腳再望，竟然順眼咗。你嗰日笑緊咩？','有人扮晒正經，隻手就一路伸過嚟，想幫我拉直條歪咗嘅頸巾。'],
    close:['我想晒多張，唔好幫我執直呀。','你望住我，我又望住你，兩個人向中間斜少少，好啱。','歪少少有咩所謂。你主動伸手嗰下先係我想留嘅。','好呀。張相貼斜少少，我哋兩個就企得直㗎喇。']
  },{
    title:'多出嗰格空白', room:'01-rehearsal-rest', prop:'張留白台本',
    open:['你睇吓我段自我介紹。我劃走咗最後嗰句，依家張紙穿咗個窿。','畀我墊隻手喺底。見到我隻手指就停，等我問你一句。'],
    turn:['我練到唔使睇張紙，但去到嗰個窿，自己會停低。','有陣時我聽到人停低，先敢講我真係想問嗰樣嘢。'],
    close:['印咗張新台本，嗰行我留返空。','好。輪到我問嗰下，你畀少少時間我吸啖氣先。','呢格畀你自己填。聽到你自己揀嗰句，我先識問落去。','未有嘢講都可以吉住先。我今日淨係想同你坐多陣。']
  },{
    title:'摺起嗰隻耳仔', room:'01-rehearsal-rest', prop:'張摺角歌詞紙',
    open:['呢張歌詞紙畀我摺到起晒毛粒。以前一唔記得個字，我就摺一下。','數落得三隻角啫。第四隻角用嚟記一樣你唱得開心嘅嘢，好唔好？'],
    turn:['我今日摺咗第四隻角。唱到中間我居然有時間諗今晚食咩。','好事嚟㗎。我成日要到唱完先發現肚餓。'],
    close:['張紙差啲跌出洗衣機。晾返乾，嗰四隻角仲喺度。','我留返呢隻角。下次一齊唱嗰陣，兩張紙拍埋就記得。','你打開最入面嗰隻角。我偷偷寫咗「畀佢唱晒先」。','俾啲風佢吹吓啦，角位自己會翹返。唔記得一個字都冇咩㗎。']
  },{
    title:'幾多步到門口', room:'27-backstage-doors', prop:'條走廊路線圖',
    open:['我畫咗張圖，由門口行到鏡前。我一緊張，就好似條走廊長咗一截。','你漏咗畫部飲水機呀。行到嗰度可以飲啖水，唔使一路趕。'],
    turn:['我今日真係停低飲水。擰返實個樽蓋，原來隻手已經冇再震。','咁我幫你喺張圖畫個樽蓋。以後行到嗰度就抖一抖。'],
    close:['我今日行返轉頭，張圖仲貼喺牆。','行啦，行到飲水機嗰格我陪你停。','你而家識自己揀邊度停，張圖張白邊可以畫埋出去。','我畀個新樽蓋你。唔一定要行到邊先有得抖。']
  },{
    title:'水樽上面個圈', room:'15-rehearsal-stretch', prop:'個水樽圈',
    open:['我用膠紙喺個樽度貼咗個圈，想記住要飲水。個圈一路滑落去，好似我飲得好快。','畫條線喺膠紙上面啦。我幫你寫個細細嘅「飲」，遠睇都見到。'],
    turn:['你個「飲」字甩咗半邊，剩返個「欠」。我每次飲都笑。','我畀你張新膠紙？定係留低半個字，大家估？'],
    close:['換咗個樽。我將嗰半個字過埋嚟。','下次埋位前我一舉個樽，你就知我叫你飲水。','我寫埋另一半，你就可以自己揀幾時同我舉杯。','有個「欠」字都好，記住你仲欠我一啖汽水。']
  },{
    title:'錄完先撳停', room:'14-livestream-host', prop:'嗰段收音',
    open:['我聽返自己介紹首歌，未講完就撳停咗。你聽唔聽得落自己把聲？','我會聽到尾。通常最好笑係講完「多謝」之後，大家跟住鬆嗰啖氣。'],
    turn:['今次我留多咗兩秒。你估後面收到咩聲？','我估係你隻手摸嚟摸去，搵唔返粒掣。畀我聽吓？'],
    close:['我冇剪走最後嗰兩秒，你聽。','兩個人一齊呼咗啖氣，連幾時收聲都一樣。','原來講完之後你有笑。你自己唱主角嗰陣，我最想留就係呢下。','嗰兩秒靜到聽到張凳響。我以前會急住填滿佢，依家又幾鍾意。']
  },{
    title:'袋底嗰粒扣', prop:'粒後備衫扣',
    open:['服裝姐姐畀我袋住粒後備扣。我驚跌，成日摸住個袋。','你愈摸我愈驚你整跌。借條線穿住粒扣，綁喺拉鏈度好唔好？'],
    turn:['綁咗粒扣落去，我行兩步就聽住佢敲兩下。','我頭先唔使望都知你過嚟，就係聽到呢兩下。'],
    close:['我將粒扣交返畀服裝姐姐喇。袋口突然靜晒。','以後我聽你腳步。你行快半步我都認得。','唔使靠粒扣提醒自己。你揀好幾時行，我跟住出門口。','不如搵個貝殼掛上去呀。我幾掛住你行過嗰陣有啲聲。']
  },{
    title:'燈著之前', room:'14-livestream-host', prop:'燈邊嗰點紅光',
    open:['對住鏡頭我成日望咗隔籬盞紅燈。個視線爭一吋都好似同人錯過咗。','你試吓當鏡頭後面坐住一個熟人。你第一句想同佢講咩？'],
    turn:['我諗到喇。「你今日有冇食晏？」一諗到呢句，我就望得準。','有人咁問我，我會真係答，仲會講埋食咗咩餸。'],
    close:['燈熄咗，我仲對住個鏡頭笑咗一下。','我喺後面做晒口形答你，一陣食晏我話你知估啱未。','你自己揀嗰句好。隔住個鏡頭都似有人留咗張凳畀我。','收機之後我都想答你。今日食咗飯糰，仲有一個畀你。']
  },{
    title:'膠紙甩起嗰頭', room:'20-dressing-room-a', prop:'卷紙膠帶',
    open:['呢卷膠紙我搵咗成分鐘都搵唔到個頭。手震嗰陣特別搣唔開。','等我摺個細三角畀你。你想用之前摸到個角，就可以一手拉開。'],
    turn:['我見到第二卷都多咗個角。唔係你摺㗎？','我淨係摺咗你嗰卷。可能有人用完，順手留返畀下一個。'],
    close:['最後一截喇。我想摺得靚啲。','一人捏住一邊吖，今次留個心形畀下一個。','你自己摺嗰個靚好多。你教我，等我下一卷自己整。','唔緊要㗎，有個角凸出嚟就已經係有人諗過你。']
  },{
    title:'慢一格先影', room:'26-rehearsal-formation', prop:'嗰格空鏡',
    open:['我拎部機想影大家埋位，舉高嗰刻佢哋已經散晒，淨係影到一排空凳。','咪刪住。你睇第二張凳，有人留咗支筆，話畀你知頭先真係有人喺度。'],
    turn:['再望返嗰張相，我記得邊個坐邊。最左邊嗰張凳仲係斜嘅。','我之前望相淨係望個樣。你咁講，我先留意到有人走嗰陣推咗張凳入去。'],
    close:['我想喺空凳嗰張相下面寫個日期。','寫埋我哋個名吖。我哋一齊望到嘅同一排凳，記得嘅嘢都唔同。','張相畀你揀個名。你一個人影嗰陣見到啲我見唔到嘅嘢。','日期寫細少少吖。我想留返個位，下次影到啲人再貼一張。']
  },{
    title:'最後嗰啖湯', prop:'隻暖水杯',
    open:['我用暖水杯裝湯，成日留起最後一啖。留到收工就凍晒。','你幾時先覺得真係收工？我係除咗鞋嗰刻。'],
    turn:['我試過換完鞋就飲。都仲係暖㗎。以前掛住對第二日張時間表。','咁下次我見你除鞋，就問你借啖湯飲。等你唔好又留到聽日。'],
    close:['今日留咗兩啖。你坐低先啦。','你唔使用口叫，我見你拎起隻杯已經知到收工。','你話飲得我先飲。今日幾時收工，由你話事。','暖嘅。估唔到最啱飲嗰陣，原來係兩個人都唔趕住走。']
  },{
    title:'鞋墊下面張紙', prop:'張鞋碼紙',
    open:['我將左右鞋碼寫咗喺鞋墊底。今朝緊張到以為自己著錯鞋。','兩隻腳本身可以唔同大㗎。痛就同服裝姐姐講，唔使夾硬襯成一對。'],
    turn:['我同佢講咗右腳趾有啲迫。換咗墊，轉身舒服到自己都笑。','原來你之前每次行到呢度就停，係想隻腳趾抖吓。'],
    close:['我將個啱嘅碼寫返低。你睇，右邊多咗半碼。','下次一齊轉，我聽你腳尖嗰下就知你舒服唔舒服。','以後有人問你邊度唔舒服，你第一個答吖。我會聽。','張細紙留喺鞋入面，聽日著鞋唔使由頭估過。']
  },
  {
    title:'冇寫名嗰支筆', room:'08-producer-meeting', prop:'支甩色原子筆',
    open:['呢支筆喺我袋入面幾日喇。支支筆都有名貼，偏偏佢剩返撻膠。','試寫吓。啲字愈寫愈幼，我可能認得邊個鍾意用到冇墨先肯換。'],
    turn:['我填咗半頁先出得返墨。見到第一個出得齊嘅字，竟然幾開心。','我以前都係咁。新筆太滑，反而寫唔返平時個字。'],
    close:['我買咗支芯。筆身留返原本嗰支。','新墨第一頁一人寫半句呀，試下睇唔睇得出喺邊度交手。','今次等你寫埋個尾先，我唔喺中間幫你補筆。','仲有個位可以貼名。索性寫「借用」，邊個袋住都啱。']
  },{
    title:'張飛夾住嗰頁', room:'30-theater-lobby-marquee', prop:'張車飛書籤',
    open:['我用車飛做書籤。揭到嗰頁，未記返個故事，反而記得嗰日搭尾班車好攰。','畀我睇吓係邊行先。我幫你讀一句，你聽吓想唔想睇落去。'],
    turn:['尋晚我返去終於睇埋嗰頁。原來我一直想記住嘅係隔籬頁嗰句。','咁你張飛應該夾過少少。慢一頁都唔緊要。'],
    close:['我嗰張飛甩色喇。摸落去仲有車閘嗰個窿。','夾喺中間啦。你由前一頁讀過嚟，我由後一頁讀返去。','你揀邊一行先唸畀我聽，我放工想起，返去會自己再揭。','唔使記得站名。有張薄薄嘅嘢夾喺度，就識得返嚟。']
  },{
    title:'杯邊嗰點紅', prop:'隻白瓷杯',
    open:['我搽完唇膏飲水，隻杯留咗個好細嘅印。原來我成日淨係用一邊個嘴笑。','你望住我笑多次吖。係，左邊嘴角快少少。不過你仲未笑開，對眼已經瞇咗喇。'],
    turn:['我試過照鏡兩邊一齊笑，好核突。望多兩眼真係笑咗，反而又側返埋一邊。','你平時笑嗰陣會吸一吸鼻，我每次都係聽到先擰轉頭。'],
    close:['今朝我又喺隻杯邊見到嗰點紅。','下次聽到我笑，你擰過嚟睇，我估兩個會向埋同一邊。','你想笑嗰下就笑，唔使等人嗌開機。我識得聽。','洗杯嗰陣我幫你留意過，個印一沖就冇，你個笑我仲記得。']
  },{
    title:'喺門口等多陣', room:'27-backstage-doors', prop:'門邊嗰張矮凳',
    open:['我每次到得早都唔敢敲門，坐喺呢張凳聽入面有冇聲。','我經過見到你，仲以為你坐咗喺自己最鍾意個位度。張凳有咁好坐？'],
    turn:['今日我試吓到咗就敲門。入面有人應我「等多陣」，我反而鬆咗啖氣。','嗰個係我。我喺度拉拉鏈，差兩吋先拉得埋。好彩你敲得唔急。'],
    close:['我今日又喺門口坐咗一陣，真係覺得張凳幾好坐。','你敲兩下我就知係你。聽到我應你，坐多陣先入都得。','你想入就敲，你想坐就坐。我而家識分你等緊人定係想抖。','我順手攞多張過嚟。邊個話到得早就要趕住入呀？']
  },{
    title:'畫歪嗰粒星', room:'01-rehearsal-rest', prop:'張畫咗星嘅便條',
    open:['我每次練完都畫粒星，畫得好醜。今日五隻角變咗四隻。','咁你得閒嗰陣畫埋第五隻先。留返個角，當今日仲有樣嘢可以慢慢嚟。'],
    turn:['我刻意留返嗰隻角。夜晚食完飯先畫，竟然真係記得今晚想練嗰句。','你畫第五隻角嗰陣，有冇諗過有一晚可以咩都唔加？'],
    close:['今日我留返四隻角。睇落似窗邊盞燈。','我喺隔籬畫埋我嗰盞。兩個燈一齊著，幾好睇。','你話畫夠就夠。張紙仲有咁多位，我想聽你點揀。','今晚就由得佢啦。好少見到一粒睇落唔使趕嘅星。']
  },{
    title:'一長一短嗰對襪', prop:'對有記號嘅襪',
    open:['我拎錯咗一對唔同長嘅襪返嚟。平時入袋向住同一邊捲，點解都會錯？','今次由襪尖捲起，襪口露少少邊。咁你一伸手就摸得出。'],
    turn:['今朝我閉埋眼都揀得啱。原來手指記嘢快過我。','唔怪得你練到唔使照鏡先反而記得晒。手同腳都要自己試過。'],
    close:['我喺袋口留低半截襪邊，一摸，今日要搵嘅嘢齊晒。','我行先呀，你跟住摸。下次輪到你喺前面嗰陣我仲認得。','留返畀你揀，唔幫你執埋。你親手摸過先記得住。','左右差少少都可以著啦。呢對留嚟放假嗰日行街。']
  },
];

// A previous credit enters through the physical detail at hand. Both slots
// have their own transition, so the listener can bring a different history.
const handoffs=[
  ['有人順手幫我影咗張相。我一路想搵個人幫我睇。','我先發現，望住張相搵自己，比望住人辛苦好多。'],
  ['我都喺稿度劃走咗一句。張紙薄到好似會穿。','我講完見人哋仲望住我，先知原來可以唔照稿繼續講。'],
  ['我返屋企第一樣嘢就係攤開張歌詞紙。啲角卷晒上嚟。','我先知張紙最殘嗰行，原來就係自己最想唱好嗰行。'],
  ['我早咗成個字到，喺走廊行來行去。行到連有幾多盞燈都記得。','我都喺走廊兜咗一轉先入去。行慢少少，隻手冇咁凍。'],
  ['我對住部飲水機先醒起，成日都冇打開過個樽。','我怕漏水，用膠紙黐到個樽口實晒，結果自己都開唔到。'],
  ['我收工前錄咗幾句畀自己，搭車攞出嚟聽，差啲冇勇氣撳落去。','我本來都怕聽返。點知撳錯咗，嗰條聲帶一路播到收尾。'],
  ['我一路捽住袋底，有粒圓圓哋嘅嘢，摸住反而定啲。','我都係靠摸到袋入面有樣熟手嘅嘢，先冇一路揸實隻拳頭。'],
  ['我望住一個位講咗好耐。換個角度望，先知自己個視線歪咗。','我都試過淨係望住盞燈。諗起佢後面坐住個人，個樣先鬆返。'],
  ['收工幫手執枱，我見到卷膠紙黐到搵唔到個頭，搣到指甲都痛。','我都幫手封過箱。有人幫我摺開個角，隻手細細力都拉得開。'],
  ['我執好嘢先諗起影相。啲人走晒，啲凳仲喺度。','人哋走咗之後，我至見到張凳擺嘅方向，同頭先坐嗰個人好似。'],
  ['我攞住個杯收工，行到門口先發現成杯都未飲。','我都係用個杯暖手暖咗好耐。到肯坐低飲一啖，先覺得完咗。'],
  ['我忍住隻腳痛到收工，除鞋嗰下先敢同人講。','我都試過怕阻住大家，想等完咗先講隻鞋唔啱。依家我會叫人聽我講埋先。'],
  ['我執嘢時多咗支筆。想搵失主，筆桿上面得撻膠漬。','我借過支咁嘅筆，人哋交返畀我嗰陣話，最鍾意佢寫得幼。'],
  ['我趕住上車，順手將張飛攝咗入本書。','我都係到車上先有空睇兩頁書。記住未睇完嗰行，聽日就有樣嘢等住自己。'],
  ['收工我去洗杯，見到杯邊有個歪歪哋嘅唇印。我忍唔住照多次鏡。','我望返自己個樣，第一眼淨係見到自己笑歪咗。睇多一陣，先發現對眼都會笑。'],
  ['我早咗到，喺門外面聽住把聲，一直諗幾時先敲好。','我都坐過門口張凳。坐得耐，反而分得出邊個喺入面行緊。'],
  ['我返到屋企喺簿仔度畫咗一筆，想記住嗰日。','我都有記低。冇寫做得好唔好，淨係想留個記號，話畀自己知有去到。'],
  ['我朝早趕住出門，伸手執對襪就走，除鞋先發現一長一短。','我都試過摸黑執襪。後尾我媽教咗我一招。'],
];

// When a memory has already introduced the object, pick up the conversation
// there instead of having the lead describe how they found it a second time.
const openingQuestions=[
  '你幫我睇吓，係我企歪咗，定係後面個框歪？','我將劃走嗰行留返空，你估到我想講咩嗎？',
  '你估唔估到，點解得呢隻角仲係平嘅？','呢張係我畫嘅路線，你睇吓有冇漏咗嘢？',
  '所以我貼咗個圈提醒自己。尋日明明唔係貼咁低㗎。','你肯唔肯陪我聽到最尾？',
  '原來係服裝姐姐畀我嘅後備扣。就咁袋住，你話會唔會跌？','你望住我吖。我而家望緊你，定係望緊盞燈？',
  '嗱，又黐住咗。你平時點搵個頭？','你睇，呢張仲留唔留好？',
  '你通常去到邊一刻先捨得坐低飲？','你有冇試過，淨係一隻腳會痛？',
  '你幫我試兩筆。你認唔認得係邊個慣用嗰款？','翻開書先記得嗰程車。你幫我睇吓我睇到邊？',
  '我真係淨係用一邊個嘴笑㗎？你幫我望吓。','你喺出面等嗰陣，會想有人開門叫你，定等你自己敲？',
  '想畫粒星，畫下畫下少咗隻角。你會唔會留低佢？','你笑啦。我明明係一對對捲埋先收，究竟邊度出錯？'
];

// Only borrow an idea the incoming lead actually heard. The previous partner
// is recalled in past tense; they need not be on today's roster or in the room.
const techniques=new Map([
  ['對有記號嘅襪',['edge',/反過嚟捲|露少少邊|袋口留低半截襪邊/,'講起對長短襪，露截襪邊出嚟，手指一摸就識揀。']],
  ['卷紙膠帶',['edge',/摺個細三角|第二卷都多咗個角|有個角凸出嚟/,'講起卷膠紙。摺起個角，手指就有個位捉。']],
  ['張摺角歌詞紙',['edge',/一唔記得個字，我就摺一下|摺咗第四隻角/,'傾過張歌詞紙。一行歌詞記唔實，摺個角，返去就搵得返。']],
  ['支甩色原子筆',['trace',/試寫吓|填咗半頁先出得返墨|我買咗支芯/,'望住支甩咗名貼嘅筆，淨係睇筆桿估唔到，要落一筆先睇到佢啲墨。']],
  ['個水樽圈',['trace',/細細嘅「飲」|剩返個「欠」|半個字過埋嚟/,'講過喺水樽留個細字。唔使寫成句，一眼就諗返起想做咩。']],
  ['張畫咗星嘅便條',['trace',/今日五隻角變咗四隻|刻意留返嗰隻角|今日我留返四隻角/,'講起嗰粒得四隻角嘅星。畫到一半停手，張紙就會幫你記住等陣想做咩。']],
]);
const transfers={
  '張車飛書籤':{
    edge:[['我將張車飛打橫夾喺睇到嗰行，特登凸少少出嚟。你閂埋眼，摸唔摸到我頭先睇到邊？','摸到。不過你個角指住上一行個句號。借我擰轉張飛，用有窿嗰邊指住下一行。聽晚摸到個窿，揭開就由佢指住嗰行讀落去。'],
      ['我尋晚熄咗燈先記得未放書籤。一摸到張飛個窿，我真係搵返嗰行。','原來你最掛住嘅係嗰行第一個字。我以為你會想讀返上一句添。'],
      ['張飛啲字甩晒色，留喺書邊嗰截仲喺度。','你攞住有窿嗰邊揭開，我由第一個字讀畀你聽。']],
    trace:[['我張車飛背面仲有位，寫低我啱啱讀到嗰個字好唔好？我成日揭返啱嗰頁，但唔記得自己讀到邊。','等陣，嗰頁有三個「等」字喎。等我加埋前面個「我」字。我跟住「我等」讀落去。係咪呢句？'],
      ['你寫低嗰個「我」字真係救咗我。我尋晚一搵就搵返「我等」嗰行。','我仲記得後面係「你」。我喺車上理應落車喇，都忍唔住想睇埋佢到底等唔等到。'],
      ['張飛上面個站名淺到睇唔清，你加嗰個「我」字反而仲好黑。','咁就好。下次搭車望到「我等」，你連我讀嗰句把聲都會諗返起。']]
  },
  '張留白台本':{
    edge:[['我喺台本要抖氣嗰行，將隔籬頁摺起少少。你睇住我對眼，我唔望稿都摸到。','你摸到嗰陣隻手停咗。我就等你隻手放低先問下一句，好唔好？']],
    trace:[['我段自我介紹寫剩最後一句。索性畀我留個「咦」字喺空格，你睇唔睇得出我想問你？','睇得出。我喺下面寫個問號，你讀到尾一停，我就知到我接。']]
  },
  '張摺角歌詞紙':{
    edge:[['呢張歌詞紙一面有個摺角。我想成段唱晒先睜開眼，摸到個角就知仲有一句。','我幫你反摺尾嗰頁。軟嗰個角係你未唱完，硬嗰個角先係我可以接落去。']],
    trace:[['嗰行歌詞我成日漏一個字。我淨係喺紙角寫個開頭，想試吓咁就記得返未。','你寫咗個「回」，但你成日漏嘅係後面個「來」。我幫你加半個字，剩嗰半你唱埋。']]
  },
  '張斜相':{
    edge:[['我將相角夾喺呢度，摸落個框分明係直㗎。點解我一望自己就覺得歪？','借隻手我。我用你隻手遮住個直角，你再望。你係向住隔籬個人傾過去，個膊先斜㗎。']],
    trace:[['我想記低影相嗰刻望緊邊度，喺相套畫咗點墨。遮住我對鞋，你仲估唔估到？','你畫咗喺自己隻腳隔籬。我喺隔籬件衫條領再點一下，你睇，連埋嗰兩點就知你向住邊個笑。']]
  },
  '隻暖水杯':{
    edge:[['暖水杯個袋我成日拉實晒，忙起上嚟以為自己已經飲咗。我想喺拉鏈留截繩畀自己摸。','你飲完先將截繩攝返入去。收工摸到仲凸出嚟，就坐低飲，我陪你。']],
    trace:[['我成日留低最後嗰啖湯留到凍。我喺杯套張紙上面寫個「暖」，見到就記得襯暖飲。','畀我喺下面加個「兩」。你想有人陪嗰日，留兩啖，見到我就倒落杯蓋度。']]
  },
  '嗰段收音':{
    edge:[['我將錄音掣隔籬個套翹起一截。摸住個角，我就唔使一路望住個鐘等幾時講完。','你可以摸住唔撳住。等我聽到你真係唞咗啖氣，我輕輕拍你手背先停。']],
    trace:[['我寫低自己錄完嗰句最尾個字，想聽返個尾音究竟係咪細到冇咗。','張紙畀我遮一遮。如果我淨係聽聲都寫得返嗰個字，你就唔使迫自己講到咁大聲。']]
  }
};
function findTransfer(history,lead,partner,motif,threadId,week){
  const entries=transfers[motif.prop];
  if(!entries) return;
  for(let i=history.length-1;i>=0;i--){
    const scene=history[i],m=scene.memory?.sharedCast;
    if(!m || scene.chapterWeek>=week || scene.ensemble?.id===threadId || m.prop===motif.prop) continue;
    const technique=techniques.get(m.prop);
    if(!technique || !entries[technique[0]]) continue;
    if(!scene.lines.some(l=>l.id===lead) || scene.lines.some(l=>l.id===partner) || !scene.lines.some(l=>technique[1].test(l.text))) continue;
    const other=scene.lines.find(l=>l.id && l.id!==lead);
    if(other) return {kind:technique[0],source:m.prop,sourceWeek:scene.chapterWeek,otherName:other.name};
  }
}

const personal = (state, id) => {
  const p = state.members.byId[id]?.profile;
  return p && state.members.allIds.includes(id) ? {id, name:p.name_zh_hk || p.name_ja} : null;
};
const weeklyTick = (row,key,week) => Number.isInteger(row[key]) && row[key] >= 0 && row[key] < week;
const quote = title => '《'+title+'》';

function evidence(state, pair, track, week) {
  const events=[];
  for (const release of state.records.singleHistory ?? []) {
    if (!/^v2_full_week_single_\d+$/.test(release.id) || !weeklyTick(release,'settledAtTick',week)) continue;
    const cast=pair.filter(id=>release.senbatsuIds?.includes(id));
    if (cast.length) events.push({axis:'selection', tick:release.settledAtTick, title:release.title,cast,center:release.centerId});
  }
  for (const show of state.records.liveHistory ?? []) {
    if (!isPlayerTheaterShow(show) || !weeklyTick(show,'tick',week)) continue;
    for(const role of show.songParts ?? []) {
      if(!role.performed || !pair.includes(role.lead) || !role.pair?.every(id=>show.performerIds?.includes(id))) continue;
      const pupil=role.pair.find(id=>id!==role.lead);
      if(!pupil || pair.includes(pupil)) continue;
      events.push({axis:'coach',tick:show.tick,title:role.title,leader:role.lead,pupil,cast:[role.lead]});
    }
    if(!pair.every(id=>show.performerIds?.includes(id))) continue;
    const roles=(show.songParts ?? []).find(p=>p.performed && pair.every(id=>p.pair?.includes(id)));
    const songs=namedSetlistSongs(show.setlist);
    const title=roles?.title || (songs.includes(track)?track:songs.at(-1));
    const rows=Array.isArray(show.setlist)?show.setlist:String(show.setlist || '').split(/\r?\n/).filter(s=>s.trim());
    events.push({axis:'stage', tick:show.tick,title, placement:title?placedSong(rows,title):null,
      leader:roles?.lead, duet:Boolean(roles?.duet),cast:pair});
  }
  for (const job of state.records.jobHistory ?? []) {
    if (!job.eventId?.startsWith('v2_full_week_content_') || job.status!=='completed' ||
        !weeklyTick(job,'tick',week) || job.participantCount!==1) continue;
    const id=job.memberIds?.[0];
    if(pair.includes(id)) events.push({axis:'work', tick:job.tick, title:job.title,cast:[id]});
  }
  return events.sort((a,b)=>a.tick-b.tick);
}

function receiptLine(e,pair,events,state) {
  const speaker=e.leader || (e.cast.includes(e.center)?e.center:e.cast[0]);
  const earlier=events.filter(p=>p.tick<e.tick && p.axis===e.axis && p.cast.includes(speaker));
  const previousLeader=events.findLast(p=>p.tick<e.tick && p.axis==='stage' && p.leader)?.leader;
  let text;
  if(e.axis==='selection'){
    const disc=quote(e.title);
    text=e.cast.length===2?'拆'+disc+'嗰晚，我指住你個名，你又偏偏指住我嗰個。':
      disc+'個封套我特登攞到你跟前先拆。我自己有份影，你畀我睇吓你第一眼會望邊度。';
    if(e.center===speaker) text+='我個位明明喺中間，第一眼都係周圍搵你。';
  }else if(e.axis==='coach'){
    const p=state.members.byId[e.pupil]?.profile;
    const pupil=p?.name_zh_hk || p?.name_ja || '個拍檔';
    text='帶'+pupil+'排'+quote(e.title)+'副歌嗰陣，我以為要一路數畀佢聽。停咗口，先聽到佢已經跟到。';
  }else if(e.axis==='work'){
    if(earlier.length) text='今次自己一個錄'+quote(e.title)+'，我記得上次嗰張吉凳。今次我慢慢講晒成句先望過去，終於唔使搵人幫我接。';
    else text='自己一個錄'+quote(e.title)+'嗰日，我差啲對住張吉凳問「到你喇？」。講咗半句，收唔返，索性講埋自己個答案。';
  }else{
    const when={opening:'一開場',middle:'正場中段',encore:'到安可'}[e.placement];
    const song=e.title?quote(e.title):'嗰段';
    text=e.leader?'排'+song+'副歌係我帶拍。我一舉手你就望返我，'+(e.duet?'到台上兩把聲一齊入，忽然覺得自己隻手可以放低。':'我先知你真係等緊我。'):
      e.duet?'唱'+song+'嗰陣，我特登留低半啖氣，等你把聲一齊收。':
      when?when+'聽到'+song+'個頭嗰下，我冇再喺側台搵你。我知你都已經上咗台。':
      '嗰晚兩個都有份上台。謝幕先至企到夠近，聽到你把聲原來已經有啲沙。';
    if(e.leader && previousLeader) text=(previousLeader===e.leader?'又輪到我帶拍，今次我放慢半拍等你先。':'上次我係跟你嗰個，今次交換，輪到我帶。')+text;
    if(when && (e.duet || e.leader)) text+=when+'嗰一下，我記到依家。';
  }
  return {...pair.find(p=>p.id===speaker),text};
}

const eventKey=(e,id)=>[e.axis,e.tick,e.title,id].join('/');
function motifNumber(id,partnerId,cycle,history,seed,axis){
  const value=[...String(id)].reduce((n,ch)=>n*31+ch.codePointAt(0),0);
  const start=(value+cycle*5)%motifs.length;
  const used=new Map(), owned=new Set();
  for(const scene of history){
    const m=scene.memory?.sharedCast;
    if(!m) continue;
    used.set(m.motifIndex,scene.chapterWeek);
    if([m.leadId,m.partnerId].some(member=>member===id || member===partnerId)) owned.add(m.motifIndex);
  }
  const affinity={selection:[0,9,14],stage:[2,3,6,11],coach:[1,3,8],work:[1,5,7,12]}[axis] ?? [];
  return Array.from({length:motifs.length},(_,i)=>(i+start)%motifs.length)
    .filter(i=>((i*7+(seed>>>0))%motifs.length)<Math.ceil(motifs.length/2))
    .sort((a,b)=>Number(owned.has(a))-Number(owned.has(b)) || Number(affinity.includes(b))-Number(affinity.includes(a)) || (used.get(a) ?? -1)-(used.get(b) ?? -1))[0];
}

export function modularCastScene(state,archive,draft,leadId,partnerId,context={}) {
  const pair=[leadId,partnerId].map(id=>personal(state,id));
  if(leadId===partnerId || pair.some(p=>!p?.name)) return null;
  const week=state.meta.tick;
  const threadId=context.threadId || 'cast-story-'+leadId;
  const history=context.history ?? archive.flatMap(e=>e.scenes ?? []).filter(s=>s.memory?.sharedCast);
  const previous=context.previous ?? history.findLast(s=>s.ensemble?.id===threadId);
  if(previous?.chapterWeek===week || previous?.memory?.ended) return null;
  const part=context.part ?? (previous?.ensemble?.part ?? 0)+1;
  const ended=context.ended ?? part===3;
  const stored=previous?.memory?.sharedCast;
  const receipts=evidence(state,[leadId,partnerId],stored?.track,week);
  const motifIndex=stored?.motifIndex ?? context.motifIndex ?? motifNumber(leadId,partnerId,context.cycle ?? 0,history,state.meta.seed,receipts.at(-1)?.axis);
  const motif=motifs[motifIndex%motifs.length];
  // Selection, individual work and stage credits belong to members, so changing
  // the cast picks up the new member's own history without transferring another's.
  const fresh=receipts.filter(e=>e.tick >= (previous?.chapterWeek ?? Math.max(0,week-4)));
  const together=receipts.filter(e=>e.cast.length===2).length;
  const alone=Object.fromEntries(pair.map(p=>[p.id,receipts.filter(e=>e.cast.length===1 && e.cast[0]===p.id).length]));
  const chosen=[];
  for(const event of fresh.toReversed()){
    if(!chosen.some(e=>e.axis===event.axis)) chosen.push(event);
    if(chosen.length===2) break;
  }
  const lines=[];
  const say=(index,text)=>lines.push({...pair[index],text});
  const latest=receipts.at(-1);
  const sharedEnding=together>0 && (together>=2 || latest?.cast.length===2);
  const initiative=alone[leadId]+alone[partnerId];
  const route=sharedEnding?'together':initiative?'initiative':'quiet';
  const creditFor=id=>receipts.findLast(e=>e.cast.includes(id) && (e.cast.length===1 || e.leader===id));
  // The partner who earned a solo booking or led a third performer can bring
  // that experience into a new pair, even when its current scene is quiet.
  const voiceFor=(person,index)=>{
    const e=creditFor(person.id);
    if(!e || chosen.includes(e) || stored?.recalled?.includes(eventKey(e,person.id))) return '';
    const name=quote(e.title);
    let source;
    if(e.axis==='coach' || e.leader===person.id){
      const p=state.members.byId[e.pupil]?.profile;
      source='上次帶'+(e.pupil?(p?.name_zh_hk || p?.name_ja || '個拍檔'):'你')+'排'+name;
    }else if(e.axis==='work') source='自己錄'+name;
    else source='拆'+name;
    return source+'嗰日，'+handoffs[motifIndex%motifs.length][index];
  };
  const recalled=[...(stored?.recalled ?? [])];
  function withMemory(index,text) {
    const intro=voiceFor(pair[index],index);
    if(intro) recalled.push(eventKey(creditFor(pair[index].id),pair[index].id));
    say(index,intro+(intro && part===1 && index===0 ? openingQuestions[motifIndex%motifs.length] : text));
  }
  const transfer=stored?.transfer ?? (part===1 && !creditFor(leadId) && !creditFor(partnerId)
    ? findTransfer(history,leadId,partnerId,motif,threadId,week) : undefined);
  const transferAct=transfer && route==='quiet' ? transfers[motif.prop]?.[transfer.kind]?.[part-1] : null;
  if(part===1 && transferAct){
    const source=techniques.get(transfer.source);
    say(0,'上次我同'+transfer.otherName+source[2]+transferAct[0]);
    say(1,transferAct[1]);
  }else if(part===1){
    withMemory(0,motif.open[0]);withMemory(1,motif.open[1]);
  }else if(!ended){
    withMemory(0,(transferAct ?? motif.turn)[0]);withMemory(1,(transferAct ?? motif.turn)[1]);
  }else withMemory(0,transferAct?.[0] ?? motif.close[0]);
  for(const event of chosen.toReversed()) {
    const spoken=receiptLine(event,pair,receipts,state);
    lines.push(spoken);
    const other=spoken.id===leadId?1:0;
    if(event===chosen[0]){
      if(event.axis==='work') say(other,receipts.some(e=>e.axis==='work' && e.cast.includes(spoken.id) && e.tick<event.tick)?'你今次講完冇即刻望住我。我頭先想幫你接，差啲遮住你個尾字。再講一次，我等你講晒。':'嗰半句你而家可唔可以講返畀我聽？今次張凳有人坐，我唔會搶住答。');
      if(event.axis==='coach') say(other,'原來你都試過忍唔住數快兩拍。今次可唔可以等我問你先教？我想試一次自己搵到。');
      if(event.axis==='stage' && event.leader) say(other,'你數嗰下我記得。下次可唔可以輪到我畀你第一拍？');
      if(event.axis==='selection' && event.cast.length===1) say(other,'你自己有份影，望嘅梗係唔同。今次我講我見到嗰樣先，你忍住唔好開估。');
    }
  }
  if(ended){
    const ending=transferAct?.[1] ?? motif.close[{together:1,initiative:2,quiet:3}[route]];
    if(route==='initiative' && alone[partnerId]>alone[leadId]){
      // Let the other member offer the space when the usual listener earned it.
      say(0,ending);
      withMemory(1,'好。我自己揀，揀好我第一個畀你睇。');
    }else withMemory(1,ending);
  }
  const track=fresh.findLast(e=>e.title && (e.axis==='stage' || e.axis==='selection'))?.title ?? stored?.track;
  const memory={leadId,partnerId,motifIndex,prop:motif.prop,track,together,alone,route,recalled,transfer,receipts:chosen};
  return {key:threadId+'-'+part,title:motif.title,detail:pair.map(p=>p.name).join(' × '),
    chapterWeek:week,chapterDate:state.meta.date,background:motif.room ?? '21-dressing-room-b',lines,
    memory:{pair,ended,sharedCast:memory},ensemble:{id:threadId,title:pair[0].name+' · '+motif.title,part},
    journalHint:!ended && context.nextWeek?'第 '+context.nextWeek+' 週再見。':''};
}
