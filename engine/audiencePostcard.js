import {isPlayerTheaterShow} from './storyWeeks.js';
import {namedSetlistSongs,theaterCues} from './theaterCues.js';

const sister = text => ({name:'家姐阿澄',text});
const artist = text => ({name:'妹妹阿汀',text});
const host = text => ({name:'夜班電台主持',text});
const same = (a,b) => Boolean(a && b && a.trim().normalize('NFKC') === b.trim().normalize('NFKC'));

export function postcardNote(card) {
  if (!card?.song) return '歌名嗰格仲空住。可以喺自訂場次嘅曲序寫低第一首歌。';
  const rows=Object.values(card.appearances);
  const last=rows.at(-1);
  if (!last) return '卡上面寫咗《'+card.song+'》，暫時未有自訂場唱過嘅記號。';
  const place={open:'開場',middle:'正場中段',encore:'安可'};
  return '《'+card.song+'》旁邊有 '+rows.length+' 筆。最近一筆係第 '+last.week+' 週嘅'+place[last.place]+'。';
}

export function settleAudiencePostcard(state) {
  const week=state.meta.tick, gates=state.meta.maxWeeks===52 ? [13,31,46] : state.meta.maxWeeks===156 ? [15,82,138] : [];
  if (!gates.length || week<gates[0] || week>gates[2]) return;
  let card=state.records.audiencePostcard;
  const part=gates.indexOf(week);
  if (!card && part<0) return;
  if (card?.ended || card?.lastSceneWeek===week) return;
  const archive=state.records.weeklyEpisodes ?? [];
  const radio=archive.flatMap(e=>e.scenes).find(s=>s.key==='dedication-pencil');
  if (!card) {
    const drawing=archive.flatMap(e=>e.scenes).find(s=>s.key==='ticket-sketch-opening');
    if (!drawing) return;
    card=state.records.audiencePostcard={start:week, song:drawing.memory?.song || radio?.memory?.title || '', appearances:{}};
  }
  const shows=(state.records.liveHistory ?? []).filter(show=>show.tick===week-1 && show.attendance>0 && isPlayerTheaterShow(show));
  if (!card.song) card.song=radio?.memory?.title || shows.flatMap(show=>namedSetlistSongs(show.setlist))[0] || '';
  if (card.song) {
    for (const show of shows) {
      if (!namedSetlistSongs(show.setlist).some(name=>same(name,card.song))) continue;
      const songs=theaterCues(show.setlist.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),[]).filter(c=>c.kind==='song');
      const match=songs.find(c=>same(c.title,card.song));
      if (!match) continue;
      card.appearances[week]={week,eventId:show.eventId,date:show.dateKey,place:match.encore?'encore':match===songs[0]?'open':'middle'};
      break;
    }
  }
  if (part<0) return;
  const rows=Object.values(card.appearances);
  const last=rows.at(-1);
  const onRadio=same(radio?.memory?.title,card.song) && archive.some(e=>e.scenes.some(s=>['dedication-knee','dedication-stool'].includes(s.key)));
  let heading,lines;
  if (part===0 || (!card.lastSceneWeek && part===1)) {
    heading='郵票貼喺邊一角';lines=[
      artist('隻蝦印落明信片度，個背脊啱啱好有位貼郵票。你想寄畀邊個？'),
      sister(card.song ? '寫《'+card.song+'》吖。下次張曲序有佢，我哋喺下面畫一筆。' :
        '歌名嗰格留白住。下次見到張曲序有首想記得嘅，我哋先落筆。'),
      artist('咁收件人呢？'),sister('嗰格仲細過張郵票。等我知道有咩想講，先知寫邊個。')];
  } else if (part===1) {
    heading=rows.length>=2?'兩條鉛筆線':last?'唔係剔號':'地址嗰格';
    lines=[artist(rows.length>=2?'上次劃完一筆，今次又劃。兩條線擺埋一齊，好似隻蝦行咗兩步。':
      last?'你喺《'+card.song+'》下面劃嗰一下，我以為你剔走咗首歌。':'我將張卡擺咗喺電話隔籬。等唔到想寫嗰張曲序，連地址都未填。'),
      sister(last?(last.place==='encore'?'嗰晚要揭到安可先搵到首歌。我本來打瞌眼瞓，一見個名又坐直咗。':
        last.place==='open'?'我由張曲序第一行開始睇，一下就見到佢。嗰條線係我手快，唔係要剔走佢。':
        '佢夾喺兩首歌中間，我逐行睇嘅時候先見到。'): '嗰陣話要寄信嘅係我。你肯留住張卡，已經幫我做咗一半。'),
      artist(onRadio?'夜台點過呢首，署名嗰兩個叫「鼓同凳」。我哋寫「蝦同手」得唔得？':'如果寄畀你，地址我識寫。不過你可唔可以扮收信嗰日先睇？')];
  } else {
    const newer=rows.filter(row=>row.week>gates[1]);
    const sent=onRadio && rows.length>=2;
    heading=sent?'署名寫兩個':newer.length?'貼喺雪櫃門':'郵票仲黐得實';
    lines=sent?[host('之前有「鼓同凳」點過《'+card.song+'》。今次呢張卡畫咗兩隻手，角落有隻蝦，署名點讀呀？'),
      artist('讀「我家姐同我」。我畫嗰隻蝦係佢，但係首歌係佢先認得。我唔想淨係留自己個名。'),
      sister('喂，你開咗揚聲器呀？我頭先一路洗碗一路聽到自己。')]:
      newer.length?[artist('《'+card.song+'》張曲序你又印多一份？屋企個雪櫃已經貼到開唔到門。'),
      sister('開到。留住最頂嗰張，其他嗰啲畀返我。嗰次你第一次幫我寫歌名，最後一劃寫出咗格。'),
      artist('你係認我啲字呀？我仲以為你認首歌。')]:
      [sister(rows.length?'上次畫低嗰筆仲喺度。之後我哋冇再加，睇落反而一眼就認得嗰晚。':'我以前諗住畫滿先寄。今日想同你講嘅嘢，半行就寫完。'),
      artist('真係寄畀我？我同你住㗎喎。'),sister('係呀。聽日到你開信箱。唔准今晚落去等郵差。')];
    card.ended=true;
  }
  card.lastSceneWeek=week;
  return {key:'audience-postcard-'+part,title:heading,background:part===2&&onRadio&&rows.length>=2?'14-livestream-host':'22-akihabara-exterior',
    detail:'阿澄同阿汀嘅明信片',lines,chapterWeek:week,chapterDate:state.meta.date,
    journalHint:card.ended?'':'第 '+gates[part+1]+' 週再翻開張卡。'+(card.song?'自訂公演曲序再排《'+card.song+'》，姊妹會記低佢擺喺邊。':'自訂公演嘅歌名可以寫落卡，之後重唱會留多一筆。'),
    ensemble:{id:'audience-postcard',title:'隻蝦行咗兩步',part:part+1}};
}
