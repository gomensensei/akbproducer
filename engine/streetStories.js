import {isPlayerTheaterShow} from './storyWeeks.js';
import {namedSetlistSongs} from './theaterCues.js';

const mother = text => ({name:'阿霏',text});
const daughter = text => ({name:'阿樺',text});
const tailor = text => ({name:'改衣師傅阿黎',text});

function pianoScene(part, state, previous) {
  if (part === 0) return {
    title:'陪堂嗰張凳', detail:'琴室樓下 · 母女等過馬路',
    lines:[daughter('媽，你隻手做咩呀？紅燈都未轉喎。'),
      mother('彈緊頭先嗰句。坐喺你後面陪足咁多年堂，我隻左手識，右手一粒音都搵唔到。'),
      daughter('下次我坐你後面吖。你想學邊首？我幫你問老師攞譜。'),
      mother('等我自己揀一次先。你細個學嗰本，封面寫住你個名，我揭親都自動幫你搵功課嗰頁。')],
    hint:'之後發行嘅第一首單曲，阿霏會拎去試音。'};
  if (part === 1) {
    const disc = state.records.singleHistory?.find(row => /^v2_full_week_single_\d+$/.test(row.id) &&
      row.settledAtTick >= previous.chapterWeek && row.settledAtTick < state.meta.tick && row.title?.trim());
    if (disc) return {title:'呢隻碟係我買嘅',detail:'琴室樓下 · 落堂',
      memory:{song:disc.title},hint:'阿樺想帶阿媽聽一次現場。自訂公演排返呢首歌，佢哋會記得。',
      lines:[mother('《'+disc.title+'》。買嗰陣個店員問係咪送畀個女，我爭啲順口答係。'),
        daughter('我頭先喺門口聽，唱到嗰句你就停。隻手過唔到去？'),
        mother('過到。碟入面去到嗰度有人唞咗啖氣，我想知一部琴點樣唞氣。'),
        daughter('你頭先停嗰下，我隔住門都跟住吸咗一啖。')]};
    return {title:'雪櫃門嗰四粒音',detail:'琴室樓下 · 手機錄音',memory:{},
      lines:[mother('你聽，第一聲係雪櫃門，尾嗰三聲係我哼嘅。老師問歌名，我話仲未改。'),
        daughter('你成日煮完飯就哼呢四粒音。我以為你催我擺碗。'),
        mother('有時係。你去咗住宿舍之後冇碗要你擺，我都仲係會哼。'),
        daughter('傳畀我吖。開頭嗰下啪聲都要。')]};
  }
  const song = previous.memory?.song;
  const live = song && state.records.liveHistory?.some(show => show.tick >= previous.chapterWeek &&
    show.tick < state.meta.tick && isPlayerTheaterShow(show) && show.attendance > 0 &&
    namedSetlistSongs(show.setlist).some(t => t.normalize('NFKC').trim() === song.normalize('NFKC').trim()));
  if (live) return {title:'你都有聽到',detail:'劇場外 · 母女行去車站',memory:{ending:'live',song},
    lines:[daughter('《'+song+'》去到嗰句，你隻手一路喺我膝頭彈。彈到最後突然成隻手拎走咗。'),
      mother('碰到你條裙條拉鏈呀，凍冰冰。後尾我索性擺低對手，聽佢唱完。'),
      daughter('你擺低咗我先發現，嗰半拍我自己識等。下堂我可唔可以再去聽？'),
      mother('嚟吖。今次你坐我隔籬。嗰張陪堂凳，坐得耐好硬㗎。')]};
  if (song) return {title:'一齊甩嗰粒音',detail:'琴室樓下 · 散課後聽返錄音',memory:{ending:'lesson',song},
    lines:[daughter('你彈《'+song+'》嗰段傳咗兩次畀我。第二段一開頭有把聲話「坐埋啲」。叫邊個呀？'),
      mother('叫你呀。我自己練嗰陣成日預少半張凳。你而家得唔得閒上返去？'),
      daughter('得。頭先甩咗嗰粒音要唔要幫你補？'),
      mother('唔使補。你試吓同我一齊甩，睇吓我哋會唔會一齊笑。')]};
  return {title:'擺多隻碗',detail:'琴室樓下 · 夜晚一段留言',memory:{ending:'home'},
    lines:[daughter('我喺宿舍開雪櫃，錄咗好耐，都冇屋企嗰下聲。最後我自己扮。聽唔聽得出？'),
      mother('你扮到第三次忍唔住笑，點會聽唔出。後面有兩聲叮叮係咩？'),
      daughter('筷子敲碗。你再彈嗰四粒音，可唔可以留兩下畀我？'),
      mother('得。今個禮拜日返唔返嚟？我擺多隻碗。')]};
}

function sewingScene(part, state, previous, archive) {
  if (part === 0) return {title:'較鬆一格',detail:'改衣舖門口 · 閂閘前',
    lines:[tailor('幫我較鬆一格吖。'),daughter('你條圍裙有兩行鈕㗎喎。邊行先啱？'),
      tailor('右邊係做嘢，左邊係食飽飯。今日有個客一路講一路等，我着住右邊食晒成碗麵，都唔好意思叫佢行開少少。'),
      daughter('聽日你想幾點食？我喺門口幫你睇住，十分鐘。你要出聲叫我先知㗎。')],
    hint:'留意周邊企劃。舖頭門口之後傾起邊樣嘢，睇呢段時間實際賣出過咩。'};
  if (part === 1) {
    const sales = (state.goods?.salesLogs ?? []).filter(row => row.tick >= previous.chapterWeek && row.tick < state.meta.tick &&
      row.projectId?.startsWith('v2_full_week_photo_') && row.soldUnits > 0 && row.title);
    const cloth = sales.find(row => (row.goodsType ?? row.type) === 'apparel');
    const item = cloth ?? sales[0];
    const kind = cloth ? 'cloth' : item ? 'pocket' : 'apron';
    const memory = {kind, item:item?.title};
    if (cloth) return {title:'就咁搭住先',memory,detail:'改衣舖門口 · 阿樺比個尺寸',
      lines:[daughter('《'+item.title+'》有人訂到，問我放唔放得入佢返工個袋。佢連個袋都拎咗嚟。'),
        tailor('放得入。叫佢帶返去先，嘢未到手唔好就咁剪。你做咩一路望住個鐘？'),
        daughter('等你叫我睇門口。我再等落去，你碗麵又會發脹。'),
        tailor('阿樺，幫我睇住十分鐘吖。嗱，今次我出咗聲㗎。')]};
    if (item) return {title:'裏袋個口',memory,detail:'改衣舖門口 · 一件舊外套',
      lines:[daughter('嗰位客訂咗《'+item.title+'》，話想留返張單。佢件褸個裏袋穿咗，張單一路跣到去衫腳。'),
        tailor('摸到喇，等我拆兩針。你頭先係咪想提我食飯？'),
        daughter('我收起張凳先，等你自己話想坐。'),tailor('咪收。擺出門口，今朝有風，我想坐喺度食。')]};
    return {title:'食飯嗰粒鈕',memory,detail:'改衣舖門口 · 半碗麵',
      lines:[daughter('你今日扣左邊！我由街口望過嚟已經見到。'),
        tailor('扣錯㗎，本來想換返。行咗兩步覺得幾舒服，咪由得佢。'),
        daughter('咁我照睇住門口？'),tailor('你坐低陪我食啦。閂道閘十分鐘，又唔會有人連間舖都搵唔返。')]};
  }
  const kind = previous.memory.kind;
  const piano = archive.flatMap(e => e.scenes).find(s => s.key === 'street-piano-3');
  const endings = {
    cloth:{title:'個袋裝得落',lines:[
      daughter('上次問《'+previous.memory.item+'》嗰位，照住尺寸摺咗舊布，特登孭住個袋過嚟試。你睇，原來橫放就得！'),
      tailor('頭先佢問改袋幾多錢，我話一毫子都冇改過。佢唔肯走，話請我食碗麵。'),
      daughter('咁點答佢呀？'),tailor('我話要加隻蛋。幫我開張凳吖，我答應咗人哋趁熱食。')]},
    pocket:{title:'一號籌',lines:[
      tailor('張單還咗畀個客。我尋晚幫自己條圍裙加咗個裏袋，你摸吓有咩。'),
      daughter('一號籌？今日邊個咁早過嚟改衫？'),
      tailor('我。寫住十二點半，食飯。我接親生意都話要跟次序，自己攞咗籌，總唔好意思叫自己再等。'),
      daughter('十二點二十九分喇，一號可以坐低先。')]},
    apron:{title:'呢張凳有人坐',lines:[
      tailor('你記唔記得我條圍裙食飯嗰粒鈕？我今日拆咗落嚟。'),
      daughter('做咩將粒鈕縫喺門口張凳度？'),
      tailor('坐墊成日跣落地，用粒鈕扣住咪得。呢張凳以後留畀我。有人嚟改褲腳，要等我食完先。')]},
  };
  const {title,lines} = endings[kind];
  if (piano?.memory?.ending === 'live') lines.push(daughter('好。上次我阿媽聽完《'+piano.memory.song+'》，成晚喺我膝頭彈。下次你坐自己張凳，我帶埋佢過嚟彈畀你聽。'));
  else if (piano?.memory?.ending === 'home') lines.push(daughter('我返屋企食飯會敲兩下碗，等我媽接住哼。聽日我敲兩下鐵閘，你就知係我，唔使起身招呼。'));
  else if (piano?.memory?.ending === 'lesson') lines.push(daughter('我媽彈琴識留半張凳畀我。我聽日拎自己張摺凳過嚟，呢張你坐晒。'));
  else lines.push(daughter('咁我聽日拎自己張摺凳過嚟。你食麵嗰陣，我都想坐低。'));
  return {title,detail:'改衣舖門口 · 午飯',lines};
}

const stories = [
  {id:'street-piano',title:'陪堂嗰張凳',short:[14,28,43],long:[27,73,121],write:pianoScene},
  {id:'street-sewing',title:'食飯嗰粒鈕',short:[21,37,48],long:[45,102,151],write:sewingScene},
];

export function streetChapters(state, archive) {
  const {tick:week,maxWeeks,date} = state.meta;
  if (maxWeeks !== 52 && maxWeeks !== 156) return [];
  const scenes = [];
  for (const story of stories) {
    const weeks = maxWeeks === 52 ? story.short : story.long;
    if (week < weeks[0] || week > weeks[2]) continue;
    const previous = archive.findLast(e => e.scenes.some(s => s.ensemble?.id === story.id))
      ?.scenes.find(s => s.ensemble?.id === story.id);
    const part = previous?.ensemble.part ?? 0;
    // An older career can join in progress while there is room for all three visits.
    if (part >= weeks.length || week < weeks[part] || week > weeks[2] - 2*(2-part) ||
        (previous && week < previous.chapterWeek+2)) continue;
    const {hint,...content} = story.write(part,state,previous,archive);
    scenes.push({...content,key:story.id+'-'+(part+1),background:'22-akihabara-exterior',
      ensemble:{id:story.id,title:story.title,part:part+1},chapterWeek:week,chapterDate:date,
      journalHint:part<2 ? '第 '+Math.max(weeks[part+1],week+2)+' 週再見。'+(hint ?? '') : ''});
  }
  return scenes;
}
