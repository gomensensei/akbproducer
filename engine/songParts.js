import {theaterCues} from './theaterCues.js';
import {standardSetlist} from './standardSetlist.js';
import {eveningBill} from './theaterProgram.js';

export function bookingOrder(booking,slot){
  return booking.setlist?.trim() || standardSetlist(eveningBill(slot,booking.liveSize));
}
export function bookableSongs(order){
  return theaterCues(order.split(/\r?\n/).filter(Boolean),[]).filter(c=>c.kind==='song' && !/^overture(?:\s|$)/i.test(c.title) && c.title!=='全員走位');
}
export function validateSongParts(parts,order,cast){
  const songs=bookableSongs(order),seen=new Set();
  for(const part of parts ?? []){
    if(!songs.some(s=>s.step===part.step && s.title===part.title) || seen.has(part.step))
      throw Error('曲順已改，請移除舊嘅歌曲分工，再揀返相應嗰首。');
    seen.add(part.step);
    if(part.pair?.length!==2 || part.pair[0]===part.pair[1] || !part.pair.every(id=>cast.includes(id)))
      throw Error('歌曲分工需要兩位唔同嘅出演成員。');
    if((part.lead && !part.pair.includes(part.lead)) || (!part.duet && !part.lead)) throw Error('請揀合唱或帶排副歌。');
  }
}
export function partCredit(part,name){
  const [a,b]=part.pair;
  return [part.duet && name(a)+'、'+name(b)+'合唱',part.lead && name(part.lead)+'帶'+name(part.lead===a?b:a)+'排副歌'].filter(Boolean).join(' · ');
}
export function partScene(part,show,state){
  const [a,b]=part.pair,lead=part.lead,learner=lead===a?b:a;
  const name=id=>state.members.byId[id]?.profile?.name_zh_hk || state.members.byId[id]?.profile?.name_ja || id;
  const short=id=>name(id).trim().split(/\s+/).at(-1);
  const call=id=>short(a)===short(b)?name(id):short(id);
  const say=(id,text)=>({id,name:name(id),text});
  const tune='《'+part.title+'》';
  let lines,remote=false;
  if(!part.performed){
    remote=true;
    const missing=part.pair.find(id=>!show.performerIds.includes(id));
    const other=missing===a?b:a;
    lines=show.status==='cancelled' || part.pair.every(id=>!show.performerIds.includes(id))?
      [say(a,'張譜仲攤開喺'+tune+'。今晚冇機會一齊上台試嗰段，我想留住啲鉛筆印。'),say(b,'我都留住。下次見面，一齊揭返呢頁。')]:
      [say(missing,'散咗未呀？'+tune+'嗰頁我仲夾住。今晚冇上到台，想問你行返出嚟嗰陣點呀？'),say(other,'你唔喺身邊，我先發覺自己一路都慣咗望你。下次見面，我慢慢講畀你聽。')];
  }else if(!lead){
    lines=[say(a,'頭先唱'+tune+'，有一下我聽唔清自己把聲。得返你嗰個長音喺我耳邊，我就跟住拖多咗半拍。'),
      say(b,'我都係聽住你先敢拖㗎。收尾兩把聲一齊停，靜咗嗰下，我先聽到自己喺度笑。'),
      say(a,'好彩你冇早收。得我一把聲吊喺度，我實笑到唱唔完。')];
  }else if(lead===b){
    lines=[say(lead,'你收工仲攞住粒衫鈕做咩？排'+tune+'之前我借畀你嗰粒，我差啲都唔記得。'),
      say(learner,call(lead)+'，你教我攤開手掌畀佢跌，話副歌嗰個落拍就係咁重。頭兩轉我都捉返住粒鈕，唔敢放呀。'),
      say(lead,'第三轉我冇再做畀你睇。淨係聽到粒鈕跌落地，你已經啱咗。'),
      say(learner,part.duet?'今晚唱到嗰度，我隻手自己鬆咗。你把聲貼住我把聲一齊落去，原來比我一個人數拍子好聽咁多。粒鈕聽日先還你好冇？':'今晚台上一轉身隻手就鬆咗，一拍都冇追。粒鈕聽日先還你好冇？')];
  }else{
    lines=[say(learner,call(lead)+'，排'+tune+'嗰陣，你叫我唔好數，淨係望你隻手。頭先到副歌，我真係冇喺心入面數「四」。'),
      say(lead,'你第一次跟我，成個膊頭提住等我落手。我咪陪你淨係做轉身嗰步，做到你肯鬆一鬆先再由頭嚟。'),
      say(learner,part.duet?'上到台我一轉過嚟，聽到你同我一齊唱入第一個字。嗰下我敢擰返轉頭望觀眾，因為你把聲仲喺度。':'到台口轉身嗰下，我竟然有時間望清楚第一排。原來排練室嗰一步慢慢做，真係帶得出嚟。'),
      say(lead,'我見到呀。今次係我望住你先記得笑。')];
  }
  return {key:'song-part-'+show.eventId+'-'+part.step,title:'散場之後',detail:show.dateKey+' · '+tune+(remote?' · 收工短訊':' · 側台'),background:'27-backstage-doors',remote,lines,chapterWeek:state.meta.tick,chapterDate:show.dateKey};
}
