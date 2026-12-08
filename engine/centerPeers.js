import {getEligibleSingleMembers} from './singleEngine.js';
import {notebookInterlude,reunionLines} from './peerNotebook.js';
import {latestPlayerSingle as latestRelease,pairSongPlacement as songPlacement} from './storyWeeks.js';

const id = 'center-peers';
const title = '數到七，等你吸氣';
const rooms = ['26-rehearsal-formation','20-dressing-room-a','21-dressing-room-b','34-theater-stage-left','21-dressing-room-b'];

function classmates(state) {
  const cohorts = new Map();
  for (const member of getEligibleSingleMembers(state)) {
    const {generation, generationSort, name_zh_hk, name_ja} = member.profile;
    if (!generation || !generationSort || !(name_zh_hk || name_ja)) continue;
    const cohort = generation + '/' + generationSort;
    const person = {id:member.id, name:name_zh_hk || name_ja};
    if (cohorts.has(cohort)) return [cohorts.get(cohort), person];
    cohorts.set(cohort, person);
  }
}

const rehearsal = {
  opening:'頭場燈都未熱，第一下已經輪到我哋。你頭先想講咩？我淨係見到你個嘴郁。',
  encore:'我換完衫，聽到外面拍手催，忍唔住着住一隻鞋喺度踏拍子。你有冇見到？',
  middle:'上一首跳完，我哋仲喘緊就要接呢首。你平時咁細嗰啖氣，今日隔幾個位都聽得好清楚。',
  omitted:'嗰場我帶埋呢一頁譜去，到摺埋曲序，一次都冇揭到。返到更衣室，你反而識哼我嗰句。',
  unheard:'想像台下會點聽，同真係有個人企喺面前，好唔同。今日得我哋兩個，試細聲啲好冇？',
};
const after = {
  opening:['嗰晚塊幕一開，底下連拍手都未識拍。我張開口，先發現自己仲等緊你畀個起音我。','下次揭幕我都喺度。你想自己開，我就留住嗰啖氣。'],
  encore:['燈都黑過一次，啲人仲嗌到我哋返出去。行返出去嗰程，你隻手喺我手肘度拍咗兩拍。','因為我想同你慢慢行。有人肯等我哋返轉頭，嗰幾步唔使趕。'],
  middle:['上一首嘅汗仲滴緊，隔籬已經遞支咪過嚟。最難嗰一拍原來係兩首歌中間。','下次你接咪，我幫你拎走條毛巾。空返隻手，唔使乜都自己接。'],
  omitted:['我抄低嗰頁譜，成晚都喺衫袋。出到門口，你竟然哼得啱我改過嗰粒音。','冇喺台上唱嗰晚，我先有時間坐喺你隔籬聽清楚。借支筆嚟，寫低佢。'],
  unheard:['我哋喺房入面試過咁多次，到而家我最記得嘅，係你著住拖鞋幫我踏嗰兩拍。','咁就帶埋對拖鞋返去。下次開聲，記得畀我聽。'],
};

export function nextCenterPeers(state, saved) {
  const week = state.meta.tick;
  const gates = state.meta.maxWeeks === 156 ? [28,50,76,103,132] : [16,22,29,36,44];
  const all = saved.find(story => story.id === id)?.scenes ?? [];
  const chapters = all.filter(s => !s.ensemble.interlude);
  const part = chapters.length;
  const prev = chapters.at(-1);
  if (part === 2 && state.meta.maxWeeks === 156 && !prev.memory.ended && week < gates[2] &&
      prev.memory.pair.every(person => state.members.allIds.includes(person.id)) && !all.some(s => s.chapterWeek === week)) {
    const beat = notebookInterlude(state.records.peerNotebook, week);
    if (beat) return {...beat, key:'peer-notebook-'+week, detail:beat.remote ? '排練簿 · 後台通訊' : '兩個同期嘅排練簿', chapterWeek:week, chapterDate:state.meta.date,
      journalHint:week === 55 ? '第 62 週，場務會問起兩人夾過嘅入拍。' : week === 62 ? '第 63 至 75 週可以喺週計劃覆場務。第 66 週收聽下一段。' : week === 66 ? '第 70 週，兩人會再翻一次排練簿。' : '第 76 週再揭開呢頁。',
      ensemble:{id,title,interlude:true}};
  }
  if (!state.meta.maxWeeks || part >= gates.length || prev?.memory?.ended || week < gates[part] ||
      (prev && week < prev.chapterWeek + 3) || (!part && week + 12 > state.meta.maxWeeks)) return null;
  const pair = prev?.memory.pair ?? classmates(state);
  if (!pair) return null;
  const [a,b] = pair;
  const say = (person,text) => ({...person,text});
  const memory = {pair};
  function scene(heading, lines, hint, ended = false) {
    return {key:id+'-'+(part+1), title:heading, background:rooms[part], detail:part === 4 ? '散場後 · 更衣室留言' : '兩個同期嘅排練簿',
      lines, memory:{...memory,ended}, journalHint:ended ? '' : part === 1 && state.meta.maxWeeks === 156 ? hint : hint+' 下次約喺第 '+Math.max(week+3,gates[part+1])+' 週起。', chapterWeek:week, chapterDate:state.meta.date,
      ensemble:{id,title,part:part+1}};
  }
  if (pair.some(person => !state.members.allIds.includes(person.id))) {
    return scene('紙膠帶寄返嚟', [
      {name:'劇場場務',text:'有人寄返本排練簿。你睇，最後一頁有兩種字。'},
      {name:'錄音助理',text:'「下次到你數。」下面另外一支筆寫：「你吸完氣先。」'},
      {name:'劇場場務',text:'簿我收好。呢卷紙膠帶佢話留畀下一對，仲有半卷。'},
    ],'',true);
  }
  const selectionHint = '下次開單曲選拔，可以揀'+a.name+'或'+b.name+'做 C 位。';
  if (part === 0) return scene('同一截膠紙', [
    say(a,'唔好起住。地下嗰條白線，切正我對鞋中間。等我喺簿畫低，今次想試由呢度起步。'),
    say(b,'咁借半截畀我吖。我都想企正中間。入團嗰日我哋排隔籬，到今日都未試過由你望住我起音。'),
    say(a,'我會數拍㗎喎。你上次話我一路數一路個嘴郁，望到你想笑。'),
    say(b,'要笑就笑啦。我習慣聽人吸氣先入，企最前面咪冇背脊畀我望囉。我想知自己會聽到乜。'),
    say(a,'咁我哋兩個都報想做 C。呢截膠紙先唔搣，聽日你由呢度起步，我望你一次。'),
  ],selectionHint);
  if (part === 1) return scene('錄低唔出聲嗰浸', [
    say(b,'我錄咗兩次試位畀你聽。估吓邊次係我開頭？'),
    say(a,'呢次。底下有鞋踭「篤」一聲。係我數到七嗰吓，你等埋先入。'),
    say(b,'估錯。兩次都係你開。我想知你認唔認得自己等我吸氣嗰次。'),
    say(a,'再播吖。原來我企前面，都可以聽你。你自己想點唱？'),
    say(b,'想早你半拍開口。等你追我一次，唔使成日就住我。'),
  ],state.meta.maxWeeks === 156 ? '第 55 週會再翻開排練簿。期間自訂場安排兩人同台，或者畀其中一位全日休養，都會記低。' : selectionHint);

  // The first release discussed becomes their shared reference for the rest of the arc.
  const record = prev.memory.release ?? latestRelease(state,chapters[0].chapterWeek);
  const release = record && {title:record.title, centerId:record.centerId, senbatsuIds:record.senbatsuIds, settledAtTick:record.settledAtTick};
  if (release) memory.release = release;
  const center = pair.find(person => person.id === release?.centerId);
  const other = center?.id === b.id ? a : b;
  const castHint = release ? '自訂劇場公演，安排兩人同台，再決定《'+release.title+'》喺曲序邊度出現。' : selectionHint;
  if (part === 2) {
    const heading = center ? '一直未傳嗰張相' : '中間留咗格白';
    const lines = center ? [
      say(center,'《'+release.title+'》張封面出咗。原來個人企正中間，眼都唔知要望邊。你第一眼望到乜？'),
      say(other,release.senbatsuIds.includes(other.id) ? '我望我自己。明明攝影師叫望鏡頭，影到我對眼斜咗去你嗰邊。' : '我喺櫥窗望到你，玻璃反光，我企到好近先睇得清你對眼。'),
      say(center,'我影嗰陣好想即刻傳畀你，又驚你唔想睇。到今日都冇撳過傳送。'),
      say(other,'傳吖。我係有少少唔甘心。張相影得靚，我都想要。兩樣都係真㗎。'),
    ] : [say(a,release ? '《'+release.title+'》由人哋企中間。兩個都想要嗰個位，原來可以兩個一齊坐喺度睇。' : '排練簿夾住嗰張試位紙仲喺度。暫時未有新碟可以寫落日期嗰格。'),
      say(b,'嗰格留白。側邊畀我寫低，你起得最靚嗰次係邊一拍。'),say(a,'支筆畀你。寫衰咗嗰次都得，我想兩樣都留。')];
    return scene(heading,[...reunionLines(state.meta.maxWeeks === 156 ? state.records.peerNotebook : null), ...lines],castHint);
  }
  const placement = songPlacement(state,release,pair);
  if (part === 3) return scene('輪到你做我隻耳',[
    say(b,rehearsal[placement]),say(a,'我想試吓唔畀暗號。你一覺得可以就行，睇我跟唔跟得切。'),
    say(b,'得。不過今晚我想問你先。上次你話想企中間，宜家仲想唔想？'),
    say(a,'想。你呢？'),say(b,'想。咁聽朝唔使扮陪對方練。大家都帶鞋。'),
  ],castHint);
  const exchange = center?.id === a.id ? [
    say(a,'以前企正中間，我由一數到七先敢開口。今日收埋隻腳，你估我點知夠鐘唱？'),
    say(b,'你用手指數㗎。我企你後面，見到你隻手握吓放吓。放心，我冇話畀人知。'),
  ] : center?.id === b.id ? [
    say(b,'到我企正中間，想聽人吸氣，前面淨係得觀眾。好彩後面有隻鞋踭，篤咗一下。'),
    say(a,'係我。數到七我就停，尾嗰拍留返畀你。我原本好想你照我個拍子唱，點知你慢嗰少少仲好聽。'),
  ] : [say(a,'本簿中間嗰格我一直冇填。我想企嘅位仲喺度，側邊就多咗你支筆嘅字。'),
    say(b,'兩個人都可以繼續想。聽日輪到你先，我坐低聽一次。')];
  let ending = [say(other,after[placement][0]),say(other.id === a.id ? b : a,after[placement][1])];
  if (center?.id === a.id && placement === 'opening') {
    ending = [say(a,'塊幕升嗰陣，前排仲有人摺緊遮。我聽到你喺後面吸咗一下，竟然夠膽喺佢摺好之前唱。'),
      say(b,'我以為你等緊場靜。原來你等我。'),say(a,'係呀。聽朝試位到你行先，我想試吓做嗰個畀人等嘅。')];
  } else if (center?.id === a.id && placement === 'encore') {
    ending = [say(b,'謝過幕再返出去嗰程，你一路數、一路用手指喺我手腕點。點到門口你突然停咗。'),
      say(a,'想留返最後一下畀你。點知你捉住我隻手，等外面啲掌聲自己跌落去先放。'),
      say(b,'因為嗰晚我唔想同佢哋鬥大聲。下次你想我等，用手指點我就得。')];
  } else if (center?.id === b.id && placement === 'opening') {
    ending = [say(a,'幕一揭，你冇擰轉頭。我隻鞋踭停喺半空，心諗你仲使唔使我篤落去。'),
      say(b,'開嗰晚，你篤落去，我先吸得到成啖氣。下次唔好估，你望我隻手。攤開就係我想你陪我數。'),
      say(a,'好。你揸實拳頭嗰次，我就淨係聽。')];
  } else if (center?.id === b.id && placement === 'encore') {
    ending = [say(b,'謝完幕嗰陣外面一齊叫。我平時聽人吸氣，原來成屋人嗌完要抖嗰一下，係聽得見㗎。'),
      say(a,'所以你喺翼幕拉住我，話等一等？我仲以為你唔記得點入。'),
      say(b,'我想你聽埋。我哋同期入嚟，難得有人叫我哋返轉頭，嗰一吓我想兩個一齊記得。')];
  }
  const later = latestRelease(state,chapters[0].chapterWeek);
  if (release && later && later.settledAtTick > release.settledAtTick) {
    const next = pair.find(person => person.id === later.centerId);
    if (next && next.id !== center?.id) {
      exchange.push(say(next,'到下一張封面換我企中間。我特登帶埋舊嗰張，一張向左望，一張向右望，擺埋好似望住大家。'));
    } else if (next) {
      exchange.push(say(next,'連住兩張都係我企嗰度。以前我當自己已經識，依家每次反而想問你，今次你想我點接？'));
    } else if (center) {
      exchange.push(say(center,'到新嗰張碟，我都要抬頭望第二個人起步。我依家知，你嗰陣望緊乜。'));
    }
  }
  return scene('仲有半卷', [...exchange,...ending], '',true);
}
