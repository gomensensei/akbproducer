import {modularCastScene} from './sharedCastStories.js';
import {sharedCastChapters} from './sharedCastSchedule.js';
import {lastSlotScenes} from './lastSlotScenes.js';
import {crewChapter} from './crewChapter.js';
import {leastShown,sceneAppearances} from './storyCasting.js';
import {pairCurtains} from './pairCurtain.js';
import {practiceReceipt,recallPractice} from './sharedCastPractice.js';
import {memberChapters,memberReturnScenes} from './memberArcs.js';
import {nextWeeklySequel, rememberSketchOpening} from './weeklySketchSequels.js';
import {additionalWeeklySketches} from './additionalWeeklySketches.js';
import {findWeeklySurplus} from './everydayStories.js';
import {nextEnsembleScene, journalEnsembleStories} from './ensembleStories.js';
import {nextCenterPeers} from './centerPeers.js';

const rehearsal = '01-rehearsal-rest';
const mirror = '02-choreography-review';
const room = '21-dressing-room-b';
const door = '27-backstage-doors';
const office = '20-dressing-room-a';
const stage = '34-theater-stage-left';

const twoLineSketches = [
  ['stamina-drop','樽蓋先借你',rehearsal,c=>c.delta.stamina <= -14,'我連樽蓋都扭咗兩下先開到。頭先行返嚟嗰段樓梯好似長咗。','畀我拎住條毛巾。你慢慢飲，我等你。'],
  ['recovery','行樓梯嗰陣',door,c=>c.delta.stamina >= 7,'行到樓梯口先醒起，今日我冇一路數仲有幾級。','咁你行慢啲，我仲數緊。'],
  ['tired','半邊長櫈',room,c=>c.s.stamina < 30,'我想坐多半首歌先換鞋。你趕車就行先啦。','我都未綁鞋帶。播埋首歌先。'],
  ['morale-up','車門閂之前','22-akihabara-exterior',c=>c.delta.morale >= 3,'我啱啱睇車窗，原來由劇場行到車站，我都仲笑緊。','我知。頭先你同部售票機都講咗聲唔該。'],
  ['morale-down','熄燈之前',room,c=>c.delta.morale <= -4,'今日唔想睇練習片住。可唔可以陪我摺埋呢疊毛巾？','好。你摺左邊，我摺右邊。'],
  ['loyalty-up','聽日嗰張更表',office,c=>c.delta.loyalty >= 1,'我影咗張更表。聽日邊個最早到？我想早少少開門等佢。','你開門，我帶早餐。見到燈著就知入得。'],
  ['loyalty-down','群組草稿',room,c=>c.delta.loyalty <= -2,'我喺群組打咗幾行，又刪晒。想當面問清楚自己喺隊入面可以做啲乜。','咁我幫你留個位。收工你坐低慢慢問。'],
  ['confidence','放低第二張紙',stage,c=>c.s.confidence >= 70 && c.a.talk >= 13,'我抄咗兩份台本。畀你一份，等陣我試下望住你講。','如果我笑，你就知嗰句得。'],
  ['vocal','一個換氣位',rehearsal,c=>c.practice && c.a.vocal >= 14,'試下喺「你」字前面唞氣。頭先我唱到嗰度，尾音先有位放。','等陣，我喺歌詞下面畫條短線。'],
  ['dance','鞋尖留半格',mirror,c=>c.practice && c.a.dance >= 14,'停喺呢格睇，我隻鞋尖已經轉咗，但膊頭仲未郁。','等我跟你慢做一次。原來差嗰半拍係喺度。'],
  ['expression','鏡頭未熄',mirror,c=>c.practice && c.a.expression >= 13,'尾音收咗，個樣都要留多一拍。你睇條片，最後半秒先係最好笑嗰格。','我幫你停住。呢格可以做我哋群組張相。'],
  ['talk','三個字開場','14-livestream-host',c=>c.a.talk >= 15 && c.a.variety_sense >= 12,'如果張問題卡只准寫三個字，你會寫咩？我會寫「跟住呢」。','我會寫「等佢講」。你張卡擺我張後面啱啱好。'],
  ['ambitious','反面嗰行',mirror,c=>c.practice && c.a.ambition >= 14 && c.s.stamina >= 45,'張練習紙反面仲有位。下堂我想加一樣今日未試過嘅。','寫細隻啲，我都想留一行。'],
  ['dance-gain','甩開張拍子紙',mirror,c=>c.practice && c.danceChange > 0,'等陣唔好數畀我聽。我想再跳一次，睇下頭先嗰步係咪真係入到拍。','我一路都冇數呀。頭先我淨係拍咗最後一下手。'],
  ['vocal-gain','鉛筆圈細咗',rehearsal,c=>c.practice && c.vocalChange > 0,'以前成句我都圈住話難唱。今日擦到得返一個字，我想再唱順佢。','你唱啦。我幫你揸住擦膠。'],
  ['dance-loss','鏡前慢半拍',mirror,c=>c.danceChange < 0,'以前一轉身就到嗰個位。今日塊鏡已經見到我塊面，隻腳仲追緊。','我幫你播慢少少。你想由轉身前面定後面開始？'],
  ['introvert','錄畀一個人聽',room,c=>c.type.startsWith('I'),'一班人喺度我會講少啲。我錄咗段語音，想你第一個聽。','畀我一邊耳機。聽完你先決定傳唔傳出去。'],
  ['extrovert','借你兩分鐘',door,c=>c.type.startsWith('E'),'我啱啱諗到個開場白，一個人試唔到。你可唔可以扮第一次入場？','得，不過我會問路㗎。你由劇場門口開始講。'],
  ['planner','袋口張紙',room,c=>c.type.endsWith('J'),'鎖匙、耳機、樽水。我張清單放喺袋口，終於唔使倒晒啲嘢出嚟。','你張清單跌咗喺地下呀。畀返你。'],
  ['improv','留白嗰格',stage,c=>c.type.endsWith('P'),'我想留一格唔填。等對方答咗，我先知下一句想問咩。','咁我幫你印張有條長啲嘅底線。'],
  ['detail','左邊第三格',mirror,c=>c.type.includes('S') && c.practice,'你睇地下第三格條邊。企喺度，塊鏡啱啱好見齊兩個人。','我仲喺度退後搵角度。原來行埋你嗰邊就得。'],
  ['ticket','尾班車前','22-akihabara-exterior',()=>true,'你張車飛攝咗喺手機殼入面，唔使再摷個袋。','好彩你見到。我差啲連個三文治都拆開。'],
  ['marker','筆蓋兩隻色',office,()=>true,'藍色筆，紅色蓋。邊個對調咗？','我。咁兩支都一眼搵得返，前提係兩支都喺度。'],
  ['locker','櫃門一張飛',room,()=>true,'我櫃門夾咗張舊戲飛，今日一開，跌咗入隻鞋。','怪唔得你行兩步就話有張紙跟住你。'],
  ['light','走廊盡頭',door,()=>true,'你行先，我閂燈。每次得返呢盞，條走廊都好似短咗。','我幫你撳住𨋢，慢慢嚟。'],
  ['ice','最後粒冰','22-akihabara-exterior',()=>true,'我支飲品飲晒，行一路得返粒冰響一路。','畀我估。仲有三個路口先會靜。'],
  ['bag','一模一樣嘅袋',room,()=>true,'等陣，呢個袋入面有兩包紫菜。我今日冇帶紫菜。','係我嗰個。你個袋嗰條拉鏈綁咗條頭繩呀。'],
];

const personalityScenes = new Set(['introvert','extrovert','planner','improv','detail']);
const everydayScenes = new Set(['ticket','marker','locker','light','ice','bag']);
const themes = [
  ['practice','vocal','dance','dance-gain','vocal-gain','dance-loss','expression','ambitious','detail','progress','setback','voice-frustration','voice-ambition'],
  ['rest','stamina-drop','recovery','tired'],
  ['trust','loyalty-up','loyalty-down'],
  ['mood','morale-up','morale-down'],
  ['stage','talk','confidence','improv','extrovert','voice-audience','voice-variety','encore'],
];
const themeByKey = new Map(themes.flatMap(([theme,...keys])=>keys.map(key=>[key,theme])));
const sketches = twoLineSketches.map(([key,title,background,when,first,second]) => ({
  key,title,background,when,dialogue:[first,second],
  category:personalityScenes.has(key) ? 'personality' : everydayScenes.has(key) ? 'everyday' : 'condition',
})).concat(additionalWeeklySketches);
for (const scene of additionalWeeklySketches) {
  if (scene.theme) themeByKey.set(scene.key,scene.theme);
}
themeByKey.set('stock','goods');
const themeOf = key => themeByKey.get(key.startsWith('voice-') ? key.split('-').slice(0,2).join('-') : key) ?? key;
const nameOf = m => m?.profile?.name_zh_hk || m?.profile?.name_ja;
const line = (name,text,id) => ({name,text,id});
function fromSettlements(state,result) {
  const scenes = result.quarterScene ? [result.quarterScene] : [];
  function add(key,title,background,lines,detail='',cast=[]) {
    scenes.push({key,title,background,lines,detail,cast});
  }
  const signing = state.records.singleHistory?.findLast(row => row.settledAtTick === state.meta.tick-1 &&
    row.handshakeOutcome?.lineupSize > 0 && row.handshakeOutcome.intensity > 0);
  if (signing && !state.records.weeklyEpisodes?.some(e=>e.scenes.some(s=>s.key==='handshake-greeting'))) {
    const guided = signing.handshakeOutcome.laneGuidance === 'balanced';
    add('handshake-greeting','輪到我嗰陣','16-official-social',[
      line('阿晴',guided ? '職員睇完我部手機，指住部次牌叫我慢慢行。一路行一路背，去到佢面前，我竟然問咗句「你食咗飯未」。' :
        '我一路望住張電子券，驚自己排錯列。到職員核對完，個心仲跳緊。見到佢，我竟然問咗句「你食咗飯未」。'),
      line('同行嘅家姐','你尋晚對住我練咗成晚，想多謝佢陪你捱過轉工嗰排㗎喎。'),
      line('阿晴','係呀。佢話「食咗，你呢？」職員提醒夠鐘，我行咗兩步先記得自己未答。'),
      line('同行嘅家姐','咁你食咗未呀？'),
      line('阿晴','未。行啦。今餐我請。')],
      '《'+signing.title+'》個別握手會 · 離開會場後');
    scenes.at(-1).prop='handshake-pass';
  }
  const senior = result.seniorScene;
  if (senior) {
    const member = state.members.byId[senior.mentorId];
    const name = member?.profile?.name_ja || state.records.hallOfFame.find(row=>row.memberId===senior.mentorId)?.memberName;
    const beats = senior.beats;
    const lines = beats ? beats.map(b=>b.role==='pass' ? line('舞台',b.text) : b.role==='mentor' ? line(name,b.text,senior.mentorId) :
      line(nameOf(state.members.byId[senior.juniorId]) || senior.speaker,b.text,senior.juniorId)) :
      [line(senior.speaker,senior.line,senior.speaker===name ? senior.mentorId : senior.juniorId)];
    if (senior.backstage) {
      for (const beat of senior.backstage.beats) {
        const id = beat.role === 'mentor' ? senior.mentorId : senior.juniorId;
        lines.push(line(beat.role === 'mentor' ? name : nameOf(state.members.byId[id]),beat.text,id));
      }
    }
    add('career',senior.title,senior.title === '減少公演' ? office : stage,lines);
  }
  const assessment = result.assessmentScene;
  if (assessment) {
    const record = state.records.traineeAssessment;
    add('assessment',assessment.title,stage,[line(assessment.speaker,assessment.line,assessment.speaker===record?.name ? record.memberId : undefined)],'',record ? [record.memberId] : []);
  }
  for (const voice of [result.voiceReflection,result.responseReport,result.memberVoice].filter(Boolean)) {
    const replies = voice.reply ? [voice.reply,voice.reply.encore,...(voice.reply.followups ?? [])].filter(Boolean) : [];
    const reflection = replies.find(r=>r.reflectionWeek===state.meta.tick);
    const action = replies.find(r=>r.week===state.meta.tick);
    const key = 'voice-'+voice.key+'-'+voice.id;
    if (scenes.some(s=>s.key===key)) continue;
    const lines = [];
    if (action?.curtainMc) {
      const mc = action.curtainMc;
      lines.push(...[mc.opening,mc.moment,mc.ending].map(t=>line('舞台',t,voice.id)));
    } else if (action) {
      lines.push(line('製作人',voice.key==='ceiling' ? action.detail : action.label));
      if (voice.key!=='ceiling') lines.push(line('本週紀錄',action.detail));
    }
    if (reflection) lines.push(line(voice.name,reflection.text,voice.id));
    if (!lines.length) lines.push(line(voice.name,voice.text,voice.id));
    add(key,voice.title,voice.key==='audience'?stage:voice.key==='variety'?'14-livestream-host':office,lines,
      action?.curtainMc ? action.detail : reflection ? '第 '+reflection.week+' 週嘅安排 · 今週覆談' : action ? '今週嘅安排' : voice.detail,[voice.id]);
  }
  return scenes;
}

export function recordWeeklyEpisode(draft,state,result,training) {
  const week = state.meta.tick;
  const archive = state.records.weeklyEpisodes ??= [];
  // Only the immediately preceding checkpoint still has the cast's opening values.
  const previousEpisode = archive.at(-1);
  if (previousEpisode && previousEpisode.week === draft.state.meta.tick) {
    for (const scene of previousEpisode.scenes) {
      const member = draft.state.members.byId[scene.lines[0]?.id];
      const stock = scene.key === 'counter-display' && !scene.stock
        ? findWeeklySurplus(draft.state.goods,previousEpisode.week-1) : undefined;
      if (member) rememberSketchOpening(scene,member,stock);
    }
  }
  const scenes = fromSettlements(state,result).slice(0,4);
  const daily = result.everydayStory;
  if (daily) scenes.push({key:daily.key,title:daily.title,background:daily.background,prop:daily.prop,detail:daily.detail,lines:daily.lines});
  const count = Math.min(5,Math.max(3,scenes.length+1));
  if (scenes.length < count) {
    const ensemble = nextEnsembleScene(draft,state,result,archive);
    if (ensemble) scenes.push(ensemble);
  }
  // A release can claim the ensemble slot only on its release week. Preserve
  // that scene as well as the dated appointment in the long career.
  if (state.meta.maxWeeks === 156 && [50,55,62,66,70,76].includes(week) &&
      !scenes.some(s => s.ensemble?.id === 'center-peers')) {
    const appointment = nextCenterPeers(state,journalEnsembleStories(archive));
    if (appointment) scenes.push(appointment);
  }
  // An ordinary sketch can still have its promised return in a week with an
  // ensemble chapter, within the same five-scene limit as other busy weeks.
  if (scenes.length < 5) {
    const sequel = nextWeeklySequel(archive,state);
    if (sequel) scenes.push(sequel);
  }
  // Keep the dated return alongside any one-week launch or promised sequel.
  if (result.marginScene) scenes.push(result.marginScene);
  const crew = crewChapter(state,archive,draft.plan.memberId);
  if (crew) scenes.push(crew);
  scenes.push(...memberChapters(state,archive,draft));
  scenes.push(...memberReturnScenes(state,archive));
  const past = new Map();
  for (const episode of archive) for (const scene of episode.scenes) past.set(scene.key,episode.week);
  const members = state.members.allIds.map(id=>state.members.byId[id]);
  const featured = new Set(scenes.flatMap(s=>s.lines.map(l=>l.id)));
  const candidates = [];
  const appearances = sceneAppearances(archive,scenes);
  const playedTick = draft.state.meta.tick;
  const surplus = findWeeklySurplus(state.goods, playedTick);
  for (const [index,m] of members.entries()) {
    const original = draft.state.members.byId[m.id];
    const before = original?.status;
    if (!before) continue;
    const delta = Object.fromEntries(['morale','loyalty','stamina'].map(k=>[k,m.status[k]-before[k]]));
    const practice = training?.memberId === m.id && !training.isRecoverySession && training.focus === 'technical';
    const shows = m.history?.stageLives?.filter(show=>show.tick===playedTick) ?? [];
    const focused = m.id === draft.plan.memberId;
    const c = {performed:shows.length > 0, enjoyedShow:shows.some(show=>show.impact?.moraleChange > 0),
      fullRest:focused && draft.plan.support === 'full-rest' && Boolean(draft.restDate), surplus:focused && Boolean(surplus), delta,s:m.status,a:m.attributes,type:m.personality?.mbtiType || '',practice,
      danceChange:m.attributes.dance-original.attributes.dance, vocalChange:m.attributes.vocal-original.attributes.vocal};
    for (const [i,sketch] of sketches.entries()) {
      if (sketch.when && !sketch.when(c)) continue;
      const key = sketch.key;
      const age = past.has(key) ? week-past.get(key) : Infinity;
      const category = sketch.category ?? 'condition';
      const preferred = ['condition','condition','personality','condition','everyday'][week % 5];
      const tie = ((state.meta.seed>>>0) + Math.imul(index+week,2654435761) + Math.imul(i+week*index,1597334677))>>>0;
      const points = Math.min(16,age)*10 + (category===preferred ? 8 : 0) + tie/4294967296
        - 4 * (appearances.get(m.id) ?? 0);
      candidates.push({m,sketch,points});
    }
  }
  const shownThemes = new Set(scenes.map(scene=>themeOf(scene.originKey ?? scene.key)));
  while (scenes.length<count) {
    let best, highest = -Infinity;
    for (const candidate of candidates) {
      if (scenes.some(s=>s.key===candidate.sketch.key || s.originKey===candidate.sketch.key)) continue;
      const score = candidate.points - (featured.has(candidate.m.id) ? 2 : 0)
        - (shownThemes.has(themeOf(candidate.sketch.key)) ? 24 : 0);
      if (score > highest) { best = candidate; highest = score; }
    }
    if (!best) break;
    const {m,sketch} = best;
    const {key,title,background,prop,dialogue} = sketch;
    const isShowMemory = sketch.key==='applause-gap' || sketch.key==='folded-fan';
    const actual = isShowMemory && state.records.liveHistory?.findLast(show=> show.tick===playedTick &&
      ['held','partial'].includes(show.status) && show.performerIds?.includes(m.id));
    const partners = members.filter(person=>person.id!==m.id && (!isShowMemory || actual?.performerIds?.includes(person.id)));
    const partner = leastShown(partners,appearances,week + members.indexOf(m));
    const other = partner?.id !== m.id ? partner : undefined;
    const lines = dialogue.map((text,index) => {
      const speaker = index % 2 === 0 ? m : other;
      return line(nameOf(speaker) ?? '劇場職員',text,speaker?.id);
    });
    const scene = {key,title,background,lines,...(prop ? {prop} : {})};
    rememberSketchOpening(scene,m,surplus);
    scenes.push(scene);
    shownThemes.add(themeOf(key));
    for (const speaker of lines) featured.add(speaker.id);
  }
  // The last active member can graduate at settlement. Let the crew close the theater.
  if (scenes.length < count) {
    const closing = [
      ['house-lights','留一盞燈','33-theater-ceiling-lights','台口嗰盞留住先，我行到最後一排，再望多次有冇嘢漏低。'],
      ['house-key','門口串鎖匙','30-theater-lobby-marquee','側門嗰條鎖匙有粒星，摸到嗰粒先至啱。我第一日返工都開錯過。'],
      ['house-book','值班簿最後一行',office,'日期我寫好喇。收工時間留返畀最後閂燈嗰個人寫。'],
    ];
    for (const [key,title,background,text] of closing.slice(0,count-scenes.length)) {
      scenes.push({key,title,background,lines:[line('劇場職員',text)]});
    }
  }
  scenes.unshift(...pairCurtains(draft,state));
  const memberPractice=practiceReceipt(draft,training);
  const castChapters=sharedCastChapters(state,archive,draft,scenes,modularCastScene);
  for(const scene of castChapters) recallPractice(scene,archive,memberPractice);
  scenes.push(...castChapters);
  const phase={opening:'opening',aftershow:'afterShow',release:'release',closed:'closed'}[result.lastSlot?.scene];
  if(phase) scenes.unshift(...lastSlotScenes(result.lastSlot.story,phase));
  const pinned=draft.state.records.pairFollow?.pair ?? [];
  const score=scene=>{
    const ids=new Set(scene.lines.map(l=>l.id).filter(Boolean));
    const followed=pinned.length===2 && pinned.every(p=>ids.has(p.id));
    if(scene.key?.startsWith('last-slot-')) return 110;
    if(scene===result.quarterScene || scene.key==='handshake-greeting') return 101;
    if(scene.coverReleaseId || scene.cooperation || scene.key?.startsWith('pair-curtain-')) return 100;
    if(scene.sharedSchedule && followed) return 98;
    if(scene.sharedSchedule?.part>1) return 94;
    if(scene.ensemble?.part>1 || scene.memberReturn) return 90;
    if(scene.sharedSchedule) return 80;
    if(followed) return 78;
    if(scene.ensemble?.id==='costume-loop') return 89;
    if(scene.ensemble) return 70;
    if(scene.originWeek || scene.recalls) return 85;
    if(['career','assessment'].includes(scene.key) || scene.key.startsWith('voice-')) return 72;
    return 50;
  };
  const budget=scenes.some(s=>score(s)>=70)?3:1+((week+(state.meta.seed>>>0))%3);
  const planned=state.records.singleHistory?.at(-1)?.senbatsuIds ?? [];
  const lastJob=state.records.jobHistory?.at(-1)?.memberIds ?? [];
  const pool=scenes.filter(scene=>{
    if(!scene.ensemble?.id.startsWith('member-arc-') || scene.ensemble.part!==1) return true;
    const pair=scene.memory.pair;
    if(pinned.length===2 && pinned.every(p=>pair.some(m=>m.id===p.id))) return true;
    const involved=pair.some(m=>m.id===draft.plan.memberId || planned.includes(m.id) || lastJob.includes(m.id));
    const draw=(Math.imul(Number(pair[0].id),7)+(state.meta.seed>>>0))%10;
    return draw < (involved?7:3);
  });
  const chosen=(pool.length?pool:scenes).map((scene,index)=>({scene,index,priority:score(scene)}))
    .sort((a,b)=>b.priority-a.priority || a.index-b.index).slice(0,budget)
    .sort((a,b)=>a.index-b.index).map(row=>row.scene);
  const episode = {week,date:state.meta.date,scenes:chosen,...(memberPractice?{memberPractice}:{})};
  archive.push(episode);
  result.weeklyEpisode = episode;
}
