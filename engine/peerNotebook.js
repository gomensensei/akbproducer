import {collectStoryWeeks,measures} from './storyWeeks.js';

// The book belongs to the two classmates from the opening. A week can contain
// both a shared stage and time off. Keep the receipts even after liveHistory rolls over.
export const notebookReplies = {
  private: '留喺兩個人本簿，唔影印',
  voice: '另錄收機後想講嗰句，原聲唔外借',
  crew: '畀場務抄低入拍嗰句，原聲留畀兩個人',
};

function participants(state) {
  if (state.meta.maxWeeks !== 156 || state.meta.tick < 50 || state.meta.tick > 76) return;
  const chapters = (state.records.weeklyEpisodes ?? []).flatMap(e => e.scenes ?? [])
    .filter(s => s.ensemble?.id === 'center-peers');
  if (chapters.some(s => s.memory?.ended || s.key === 'center-peers-3')) return;
  const opening = chapters.find(s => s.key === 'center-peers-2');
  if (opening?.memory?.pair?.length === 2 && opening.memory.pair.every(p => state.members.allIds.includes(p.id))) return opening;
}

function collect(state, opening, draft) {
  const saved = state.records.peerNotebook;
  return {...collectStoryWeeks(state, opening, saved, 75, draft), reply:saved?.reply};
}

export function notebookJournal(book) {
  if (!book) return [];
  const {shared,space,mic} = measures(book);
  const notes = ['同台 '+shared+' 週 · 留空檔 '+space+' 週 · 個人拍攝 '+mic+' 週'];
  for (const [week,row] of Object.entries(book.weeks)) {
    const who = action => book.pair.find(p => p.id === action.id)?.name;
    const events = [row.stage && '兩人同場《'+row.stage.title+'》',
      row.rest && who(row.rest)+'全日休養', row.release && who(row.release)+'讓出《'+row.release.title+'》場次',
      row.mic && who(row.mic)+'拍完《'+row.mic.title+'》'].filter(Boolean);
    if (events.length) notes.push('第 '+week+' 週 · '+events.join('、'));
  }
  if (book.reply) notes.push('第 '+book.reply.week+' 週回覆 · '+notebookReplies[book.reply.choice]);
  return notes;
}

export function notebookBrief(state) {
  if (state.meta.tick >= 75) return;
  const opening = participants(state);
  if (!opening) return;
  const book = collect(state, opening);
  const {shared,space,mic} = measures(book);
  return {pair:book.pair, shared, space, mic, reply:book.reply,
    canReply:state.meta.tick + 1 >= 63 && !book.reply, canShare:shared >= 2, canRecord:mic > 0};
}

export function validateNotebookReply(state, choice) {
  if (!choice) return;
  const brief = notebookBrief(state);
  if (!brief?.canReply || !Object.hasOwn(notebookReplies, choice) || (choice === 'crew' && !brief.canShare) || (choice === 'voice' && !brief.canRecord)) {
    throw Error('排練簿回覆或所需嘅同台、拍攝紀錄有變，請重新查看今週安排。');
  }
}

export function settleNotebook(draft,state,result) {
  const opening = participants(state);
  if (!opening) {
    if (draft.plan.peerReply) result.recap.push({activity:'同期排練簿',label:'排練簿回覆',text:'今週有人離隊，場務收返張走台紙，冇將本簿交出去。'});
    return;
  }
  const book = collect(state,opening,draft);
  const week = state.meta.tick;
  if (draft.plan.peerReply) {
    book.reply = {choice:draft.plan.peerReply,week};
    const replies = {
      crew:'阿甘抄低「膊頭落先著燈」，闔埋本簿，將原本交返畀兩個人。',
      private:'阿甘抽走部影印機入面張白紙。兩個人返嚟攞簿，摺角仲喺原位。',
      voice:'收工後兩個人各自錄咗一句。後覆嗰段錄到巴士落車鐘，對方聽完，特登叫佢唔好剪。',
    };
    result.recap.push({activity:'同期排練簿', label:notebookReplies[book.reply.choice], text:replies[book.reply.choice]});
  }
  state.records.peerNotebook = book;
}

export function notebookInterlude(book,week) {
  if (!book || week <= book.start) return;
  const {shared,space,lastSpace,quarter,lastMic} = measures(book);
  const [a,b] = book.pair;
  const say = (p,text) => ({...p,text});
  const staff = text => ({name:'舞台監督阿甘',text});
  if (week === 55) return {title:'七字下面有個窿',remote:!shared,background:'26-rehearsal-formation', lines:[
    say(a,shared ? '我寫個七字寫到張紙穿咗。你摸吓，下一頁都有條坑。' : '我影咗張相畀你。望住個七字中間嗰點光，係張紙穿咗，唔係你個芒污糟。'),
    say(b,shared ? '你有冇發現，一齊上台嗰晚你數到六就收咗聲？第七下係我隻鞋。' : '我聽住你嗰段錄音，喺自己本簿一路劃。睇到你張相先發現，我哋停筆嘅位差半格。'),
    say(a,'原來你一路有跟。我重聽咗成晚，淨係聽到自己數錯。'),
    say(b,'頁紙留返畀我。我想試一次，六之後由我寫。'),
  ]};
  if (week === 62) return {title:'影印機旁邊',remote:true,background:'20-dressing-room-a',lines:[
    staff('我對緊走台紙。聽人數拍，同見到有人吸氣先著燈，係兩個時間。你哋想我跟邊樣？'),
    say(b,shared >= 2 ? '上過幾次台我先敢答。見到我膊頭落返嚟先著。呢句可以抄，錄音入面我笑嗰下就唔好播。' :
      '淨係喺本簿畫支箭嘴，我都唔肯定你會唔會早咗開燈。等我哋真係一齊行熟先。'),
    say(a,'份走台紙可以抄一句，本簿我想自己揸住。我哋覆你之前，唔該留白嗰格。'),
    staff('得。我用鉛筆打個圈住。'),
  ]};
  if (week === 66) {
    const speaker = book.pair.find(p => p.id === lastMic?.id) ?? a;
    const listener = speaker.id === a.id ? b : a;
    return {title:'唔使由頭嚟過',remote:!shared,background:'20-dressing-room-a',lines:[
      say(speaker,lastMic ? '拍完《'+lastMic.title+'》，最唔慣係收機之後。明明仲有個人望住我，點解我即刻冇嘢講？' :
        '我對住個紅點講咗三次「由頭嚟過」。聽返先發現，我一次都冇由頭唱過。'),
      say(listener,'你想我聽把聲，定想我覆你？兩樣我都得，但我驚覆早咗。'),
      say(speaker,book.reply?.choice === 'voice' ? '覆我吖。新嗰段我特登留咗幾秒，想聽下淨係你一個會點入。' :
        shared ? '你坐喺度就得。我想試一次冇人嗌收機，自己知幾時講完。' : '你唔使出聲住。我知電話嗰頭有人就得，今次我想自己講到尾。'),
      say(listener,shared ? '咁我收埋部電話。你幾時抬頭，我幾時望你。' : '我戴住耳機。你講完先叫我個名，我聽到㗎。'),
    ]};
  }
  if (week === 70) {
    const holder = book.pair.find(p => p.id === (lastSpace?.rest ?? lastSpace?.release)?.id) ?? a;
    const friend = holder.id === a.id ? b : a;
    return {title:'夾喺兩頁中間',remote:true,background:'21-dressing-room-b',lines:[
      say(holder,space ? (lastSpace.rest ? '嗰日休息，我成朝都冇開電話。夜晚一開，本來以為你會追住問我睇咗未。' :
        '嗰場我交咗出去。到開場嗰陣我仲望住個鐘，手指郁咗兩下先記起今日唔使數。') :
        '我剪咗段六秒嘅錄音，想傳畀你。打個「聽」字好似叫你交功課，刪咗。'),
      say(friend,quarter ? '《'+quarter.title+'》嗰晚我哋都行過嗰段，你想由邊一秒聽返，由你揀。' :
        '你得閒先開。六秒啫，擺到下個禮拜都係六秒。'),
      say(holder,book.reply?.choice === 'voice' ? '你覆嗰段有巴士落車嘅聲。聽落去，我好似都坐埋喺你隔籬。' : book.reply?.choice === 'crew' ? '影印嗰張得一行字。幾好。你笑到撞親支咪嗰聲仲係我先有。' :
        book.reply?.choice === 'private' ? '本簿得一本。我想你揭，但你唔好揭到尾，我寫咗句嘢未諗好。' :
        '走台紙個圈仲係空嘅。我未諗好點寫，你唔使幫我填。'),
    ]};
  }
}

export function reunionLines(book) {
  if (!book) return [];
  const {shared,space,quarter,lastSpace} = measures(book);
  const [a,b] = book.pair;
  const away = book.pair.find(p => p.id === (lastSpace?.rest ?? lastSpace?.release)?.id) ?? b;
  const friend = away.id === a.id ? b : a;
  const lines = [{...a,text:quarter ? '你帶咗《'+quarter.title+'》嗰張走台紙嚟？我認得張紙邊，你緊張就一路捲。' :
    shared >= 2 ? '本簿攤開就停咗喺呢頁。我哋次次一齊演完都揭，條書脊摺慣咗。' :
    shared === 1 ? '一齊上過嗰場，我返去寫低個日期。之後幾頁我都冇填，想等你寫。' :
    '隔咗咁耐，我淨係記得耳機入面你把聲。你企返喺我隔籬，我反而想除低佢。'}];
  if (space) lines.push({...away,text:'我收埋電話嗰日，你冇催我覆。我今日坐咗喺度，想聽晒你本來嗰段。'},
    {...friend,text:'由頭播吖。頭兩秒得我搬張凳，嗰兩秒都留返畀你。'});
  lines.push({...b,text:book.reply?.choice === 'voice' ? '你另外錄嗰段，我一直冇改檔名。巴士響鐘，後面就係你叫我入。今日你坐我隔籬，我想聽一次冇耳機嘅。' : book.reply?.choice === 'crew' ? '阿甘張紙有我嗰句。你本簿有我笑嗰聲。兩份我都想留，但我淨係想喺你度聽返嗰聲。' :
    book.reply?.choice === 'private' ? '你話唔影印，真係連個摺痕都冇壓平。借我支筆，我而家想親手寫埋落去。' :
    '當時冇覆嗰格，今日都唔使急。你播先。我想自己聽到嗰一下先落筆。'});
  return lines;
}
