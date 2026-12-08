import {collectStoryWeeks,measures} from './storyWeeks.js';

const shortWeeks = [9,18,26,33,41,49];
const longWeeks = [9,22,40,88,116,148];
const title = '背面留畀你';
export const marginLabels = {
  pair:'畀兩個人合讀，互相接尾句', mic:'另錄一份個人口述', post:'寄畀本人慢慢改', keep:'原稿封好，交返作者',
};
const weeksFor = state => state.meta.maxWeeks === 52 ? shortWeeks : state.meta.maxWeeks === 156 ? longWeeks : [];
const say = (p,text) => ({...p,text});
const staff = text => ({name:'舞台監督阿甘',text});

function seed(state) {
  for (const episode of state.records.weeklyEpisodes ?? []) {
    const opening = episode.scenes?.find(s => s.key === 'lunch-note-open');
    if (!opening?.memory?.author?.id || !opening.memory.partner?.id) continue;
    return {chapterWeek:opening.chapterWeek,chapterDate:opening.chapterDate,memory:{pair:[opening.memory.author,opening.memory.partner]}};
  }
}
function windowAt(week,gates) {
  if (week > gates[0] && week <= gates[1]) return 'first';
  if (week > gates[3] && week <= gates[4]) return 'second';
}
function available(book,window,gates) {
  const from = window === 'second' ? gates[1] : book.start;
  const rows = Object.fromEntries(Object.entries(book.weeks).filter(([week])=>Number(week)>from));
  const m = measures({weeks:rows});
  return {m,options:['keep',...(m.shared>=2 ? ['pair'] : []),...(m.mic ? ['mic'] : []),...(m.space ? ['post'] : [])]};
}

export function marginBrief(state) {
  const book = state.records.marginStory;
  if (!book || book.ended || !book.pair.every(p=>state.members.allIds.includes(p.id))) return;
  const gates = weeksFor(state);
  const window = windowAt(state.meta.tick+1,gates);
  if (!window || !book.introduced || book.choices[window]) return;
  const {m,options}=available(book,window,gates);
  const nameOf = id => book.pair.find(p=>p.id===id)?.name;
  const labels = {...marginLabels};
  if (m.lastMic) labels.mic += ' · '+nameOf(m.lastMic.id)+'《'+m.lastMic.title+'》';
  if (m.lastSpace) labels.post += ' · '+nameOf((m.lastSpace.rest ?? m.lastSpace.release).id);
  return {pair:book.pair,window,deadline:gates[window==='first'?1:4],shared:m.shared,mic:m.mic,space:m.space,options,labels};
}

export function validateMarginChoice(state,choice) {
  if (choice && !marginBrief(state)?.options.includes(choice)) throw Error('飯盒稿安排已有變，請對返今週可用嘅回覆。');
}

function replyLines(choice,book) {
  const [a,b]=book.pair;
  if (choice?.kind==='pair') return [
    say(a,'我讀到「遲到」，你可唔可以唔接住笑？你一笑我就忍唔住跟你。'),
    say(b,'得。你望落張紙嗰陣我就接；你仲望住我，我就等。再嚟？'),
    say(a,'等陣，頭先第一次我想留。你忍笑嗰吓最好聽。')];
  if (choice?.kind==='mic') {
    const who=book.pair.find(p=>p.id===choice.person);
    return [say(who,'拍《'+choice.source+'》嗰次，支咪遠少少都收得到。我今日特登坐後半張凳，想試吓用自己平時把聲講。'),
      say(who,'錄好聽返，最鍾意嗰句係「等我飲啖水」。嗰句冇寫喺稿。')];
  }
  if (choice?.kind==='post') {
    const who=book.pair.find(p=>p.id===choice.person);
    return [say(who,'信封冇寫幾時交。我拆咗，攞張紙攝喺睇到一半嗰本書入面。'),
      say(who,'隔咗兩頁先諗到點改。我用鉛筆加咗個「先」字，成句突然似返我講嘢。')];
  }
  if (choice?.kind==='keep') return [say(a,'個封口黐得好實，我用熱毛巾敷咗一陣先揭得開。'),
    say(a,'打開見到仲係我本來嗰行字。今晚我想照舊讀一次，唔改住。')];
  return [staff('佢哋未交第二份，我喺夾底留咗個位。'),
    say(b,'得閒先填得唔得？我寧願個位吉住，好過寫咗人哋個名先問佢。')];
}

export function settleMarginStory(draft,state,result) {
  const week=state.meta.tick, gates=weeksFor(state), saved=state.records.marginStory;
  if (!gates.length || week>gates.at(-1) || saved?.ended || (!saved && week<gates[0])) return;
  const opening=saved ? {chapterWeek:saved.start,memory:{pair:saved.pair}} : seed(state);
  if (!opening) return;
  const book={...saved,...collectStoryWeeks(state,opening,saved,gates.at(-1),draft),choices:{...saved?.choices}};
  state.records.marginStory=book;
  const [a,b]=book.pair;
  const present=book.pair.every(p=>state.members.allIds.includes(p.id));
  if (draft.plan.marginChoice) {
    const window=windowAt(week,gates);
    const label=marginBrief(draft.state)?.labels[draft.plan.marginChoice] ?? marginLabels[draft.plan.marginChoice];
    if (present) {
      // Eligibility and the speaker come from the same pre-week receipts the player saw.
      const {m}=available(draft.state.records.marginStory,window,gates);
      const kind=draft.plan.marginChoice;
      const evidence=kind==='mic' ? m.lastMic : kind==='post' ? m.lastSpace.rest ?? m.lastSpace.release : null;
      book.choices[window]={kind,week,person:evidence?.id,source:evidence?.title,date:evidence?.date};
    }
    result.recap.push({activity:title,label,text:present ?
      '阿甘喺工作簿記低今次點交稿。' : '人員有變，原稿留喺場務室等本人領返。'});
  }
  const part=gates.indexOf(week);
  if (part<0) return;
  let heading,lines,remote=false,background='21-dressing-room-b';
  const before=book.choices.first, later=book.choices.second;
  if (!present) {
    heading='領件人嗰格'; remote=true; book.ended=true;
    lines=[staff('執櫃嗰陣搵返個飯盒蓋，張紙仲喺入面。新入嚟嗰位問可唔可以攞嚟練。'),
      {name:'服裝助理',text:'你點覆佢？'},staff('我另外畀咗張白紙佢。呢張領件人有名，我唔代人簽收。')];
  } else if (!book.introduced && part<5) {
    heading='洗唔甩嗰點豉油';book.introduced=week;
    lines=[say(b,'我換咗三個飯盒，張紙一路跟住我。琴晚洗錯埋個蓋，個「鐘」字剩返半邊。'),
      say(a,'畀我睇。呢半邊係你後加嗰筆，我寫「鐘」唔會咁大力。'),
      say(b,'咁我哋一人有半句。下次你想自己讀，定想我幫你接返個尾？'),
      say(a,'兩樣我都想過。你先咪掉咗張紙，我想聽吓夾埋究竟似邊個。')];
  } else if (part===1 || part===4) {
    const choice=part===1?before:later;
    const heads={pair:'等你望落張紙',mic:'半張凳嘅距離',post:'信封冇交稿日',keep:'用熱毛巾拆信'};
    heading=heads[choice?.kind] ?? '夾底仲有位';
    lines=replyLines(choice,book);
    if (part===4 && before) {
      const last={pair:'上次要望住對方先敢講到尾。',mic:'上次剩返一把聲，連張凳郁我都聽得出。',post:'上次等郵差嗰幾日，我哋冇追住問。',keep:'上次個封口拆過，摸落去仲有條邊。'};
      lines.push(say(a,last[before.kind]+(later?.kind===before.kind?'今次再揀一樣，我終於知嗰次係鍾意，唔係就手。':'原來同一句隔一排再交，可以有第二種讀法。')));
    }
    remote=choice?.kind!=='pair';
  } else if (part===2) {
    background='26-rehearsal-formation';heading='漏咗個逗號';
    lines=[say(b,'我將嗰句抄喺白板。有個人路過，讀得快到一句都冇停。'),
      say(a,before?.kind==='pair'?'我平時停，係因為等你接。得一個人讀，邊度知點解要等？':
        before?.kind==='post'?'信入面用鉛筆加嗰個「先」字呢？抄漏咗呀？':before?.kind==='mic'?'播返嗰份口述，你聽吓。「知道」後面有半啖氣，打字打唔到。':
        '唔好用筆幫我加逗號住。你行到門口，我講一次，你聽唔清先舉手。'),
      say(b,'原來我識背你成句，唔等於我知你想喺邊度唞。隻手借我做記號。')];
  } else if (part===3) {
    heading='夾返去邊一頁';background='20-dressing-room-a';
    const recent=available(book,'second',gates).m;
    const evidence=recent.lastMic;
    const filmed=book.pair.find(p=>p.id===evidence?.id);
    lines=[staff('清走台紙，搵到個透明套，裏面有一半係空嘅。今次畀你哋自己揀放咩入去。'),
      ...(recent.quarter?[say(b,'《'+recent.quarter.title+'》嗰晚我哋都喺台上。我想留返佢開口之前望過嚟嗰眼，紙寫得低咩？')]:
        filmed?[say(filmed,'拍完《'+evidence.title+'》我先知，攝影機停咗，我把聲仲未收返。呢次我想自己揀幾時停。')]:
        [say(a,'上次張紙我仲認得。你問我今日會唔會照舊讀，我真係要再諗。')]),
      staff(state.records.peerNotebook?.reply?.choice==='crew'?'早排有兩個人准我抄一句入拍提示，剩低嗰頁我冇掂。你哋呢張我都等你哋自己交。':
        '我留個套，唔寫交稿日期。下次執櫃，我會再問。')];
  } else {
    heading='洗乾淨個蓋';book.ended=true;
    const choice=later ?? before;
    const object={pair:'兩個人都忍唔住笑嗰段',mic:'錄到張凳郁嗰段',post:'用鉛筆加咗個字嗰頁',keep:'熱毛巾揭過嗰個信封'};
    lines=[say(b,'我今朝終於洗乾淨個蓋。洗完拎住佢企咗好耐，好似掉咗樣嘢。'),
      say(a,choice?'你留住嘅係'+object[choice.kind]+'。個盒今晚裝飯啦，我想食你上次帶嗰隻蛋。':
        '我仲識得講呀。「後台個鐘快五分鐘」——你睇，你又笑。個蓋今晚裝返飯得喇。'),
      say(b,before && later && before.kind!==later.kind?'兩份我都留咗。之前成日驚第二次會遮住第一次，原來一個盒都裝得落。':'好。你自己帶筷子，嗰次你用我個盒蓋當碟，我冇唔記得㗎。')];
  }
  const next=gates[part+1];
  const hint=book.ended?'':('下次喺第 '+next+' 週。'+([0,3].includes(part)?'週計劃可揀交稿方法；同台、個人拍攝同留空檔會開出唔同做法。':''));
  result.marginScene={key:'lunch-margin-'+part,title:heading,lines,remote,background,chapterWeek:week,chapterDate:state.meta.date,
    detail:'飯盒蓋背面 · '+a.name+'、'+b.name, journalHint:hint,ensemble:{id:'lunch-margin',title,part:part+1}};
}
