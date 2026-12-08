import {partScene} from './songParts.js';
import {previousCooperation,rememberCooperation,songMemory} from './cooperationMemory.js';
import {settledTheaterProgram} from './theaterCues.js';

export function pairCurtains(draft,state) {
  const pinned=draft.state.records.pairFollow?.pair;
  const scenes=[];
  for (const show of state.records.liveHistory ?? []) {
    if (show.tick!==draft.state.meta.tick || !show.eventId?.startsWith('v2_full_week_live_') ||
        !['held','partial','cancelled'].includes(show.status)) continue;
    const booking=draft.bookings?.find(b=>b.liveDate===show.dateKey);
    if (!booking) continue;
    for (const part of show.songParts ?? []) {
      const scene=partScene(part,show,state);
      scenes.push(part.performed ? rememberCooperation(scene,songMemory(show,part),state) : scene);
    }
    let pair=pinned;
    if(!pair && !(show.songParts?.length)){
      const earlier=(draft.state.records.liveHistory ?? []).findLast(s=>s.tick<show.tick &&
        s.songParts?.some(p=>p.performed && p.pair.every(id=>booking.liveCast.includes(id))));
      const credit=earlier?.songParts.find(p=>p.performed && p.pair.every(id=>booking.liveCast.includes(id)));
      pair=credit?.pair.map(id=>({id,name:state.members.byId[id]?.profile?.name_zh_hk || draft.state.members?.byId[id]?.profile?.name_ja || id}));
    }
    if (pair?.length!==2) continue;
    if (!pair.every(p=>booking.liveCast.includes(p.id))) {
      const solo=pair.filter(p=>booking.liveCast.includes(p.id) && show.performerIds?.includes(p.id));
      if(solo.length===1 && !show.performerIds.includes(pair.find(p=>p!==solo[0]).id)){
        const past=previousCooperation(state,pair.map(p=>p.id),show.tick);
        if(past){
          const scene=afterShow(pair,state,show,draft.state);
          const who=solo[0],away=pair.find(p=>p!==who);
          const then=past.kind==='song'?'《'+past.title+'》'+(past.lead?(past.lead===who.id?'你帶我排副歌':'我帶你排副歌'):'我哋合唱'):past.kind==='mic'?(past.first===who.id?'你講完交咪畀我':'我交支咪畀你'):'我哋一齊企喺台口';
          scene.lines=[{...away,text:who.name+'，我執袋嗰陣諗起上次'+then+(past.lead && past.duet?'，排完兩個傻到上台唱第一句仲望住對方笑':'')+'。今日淨係你上場，散咗話我知呀。'},
            {...who,text:'啱啱返到側台。頭先行到幕邊想叫你睇最後一排，擰過去先記得今日得我。依家講返畀你聽，嗰邊有人一路拍手拍到著燈呀。'}];
          if(past.kind==='song' && past.duet && past.lead===away.id){
            const [on,off]=[who,away].map(p=>p.name.trim().split(/\s+/).at(-1));
            scene.lines=[
              {...away,text:(on===off?who.name:on)+'，散咗未呀？今晚我冇上台，反而一路掛住落幕嗰陣。最後一排你望唔望到呀？'},
              {...who,text:(on===off?away.name:off)+'，望到呀。上次你帶我排《'+past.title+'》個副歌，上台一齊唱嗰陣，我淨係顧住望你。今晚我唱完鞠躬，一抬頭就見到。你喺度實會拉住我睇。'},
              {...away,text:'我等緊你講呀。見到咩？'},
              {...who,text:'最後一排有個人仲拍緊手。燈都著返，隔籬啲櫈都空晒，佢仲拍。我想等佢拍完先走，咪企多咗一陣囉。'}
            ];
          }
          scenes.push(scene);
        }
      }
      continue;
    }
    if (!Array.isArray(show.performerIds) && show.status!=='cancelled') continue;
    const scene=afterShow(pair,state,show,draft.state);
    if (scene && (!(show.songParts ?? []).some(p=>pair.every(m=>p.pair.includes(m.id))) || /MC\s*[:：]/i.test(show.setlist || ''))) scenes.push(scene);
  }
  return scenes;
}

function afterShow(pair,state,show,previous) {
  const [a,b]=pair;
  const there=pair.filter(p=>show.performerIds?.includes(p.id));
  const firstName=p=>p.name.trim().split(/\s+/).at(-1);
  const call=p=>firstName(a)===firstName(b)?p.name:firstName(p);
  const say=(p,text)=>({id:p.id,name:p.name,text});
  const {cues}=settledTheaterProgram(state,show,previous);
  const mc=c=>c?.kind==='mc' && c.title.trim().normalize('NFKC').toUpperCase()!=='MC' && pair.some(p=>p.id===c.speakerId);
  const hand=cues.findIndex((c,i)=>mc(c) && mc(cues[i+1]) && c.speakerId!==cues[i+1].speakerId);
  const hosts=pair.filter(p=>cues.some(c=>mc(c)&&c.speakerId===p.id));
  let lines,remote=false;
  if (show.status==='cancelled') {
    remote=true;
    lines=[say(a,'我仲喺度摺張曲順。今晚連個幕都冇開，我都唔知摺好要放去邊。'),
      say(b,'攝住先啦。我嗰張寫滿鉛筆字，仲未捨得擦。下次見面，拎埋你嗰張嚟。')];
  } else if (there.length===1) {
    remote=true;
    const on=there[0],off=pair.find(p=>p.id!==on.id);
    lines=[say(off,call(on)+'，散咗未？今晚冇上到台。我打咗幾次「順利嗎」，又覺得好似問緊人攞週報咁。'),
      say(on,hosts.includes(on)?'啱啱放低支咪。講完嗰句，我慣咗擰過去等你接，停咗一下先記起今晚要自己講落去。':
        '啱啱換返對鞋。行出台口前我照舊伸隻手出嚟，冇人拍我一下，先醒起你今晚唔喺度。'),
      say(off,'我最想知就係嗰一下。聽日見面先講埋，好冇？')];
  } else if (there.length!==2) {
    return;
  } else if (hand!==-1) {
    const open=pair.find(p=>p.id===cues[hand].speakerId),next=pair.find(p=>p.id!==open.id);
    lines=open===a?
      [say(next,call(open)+'，你頭先講完，點解仲拎住支咪望住我笑呀？我隻手都伸到一半喇。'),
       say(open,'你個嘴一路郁。我以為你細細聲提我漏咗句，咪行近啲聽囉。'),
       say(next,'我係背緊自己嗰句呀！點知你一遞過嚟，我第一句就係「你笑咩啫」。下面嗰行笑得仲大聲。'),
       say(open,'嗰句好聽過你背嗰句。下次我想聽埋你原本諗住點講。')]:
      [say(open,'我出聲嗰下，聽到自己把聲震。交支咪畀你之前，我係咪揸得好實？'),
       say(next,call(open)+'，係有少少。我隻手托住咪尾，等你講埋最後嗰個字，你先肯放。'),
       say(open,'因為我仲聽到最後嗰排有人笑。我想聽多一陣，差啲連你都唔記得咗。'),
       say(next,'我都聽到。我接住講「後面都聽到喎」，嗰邊即刻有人揮手。好彩你等咗嗰一陣。')];
  } else if (hosts.length===1) {
    const host=hosts[0],other=pair.find(p=>p.id!==host.id);
    lines=[say(other,call(host)+'，頭先你向住台下講，我企喺光邊，一眼就見到你隻手終於鬆返。'),
      say(host,'我一路講一路捽支咪，自己都唔知。直到見到你對住我攤開手掌，我先記得唞氣。')];
  } else if (hosts.length===2) {
    const lead=pair.find(p=>p.id===cues.find(mc).speakerId),later=pair.find(p=>p.id!==lead.id);
    lines=[say(later,call(lead)+'，你嗰段一收，我就喺心入面背自己嗰段。隔咗一截先輪到我，背到啲字都調轉晒。'),
      say(lead,'我去到側邊仲聽得見你開口。第一下慢慢嚟，後面嗰句就好似平時同我傾偈咁。')];
  } else {
    lines=[say(a,'落幕之前你伸隻手過嚟，我以為你要拉我鞠躬，點知你係想同我拍手。你睇，我拍早咗，打中自己條裙。'),
      say(b,'我見到呀。同你企喺台口嗰陣已經好想笑，要等塊幕落到遮住塊面先敢笑出聲。'),
      say(a,'頭先嗰下唔計。嚟，呢度得我哋兩個，拍返好佢。')];
  }
  const scene={key:'pair-curtain-'+show.eventId,title:'散場之後',detail:show.dateKey+' · 《'+show.title+'》'+(remote?' · 收工短訊':' · 側台'),
    background:'27-backstage-doors',remote,lines,chapterWeek:state.meta.tick,chapterDate:show.dateKey};
  if(remote || (hand===-1 && (hosts.length || show.songParts?.some(p=>p.performed && pair.every(m=>p.pair.includes(m.id)))))) return scene;
  return rememberCooperation(scene,{kind:hand===-1?'stage':'mic',first:cues[hand]?.speakerId,
    pair:pair.map(p=>p.id),date:show.dateKey,tick:show.tick},state);
}
