import {isPlayerTheaterShow} from './storyWeeks.js';

// The person who tries the quick change keeps the same fitting notes on return.
export function crewChapter(state,archive,focusId) {
  const {tick:week,maxWeeks,date}=state.meta;
  const gates=maxWeeks===52 ? [13,28,48] : maxWeeks===156 ? [27,102,151] : [];
  const part=gates.indexOf(week);
  if (part<0) return;
  const id='costume-loop';
  const past=archive.flatMap(e=>e.scenes).filter(s=>s.ensemble?.id===id);
  const last=past.at(-1);
  if (last?.chapterWeek===week || last?.memory.ended || (!last && part===2)) return;
  const memberId=last?.memory.memberId ?? focusId;
  const member=state.members.byId[memberId];
  const name=member?.profile?.name_zh_hk || member?.profile?.name_ja;
  const staff=text=>({name:'服裝主任',text});
  const performer=text=>({name,id:memberId,text});
  const attended=name && state.members.allIds.includes(memberId);
  const staged=last && state.records.liveHistory?.some(s=>s.tick>=last.chapterWeek && s.tick<week &&
    isPlayerTheaterShow(s) && s.performerIds?.includes(memberId));
  let title,lines,ended=false;
  if (!last) {
    if (!attended) return;
    title='扣喺邊隻手';lines=[staff('你試吓背住塊鏡解粒鈕。我喺呢度，唔趕。'),
      performer('我一路笑係因為你望住。我摸咗三次，三次都捉咗自己條頭髮。'),
      staff('咁我擰轉面。呢度加個布圈，你隻手想佢喺邊？'),performer('左邊少少。係，呢度。你而家可以望返。')];
  } else if (!attended) {
    ended=true;title='拆之前';lines=[staff('呢個圈係照佢隻左手縫嘅。件衫返咗倉，我先影低個針位。'),
      {name:'服裝助理',text:'下個人都跟住縫？'},staff('等佢自己伸手試一次先。我想記住嘅係點問。')];
  } else if (part===1) {
    title='熄燈都摸到';lines=[performer(staged?'上次公演散場，我隻手仲勾住個圈，差啲連衣架都拎走。':'未有機會喺自己嗰場試。我想熄燈再摸一次，你幫我睇住地上面啲衫袋。'),
      staff('我淨係幫你移開個袋。你想我數拍子就開聲。'),performer('等陣先。今次我想聽吓自己幾時鬆一口氣。')];
  } else {
    ended=true; title='你可以放手';
    lines=[staff('件衫要入倉喇。嗰行「左邊少少」係你自己寫，要唔要留低？'),
      performer(staged?'留呀。上場之前你企喺側邊，隻手舉到半空，我摸到個圈，你就放低咗。嗰下我望到。':'留呀。試身嗰晚你真係擰轉面，由得我慢慢搵。下次有人一路扣一路笑，你都畀多少少時間佢。'),
      staff('好。我喺下面加句「等佢叫我」。')];
  }
  return {key:id+'-'+part,title,lines,background:'21-dressing-room-b',chapterWeek:week,chapterDate:date,
    memory:{memberId,ended},ensemble:{id,title:'左邊少少',part:past.length+1},
    journalHint:ended?'':'第 '+gates[part+1]+' 週再埋身試。'};
}
