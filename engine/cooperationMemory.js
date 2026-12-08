// The same settled appearances feed the briefing and the next curtain scene.
export function previousCooperation(state, ids, beforeTick, song) {
  const samePair = pair => pair?.length === 2 && ids.every(id => pair.includes(id));
  let latest;
  const rank = m => m.kind === 'song' ? (m.title === song ? 3 : 2) : 1;
  function consider(m) {
    if (m.tick >= beforeTick || !samePair(m.pair)) return;
    if (!latest || m.tick > latest.tick || m.tick === latest.tick &&
        (m.date > latest.date || m.date === latest.date && rank(m) > rank(latest))) latest = m;
  }
  for (const episode of state.records.weeklyEpisodes ?? []) {
    for (const scene of episode.scenes ?? []) if (scene.cooperation) consider(scene.cooperation);
  }
  // Older saves have settled song credits even when the episode has no memory field.
  for (const show of state.records.liveHistory ?? []) {
    if (show.tick >= beforeTick || !['held','partial'].includes(show.status)) continue;
    for (const part of show.songParts ?? []) {
      if (part.performed && samePair(part.pair)) consider(songMemory(show,part));
    }
  }
  return latest;
}

export function songMemory(show,part) {
  return {kind:'song',pair:part.pair,title:part.title,lead:part.lead,duet:part.duet,tick:show.tick,date:show.dateKey};
}

export function cooperationHint(memory,name) {
  const [a,b]=memory.pair;
  if(memory.kind==='mic') return name(memory.first)+'先開口，再交咪畀'+name(memory.first===a?b:a)+'。下場想唔想調轉試？';
  if(memory.kind==='stage') return '兩人一齊企過台口。下次想聽佢哋唱邊首歌？';
  const tune='《'+memory.title+'》';
  if(memory.lead) {
    const learner=name(memory.lead===a?b:a);
    return tune+'嗰次，'+name(memory.lead)+'帶'+learner+'排副歌。'+learner+'問：「下次排到我哋，畀我試吓起第一拍，好唔好？」';
  }
  return '佢哋一齊唱過'+tune+'。下場仲想聽兩把聲一齊收，定係想其中一個帶排？';
}

export function rememberCooperation(scene,current,state) {
  scene.cooperation=current;
  const past=previousCooperation(state,current.pair,current.tick,current.title);
  if(!past) return scene;
  const people=new Map(scene.lines.map(({id,name})=>[id,{id,name}]));
  const partner=id=>current.pair.find(other=>other!==id);
  const call=id=>{
    const name=people.get(id).name;
    const short=name.trim().split(/\s+/).at(-1);
    return people.get(partner(id)).name.trim().split(/\s+/).at(-1)===short ? name : short;
  };
  const say=(id,text)=>({...people.get(id),text});
  let recall;
  if(past.kind==='song' && past.lead){
    const detail=past.returned?'你陪我逐句練副歌':past.lead===past.pair[0]?'你伸隻手畀我望住轉身':'你畀粒衫鈕我，叫我放手聽佢落地';
    recall=say(partner(past.lead),call(past.lead)+'，上次排《'+past.title+'》，'+detail+'。'+(past.duet?'到開口嗰下，仲有你把聲陪住我。':'我返屋企仲自己練多次先瞓。'));
  }else if(past.kind==='song'){
    recall=say(past.pair[0],'上次夾《'+past.title+'》，我哋話好兩個都唔做師傅，淨係聽住對方唱。結果個尾音拖咗咁耐，原來兩個都等緊對方收。');
  }else if(past.kind==='mic'){
    recall=say(partner(past.first),call(past.first)+'，上次你講完先遞支咪過嚟，我成句嘢喺個口度等你。');
  }else{
    recall=say(past.pair[0],'我認得呢邊台口。上次各自跟大隊排、各自唱自己嗰份，成晚同你最夾，竟然係埋嚟一齊鞠躬嗰下。');
  }
  let now;
  if(current.kind==='song'){
    const tune='《'+current.title+'》';
    if(current.lead){
      const lead=current.lead,other=partner(lead);
      const rehearsal=call(other)+'，'+(past.lead===other?'今日輪到我帶你排'+tune+'，我開頭仲望住你等你畀拍子。係你收埋雙手，我先醒起，哦，今次要等我。':
        past.lead===lead?'今日又係我帶你排'+tune+'。我舉隻手舉到一半，你已經啱拍轉咗身。我唯有扮撥頭髮囉。':
        '今日帶你排'+tune+'，我特登冇數出聲，想等你自己搵到副歌第一拍。等嗰一下，我比你仲緊張。');
      now=[say(lead,rehearsal),
        say(other,call(lead)+'，'+(current.duet?'我見你吸咗啖氣，就同你一齊唱落去。唱完你仲捉住件衫角，我先發現你都會緊張。':'我捉到喇。到台口轉身嗰下，我仲有時間望你一眼。有冇見到我笑呀？'))];
    }else{
      const [a,b]=current.pair;
      now=[say(b,'今晚夾'+tune+'，我哋約好邊個都唔領，淨係聽住對方唱。我留咗少少氣等你，把聲貼返埋先捨得收。'),
        say(a,'我都等緊你呀。兩個都唔肯先停，差啲要借多啖氣。')];
    }
  }else if(current.kind==='stage'){
    now=[say(current.pair[0],'今晚各自跟大隊排，你唱你嗰段，我唱我嗰段。我仲諗，幾時先有返一句畀我哋兩個一齊唱呀？等到謝幕先可以企埋，你伸手過嚟，我仲以為你叫我鞠躬。'),
      say(current.pair[1],'我係想同你拍手！你一彎腰，我嗰巴掌差啲拍咗落你個背脊度。'),
      say(current.pair[0],'嚟，趁呢度冇人，拍返好佢。')];
  }else{
    now=scene.lines;
  }
  scene.lines=[recall,...now];
  current.returned=true;
  return scene;
}
