import {namedSetlistSongs} from './theaterCues.js';

export function quarterWindow(state) {
  const week=state.meta.tick+1;
  const last=state.records.quarterShows?.at(-1);
  if (last?.status==='active') return {week,project:last};
  if (week<9 || week+12>state.meta.maxWeeks || week<= (last?.deadline ?? 0)) return null;
  return {week};
}

export function prepareQuarter(state,choice,bookings,program) {
  if (!choice?.action) return;
  const window=quarterWindow(state);
  if (!window) throw Error('本任期暫時未有完整十三週可開新檔。');
  const {week,project}=window;
  const {action,date}=choice;
  if (action==='start') {
    if (project) throw Error('已有一套季度公演籌備中。');
    const title=String(choice.title??'').trim().slice(0,40);
    const song=String(choice.song??'').trim().slice(0,60);
    const pair=[choice.lead,choice.partner];
    if (!title || !song || /[\r\n]/.test(song) || namedSetlistSongs(song)[0]!==song || pair[0]===pair[1] ||
        !pair.every(id=>state.members.allIds.includes(id))) throw Error('請填公演名、一首主題曲名，同兩位唔同嘅班底成員。');
    return {action,newProject:{title,song,pair,names:pair.map(id=>{const m=state.members.byId[id];return m.profile.name_zh_hk || m.profile.name_ja;}),
      start:week,deadline:week+12,status:'active',entries:[]}};
  }
  if (!project || !program.some(s=>s.date===date)) throw Error('請重新選擇季度公演嘅場次。');
  const booking=bookings.find(b=>b.liveDate===date);
  if (action==='rest') {
    if (booking) throw Error('呢場已自訂陣容，請揀另一場例行公演讓班底休息。');
    return {action,date};
  }
  if (!['trial','final'].includes(action) || !booking || !namedSetlistSongs(booking.setlist).length)
    throw Error('請先將季度安排放入今週場次，再確認陣容同曲序。');
  if (action==='final' && week<project.start+8) throw Error('正式公演由籌備第九週起接受排期。');
  return {action,date};
}

// Other explicitly booked work takes precedence over releasing a routine bill.
export function releaseQuarterBill(state,project,date,reserved) {
  const show=state.schedules.inbox.find(e=>e.source==='storyMode:autoTheater' && e.dateKey===date);
  if (!show || reserved.has(show.id) || show.metadata?.voiceMcId) return [];
  const removed=show.memberIds.filter(id=>project.pair.includes(id));
  (show.metadata??={}).releasedMemberIds=[...new Set([...(show.metadata?.releasedMemberIds??[]),...project.pair])];
  show.memberIds=show.memberIds.filter(id=>!removed.includes(id));
  if (show.requestedMemberIds?.length) show.requestedMemberIds=[...show.memberIds];
  return removed;
}

export function settleQuarter(state,choice,removed,result) {
  const week=state.meta.tick;
  if (choice?.newProject) (state.records.quarterShows??=[]).push(structuredClone(choice.newProject));
  const project=state.records.quarterShows?.at(-1);
  if (project?.status!=='active') return;
  function add(label,text,extra={}) {
    project.entries.push({week,label,text,...extra});
    result.recap.unshift({activity:'季度公演 · '+label,label,text});
  }
  const [a,b]=project.names;
  if (choice?.action==='start') add('貼上第一張海報',a+'：「《'+project.title+'》個名我寫，你填《'+project.song+'》。日期用鉛筆住先。」');
  if (choice?.action==='rest') {
    const names=removed.map(id=>project.names[project.pair.indexOf(id)]);
    add('讓出例行場次',choice.date+' · '+(names.length ? names.join('、')+'已交出呢場例行演出。其餘行程照常。' : '本場未有可調走嘅班底演出。'),{date:choice.date,removed});
  }
  if (['trial','final'].includes(choice?.action)) {
    const show=state.records.liveHistory.findLast(s=>s.eventId==='v2_full_week_live_'+(week-1)+'_'+choice.date);
    if (!show) throw Error('未能找到季度場次嘅演出結算。');
    if (show.status==='cancelled') {
      add('取消場次',choice.date+' · 場務已通知觀眾。原定曲序留喺簿入面，今場冇人上台。',{date:choice.date,eventId:show.eventId});
    } else {
      const actual=show.performerIds??[];
      const songs=namedSetlistSongs(show.setlist);
      const present=project.names.filter((_,i)=>actual.includes(project.pair[i]));
      const castNames=actual.map(id=>{const m=state.members.byId[id];return m?.profile.name_zh_hk || m?.profile.name_ja || id;});
      const receipt={date:choice.date,eventId:show.eventId,cast:[...actual],castNames,songs,setlist:show.setlist,attendance:show.attendance};
      const absent=project.names.filter((_,i)=>!actual.includes(project.pair[i]));
      const note=choice.date+' · '+(present.join('、') || '本場出演成員')+'上台'+(absent.length?'（'+absent.join('、')+'未有出演）':'')+' · '+songs.join(' → ')+' · 入場 '+show.attendance+' 人。';
      if (choice.action==='trial') add('試演',note+' 散場後，場務將今晚張曲序釘返去海報背面。',receipt);
      else {
        project.status='performed';
        const tried=project.entries.findLast(e=>e.label==='試演');
        const memory=tried ? '你哋睇吓，張紙穿咗兩個窿。下面嗰張係 '+tried.date+' 試演嗰張，拆唔拆？' : '散場喇。張海報邊個想攞返屋企？我拆慢少少，啲角好易爛。';
        const lines=[{name:'場務',text:memory}];
        if (present.length===2) {
          lines.push({id:project.pair[0],name:a,text:tried?.cast?.includes(project.pair[0]) && tried.songs[0]!==songs[0] ?
            '試演明明由《'+tried.songs[0]+'》起。頭先《'+songs[0]+'》一響，我仲伸手去搵以前貼嗰截膠紙。' :
            '個名係我寫歪㗎。嗰日一路寫一路驚開唔成，諗住反正冇人會見到。'},
            {id:project.pair[1],name:b,text:'畀我攞啦。聽朝返排練借你影，今晚想畀屋企人睇先。'});
        } else lines.push({name:'舞台監督',text:'背面仲有排練嗰日啲字。我影低兩面先，等今晚冇上台嘅人都收到。'});
        const book = state.records.peerNotebook;
        if (present.length === 2 && book?.reply?.choice === 'crew' && book.reply.week < week &&
            book.pair.every(person => project.pair.includes(person.id))) {
          lines.push({name:'舞台監督阿甘',text:'我張紙得一句「膊頭落先著燈」。頭先我隻手已經擺喺掣面，見到你吸完嗰啖氣，我先撳。'},
            {...book.pair[1],text:'原來你真係等我。返出去嗰陣我仲諗，今日盞燈點解咁啱。'});
        }
        add('正式公演',note+' '+lines.map(l=>l.text).join(' '),receipt);
        result.quarterScene={key:'quarter-curtain',title:'海報背面',detail:project.title,chapterWeek:week,chapterDate:state.meta.date,
          background:'21-dressing-room-b',lines};
        project.curtain=result.quarterScene;
      }
    }
  }
  if (week===project.start+6) add('中段翻譜',project.entries.some(e=>e.label==='試演') ?
    b+'：「試演嗰張紙唔好掉。等正式嗰晚，我想睇返我哋邊度改過。」' :
    b+'：「成日聽練習室個回音，我想知《'+project.song+'》去到尾排仲聽唔聽得清。」');
  if (week>=project.deadline && project.status==='active') {
    project.status='closed';
    add('檔期完結',project.entries.some(e=>e.label==='試演') ? '正式場未開成。場務拆低海報，將試演嗰張曲序一齊夾返入簿。' : '場務拆咗張海報，將個名同兩個人嘅筆跡留喺簿入面。今季未有上演。');
  }
}
