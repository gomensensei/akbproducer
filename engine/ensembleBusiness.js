import {namedSetlistSongs} from './theaterCues.js';

const yen = new Intl.NumberFormat('ja-JP');
const desk = text => ({name:'物販主任',text});
const clerk = text => ({name:'物販職員小早',text});
const sound = text => ({name:'音響師',text});
const director = text => ({name:'舞台監督阿甘',text});

const counter = {
  id:'counter-sign',title:'轉一轉塊牌',
  open({week,state}) {
    const sale=state.goods?.salesLogs?.findLast(s=>s.tick<week && s.projectId && s.title && s.unitPrice>0 && s.soldUnits>0 && ['preorder','online','onSite','clearance'].includes(s.channel));
    if (!sale) return null;
    return {key:'counter-sign-open',title:'企一次出面',background:'30-theater-lobby-marquee',
      memory:{projectId:sale.projectId,price:sale.unitPrice},
      lines:[clerk('《'+sale.title+'》，'+yen.format(sale.unitPrice)+' 円。明明寫到咁大隻，點解仲要逐個問？'),
        desk('你企出嚟，我企返你個位。依家望到幾多？'),clerk('……我個膊頭遮住咗成行字。畀我擰一擰塊牌先。')]};
  },
  follow({week,state},first) {
    const sale=state.goods.salesLogs.findLast(s=>s.projectId===first.memory.projectId && s.tick>=first.chapterWeek && s.tick<week && s.soldUnits>0 && s.unitPrice>0);
    return {key:'counter-sign-end',title:'今日邊個企出面',background:'30-theater-lobby-marquee',
      lines:[clerk(sale?.remainingUnits===0?'賣晒喇。我想將牌擰返出面，排喺尾嗰位未睇到。':sale && sale.unitPrice<first.memory.price?'後來賣過 '+yen.format(sale.unitPrice)+' 円。我喺舊價旁邊寫埋日期，兩行都睇到。':'今日我開檔先行去條隊尾。行到最尾嗰格，原來仲要再側少少。'),
        desk('我扶住，你話我知邊度停。'),clerk('就呢度。唔該。尋日你企出嚟嗰陣，我仲以為你嫌我寫得核突。')]};
  },
};

function performedSingle(ctx, first) {
  const release = first.memory;
  const title = release.title.normalize('NFKC').trim();
  const history = ctx.state.records?.liveHistory ?? [];
  const previousShows = history.filter(show => show.tick >= first.chapterWeek && show.tick < ctx.week-1 &&
    show.subtype === 'theater' && ['held','partial'].includes(show.status));
  return [...ctx.shows, ...previousShows].find(show =>
    namedSetlistSongs(show.setlist).some(song => song.normalize('NFKC').trim() === title));
}

const playback = {
  id:'playback-breath',title:'推桿留喺邊',
  launchOnly:true,
  open({releases}) {
    const release=releases.find(r=>r.id && r.title?.trim());
    if (!release) return null;
    return {key:'playback-open',title:'聽第二次',background:'33-theater-ceiling-lights',memory:{singleId:release.id,title:release.title},
      lines:[sound('《'+release.title+'》出咗。你再聽一次入第一句之前嗰下，我頭先以為係自己耳機條線擦到件衫。'),
        director('係人吸氣。到排現場版，先問唱嗰個想我哋留幾多。'),sound('等我除低耳機先。頭先我一路較大聲，你坐喺隔籬叫咗我兩次都聽唔到。')]};
  },
  follow(ctx,first) {
    const show=performedSingle(ctx,first);
    return {key:show?'playback-live':'playback-desk',title:show?'推桿上面隻手':'空住嗰格',background:'33-theater-ceiling-lights',
      lines:show?[sound('《'+show.title+'》唱返《'+first.memory.title+'》。佢吸氣嗰下，我隻手擺咗喺推桿上面，冇郁。'),
        director('我喺側台都聽到。佢唱完第一句先望過嚟，笑咗一下。'),sound('嗰下我睇唔到。好彩你見到。')]:
        [director('《'+first.memory.title+'》現場嗰格仲係空白，你支鉛筆呢？'),sound('喺度。未聽過佢企喺台上點唱，我唔想寫死。'),
        director('咁我幫你夾住張紙。下次有綵排，你過嚟側台聽一次先。')]};
  },
};

export const businessStories = [playback, counter];
