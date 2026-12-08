import {selectionScripts,songScripts,workScripts,rehearsalEndings,soloCoverEndings} from './memberArcScripts.js';
import {collectStoryWeeks,isPlayerTheaterShow,latestPlayerSingle,pairSongPlacement,placedSong} from './storyWeeks.js';

export const memberArcs = selectionScripts.flatMap((script,i)=>[
  {axis:'selection',...script,withoutRelease:rehearsalEndings[i]},{axis:'song',...songScripts[i]},{axis:'work',...workScripts[i]},
]);

export function memberArcDates(index,term) {
  const long = term === 156;
  const start = long ? 32+Math.floor(index*82/30) : 14+Math.floor(index/2);
  return [start,start+(long?18:9),start+(long?43:21)];
}

function readChoices(state,first,previous,draft) {
  const {pair,start}=first.memory;
  const opening={memory:{pair},chapterWeek:start,chapterDate:first.chapterDate};
  const book=collectStoryWeeks(state,opening,previous.memory.book,state.meta.tick,draft);
  const release=latestPlayerSingle(state,start);
  // A pair keeps rehearsing its named track, even if another single comes out.
  const record=previous.memory.track ?? first.memory.track ?? release;
  const track=record && {title:record.title,settledAtTick:record.settledAtTick};
  const placement=pairSongPlacement(state,track,pair,start);
  const selected=pair.map(p=>Boolean(release?.senbatsuIds?.includes(p.id)));
  const filmed=pair.map(p=>Object.values(book.weeks).some(w=>w.mic?.id===p.id));
  const selection=selected.every(Boolean)?0:selected[0]?1:selected[1]?2:3;
  const song={opening:0,middle:1,encore:2,omitted:3,unheard:3}[placement];
  const work=filmed.every(Boolean)?2:filmed[0]?0:filmed[1]?1:3;
  return {book,track,selection,song,work,placement,release:release?.title,center:release?.centerId};
}

const rooms={selection:'21-dressing-room-b',song:'34-theater-stage-left',work:'20-dressing-room-a'};
function exchange(pair,text) {
  // Player-named titles in the first line may themselves contain a vertical bar.
  const cut=text.lastIndexOf('|');
  return [{...pair[0],text:text.slice(0,cut)},{...pair[1],text:text.slice(cut+1)}];
}
function remember(axis,c) {
  if (axis==='selection' && c.release) return [
    '《'+c.release+'》張名單，我頭先畀你揭摺痕嗰頁，兩個名都喺度。',
    '《'+c.release+'》印咗我個名，你嗰個位我用手指搵咗一次先肯摺埋。',
    '《'+c.release+'》上面得你個名，我拎住張紙，諗緊應唔應該叫你過嚟睇。',
    '《'+c.release+'》張名單由頭睇到尾，都冇輪到我哋。'][c.selection];
  if (axis==='song' && c.track && c.placement!=='unheard') return [
    '《'+c.track.title+'》排第一首，我企定就要開口。',
    '《'+c.track.title+'》之前仲唱緊另一首，聽到個過門我先望你。',
    '嗌完安可我哋先返出去唱《'+c.track.title+'》，我行慢咗少少等你。',
    '我哋嗰場曲順冇《'+c.track.title+'》。張譜仲夾喺我個袋入面。'][c.song];
  if (axis==='work' && c.work!==3) return [
    '自己錄完先發現，平時我一停低，等緊嘅原來係你接落去。',
    '今次你自己錄，我想問你，冇人喺側邊接嘴嗰陣，你舒服啲定緊張啲？',
    '我哋分開各自開過機，再坐返埋一齊，好似兩個人都有一日未同對方講。'][c.work];
}

export function memberChapters(state,archive,draft) {
  const {tick:week,maxWeeks,date}=state.meta;
  if (![52,156].includes(maxWeeks)) return [];
  const due=memberArcs.map((arc,i)=>({arc,dates:memberArcDates(i,maxWeeks)})).filter(item=>item.dates.includes(week));
  if (!due.length) return [];
  const histories=new Map();
  for (const e of archive) for (const scene of e.scenes) {
    const id=scene.ensemble?.id;
    if (!id?.startsWith('member-arc-')) continue;
    if (!histories.has(id)) histories.set(id,[]);
    histories.get(id).push(scene);
  }
  const scenes=[];
  for (const {arc,dates} of due) {
    const id='member-arc-'+arc.lead, past=histories.get(id) ?? [], last=past.at(-1);
    const part=dates.indexOf(week);
    if (last?.chapterWeek===week || last?.memory.ended || (!last && part===2)) continue;
    const pair=past[0]?.memory.pair ?? [arc.lead,arc.partner].map(id=>{
      const profile=state.members.byId[id]?.profile;
      return {id,name:profile?.name_zh_hk || profile?.name_ja};
    });
    const present=pair.filter(p=>p.name && state.members.allIds.includes(p.id));
    let lines, ended=false, memory={pair,start:past[0]?.chapterWeek ?? week};
    if (present.length<2) {
      if (!last) continue;
      ended=true;
      lines=[{name:'舞台監督阿甘',text:'《'+arc.title+'》嗰頁夾返好。呢份係佢哋兩個一齊練嗰時寫嘅。'},
        present.length?{...present[0],text:'留返另一邊空住。我想記住嗰陣係同邊個講。'}:{name:'場務',text:'我照原本兩個名入檔。'}];
    } else if (!last) {
      const r=latestPlayerSingle(state,0);
      if (r) memory.track={title:r.title,settledAtTick:r.settledAtTick};
      lines=exchange(pair,arc.opening);
    } else {
      const c=readChoices(state,past[0],last,draft);
      Object.assign(memory,{book:c.book,track:c.track,route:c[arc.axis]});
      if (part===1) {
        lines=exchange(pair,arc.turn);
        if(arc.lead==='1') {memory.coverNotes=true; memory.coverSoloPromises=true; memory.firstShootWhisper=true;}
        if(arc.lead==='3' && c.track) lines[0].text='《'+c.track.title+'》嗰個開頭，我仲想試一次。'+lines[0].text;
        const evidence=remember(arc.axis,c);
        if (evidence) lines.unshift({...pair[0],text:evidence});
        // Only recall a conversation this speaker actually took part in.
        // The third member heard the story from her colleague, not offstage.
        const earlier=[...histories.values()].map(chapters=>chapters.at(-1)).find(s=>
          s.ensemble.id!==id && s.chapterWeek<week && s.memory.route!==undefined &&
          s.lines.some(l=>l.id===pair[1].id) && !s.lines.some(l=>l.id===pair[0].id));
        if (earlier) {
          const other=earlier.memory.pair.find(p=>p.id!==pair[1].id);
          const echo=earlier.lines.findLast(l=>l.id===other.id);
          if (echo) {
            const quote=earlier.memory.coverNotes?echo.text.split('。')[0]+'。':echo.text;
            const recollection={...pair[1],text:'我上次同'+other.name+'練完，佢同我講：「'+quote+'」我今日嚟之前仲諗緊。'};
            if(['1','3','5'].includes(arc.lead)) lines.unshift(recollection);
            else lines.push(recollection);
          }
        }
      } else {
        ended=true;
        const ending=arc.axis==='selection' && !c.release ? arc.withoutRelease : arc.endings[c[arc.axis]];
        lines=exchange(pair,ending);
        // A second axis can change the conversation even with the same main ending.
        const other={selection:'work',song:'selection',work:'song'}[arc.axis];
        const extra=remember(other,c);
        if (extra) lines.unshift({...pair[0],text:extra});
        if (arc.axis==='selection' && c.selection===0 && pair.some(p=>p.id===c.center)) {
          const center=pair.find(p=>p.id===c.center);
          lines.push({...center,text:'嗰日我由中間望過去，你喺隔籬做返我哋練嗰一下，我即刻認得。'});
        }
        if (last.memory.route!==undefined && last.memory.route!==memory.route) {
          // Quote their actual earlier rehearsal, with the original speaker.
          const reply=last.lines.find(l=>l.id===pair[1].id && !l.text.startsWith('我上次同'));
          if(reply) lines.push({...pair[0],text:'上次你話「'+reply.text+'」我有記住。今日聽落又有啲唔同。'});
        }
        if(last.memory.coverNotes && !archive.some(e=>e.scenes.some(s=>s.memberReturn===arc.lead && !s.coverStillSealed))){
          const project=[state.singles?.currentProject,...(state.singles?.queuedProjects ?? [])].find(p=>{
            const match=/^v2_full_week_single_(\d+)$/.exec(p?.id ?? '');
            return match && Number(match[1])>=dates[1] && Number(match[1])<week && p.phase!=='completed';
          });
          if(project) lines=exchange(pair,'《'+project.title+'》仲未出街。張試相畀我夾到翹晒角，我忍住冇反轉呀。|畀我睇吓個角？得啦，淨係睇個角。到開碟嗰日先畀你揭。');
        }
        if(last.memory.coverSoloPromises){
          const opened=archive.flatMap(e=>e.scenes).find(s=>s.memberReturn===arc.lead && s.coverReleaseId && !s.coverStillSealed);
          const release=opened && state.records.singleHistory?.find(r=>r.id===opened.coverReleaseId);
          const [a,b]=pair.map(p=>release?.senbatsuIds.includes(p.id));
          if(a && !b && last.memory.firstShootWhisper) lines=exchange(pair,'張試相背面嗰句你而家記得未？|記得喇。以後我影相笑唔出，到你喺我耳邊講「笑畀我睇就得」。');
          else if(a && !b) lines=exchange(pair,'《'+release.title+'》張試相你仲留住？我依家一撥頭髮，你就笑。|嗰日你搵唔到我隻手，扮撥頭髮，仲畀攝影師讚你自然。你張紙一早寫低會咁做，我點忍得住呀。');
          if(b && !a) lines=exchange(pair,'《'+release.title+'》封套嗰個圈，我用膠套隔住畫㗎。除低個套，尾指嗰個勾就剩返我哋兩個識。|唔好擦，個勾係我留畀你，個圈係你覆畀我。');
        }
      }
    }
    memory.ended=ended;
    const clue={selection:'留意下一張單曲邊個有份。',work:'個人節目由邊個完成，兩個人都記得。',
      song:memory.track?'佢哋等緊一齊唱《'+memory.track.title+'》；開場、中段同安可各有下文。':'下一張單曲同兩人同場嘅曲順會留低痕跡。'}[arc.axis];
    scenes.push({key:id+'-'+part,title:arc.title,detail:pair.map(p=>p.name).join(' × '),chapterDate:date,chapterWeek:week,
      background:rooms[arc.axis],lines,memory,ensemble:{id,title:pair[0].name+' · '+arc.title,part:past.length+1},
      journalHint:ended?'':clue+' 第 '+dates[part+1]+' 週再見。'});
  }
  return scenes;
}

// Settle the question once, on the first relevant completed booking after act two.
export function memberReturnScenes(state,archive) {
  const week=state.meta.tick, scenes=[];
  for(const [index,arc] of memberArcs.slice(0,3).entries()){
    const [,mid,end]=memberArcDates(index,state.meta.maxWeeks);
    if(week<=mid || (week>=end && arc.axis!=='selection')) continue;
    const chapters=archive.find(e=>e.week===mid)?.scenes ?? [];
    const turn=chapters.find(s=>s.key==='member-arc-'+arc.lead+'-1' && !s.memory.ended && s.ensemble?.part===2);
    if(!turn || archive.some(e=>e.scenes.some(s=>s.memberReturn===arc.lead && !s.coverStillSealed))) continue;
    const pair=turn.memory.pair;
    if(!pair.every(p=>state.members.allIds.includes(p.id))) continue;
    let words,coverReleaseId,coverStillSealed=false;
    if(arc.axis==='selection'){
      const release=latestPlayerSingle(state,mid);
      if(!release || release.settledAtTick!==week-1) continue;
      // Keep a promise made during the arc when the production queue runs past its last chapter.
      if(week>=end && (!turn.memory.coverNotes || Number(release.id.split('_').at(-1))>=end)) continue;
      const [a,b]=pair.map(p=>release.senbatsuIds.includes(p.id));
      if(turn.memory.coverNotes){
        coverReleaseId=release.id;
        const next='《'+release.title+'》';
        if(turn.memory.coverSoloPromises){
          coverStillSealed=!a && !b;
          if(coverStillSealed && archive.some(e=>e.scenes.some(s=>s.coverStillSealed))) continue;
          const route=a ? (b?0:1) : (b?2:3);
          words=soloCoverEndings[route](next);
          if(turn.memory.firstShootWhisper && a && !b) words=next+'畀你拆。我最後嗰張笑到一高一低膊，攝影師偏偏揀咗佢。你反轉張試相吖。|「你唔使笑畀部機睇，笑畀我睇就得。」傻㗎，我第一次講嗰陣係驚你喊。你今次自己對住部機講返，原來今次我唔喺度，你都仲係笑畀我睇。';
        } else words=a ? (b?'攞到'+next+'喇，交換。你寫「今次可唔可以到你托我一下？」你早講吖，影嗰陣我見你捏住裙邊，好想伸手。|你張寫「唔使托，我想拖」。你放低隻手，我就勾住你尾指。封套裁走咗對手，但你睇我哋笑成點。':
          '你拆咗'+next+'先啦。我影嗰日真係冇搵你隻手，望實個鏡頭，心諗第一個畀你睇。|你背面寫「唔使托，我想拖」。張相入面你伸隻手落去，我以為係擺姿勢。沙穂，下次唔使等影相㗎。'):
          (b?'我攞到'+next+'，第一眼就見到你捏住裙邊。以前成日以為你隻手好定，原來係忙住托我。|我寫嗰句係「今次可唔可以到你托我一下？」算你有望到我。張碟你拎住先，等我騰隻手出嚟。':
          next+'出咗，我哋兩個都唔喺封套。我頭先差啲偷睇你張試相。|我都係。攝返入套先啦，我想有一日係你親手反轉畀我睇。');
      } else words=a ? (b?'影《'+release.title+'》嗰張封套，我差啲伸手搵你。你企喺度，但隻手收咗喺背後。|你自己鬆咗膊頭先望我。我張相笑到見牙，就係嗰下囉。':
        '影《'+release.title+'》之前我摸到自己隻踭，一放低就影咗。原來唔使有人提，我都記得。|張相畀我睇吓。你以前會側一側身搵我，今次對眼係望正個鏡頭。'):
        (b?'《'+release.title+'》張封套你帶咗返嚟？我一眼就認到你隻手。|今次到我一個入鏡，先發現我一直望住你先識得鬆手。':'《'+release.title+'》張封套冇我哋兩個。練習室嗰張相你仲留唔留？|留。我想睇嘅係你隻手，又唔係張碟。');
    }else if(arc.axis==='song'){
      const track=turn.memory.track ?? latestPlayerSingle(state,mid);
      if(!track) continue;
      const placements=(state.records.liveHistory ?? []).filter(s=>s.tick===week-1 && s.tick>track.settledAtTick &&
        isPlayerTheaterShow(s) && pair.every(p=>s.performerIds?.includes(p.id)))
        .map(s=>placedSong(Array.isArray(s.setlist)?s.setlist:String(s.setlist || '').split(/\r?\n/).filter(Boolean),track.title));
      const placement=placements.findLast(position=>position!=='omitted');
      if(!placement) continue;
      words={opening:'用《'+track.title+'》開場，幕後面靜到我聽得見你個「慢」字。今次我淨係吸咗一啖氣。|我仲未郁隻手你就開口喇。下次我都想聽吓唔出聲會點。',
        middle:'《'+track.title+'》夾喺中間，我上一首仲喘緊，點聽到你講咩呀。|所以我企定咗等你呼返嗰啖氣。你一望過嚟，我就知可以入。',
        encore:'安可出去唱《'+track.title+'》嗰下，我一個字都聽唔到。係望到你個嘴慢慢講「慢」，我先冇搶早入。|你開口之前仲有時間望我笑。以後嘈到聽唔清，我都識同你講嘢喇。'}[placement];
    }else{
      const job=state.records.jobHistory.findLast(j=>j.tick===week-1 && j.eventId?.startsWith('v2_full_week_content_') && j.status==='completed' && j.participantCount===1 && pair.some(p=>j.memberIds.includes(p.id)));
      if(!job)continue;
      words=job.memberIds.includes(pair[1].id)?'頭先睇你自己錄嗰段，我聽到你停咗一下，以為下一秒就會剪。|紅燈仲著，我就對住部機講：「有以，你睇到呢度可以笑喇。我講完喇。」點知笑先嗰個係我。':
        '今次到我自己錄，靜嗰一下我先知點解你成日等熄機。最尾我話「等陣，我仲想講少少」。|呢句平時係我收機先敢講㗎。我播咗兩次。最鍾意你講完「等陣」，真係由得部機等你。';
    }
    if(words) scenes.push({memberReturn:arc.lead,...(coverReleaseId?{coverReleaseId}:{}),...(coverStillSealed?{coverStillSealed:true}:{}),key:turn.key+(coverStillSealed?'-sealed':'-return'),title:arc.title,detail:turn.detail,chapterDate:state.meta.date,chapterWeek:week,background:rooms[arc.axis],lines:exchange(pair,words)});
  }
  return scenes;
}
