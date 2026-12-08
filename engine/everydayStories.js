import { everydayVignettes } from './everydayVignettes.js';
import {leastShown,sceneAppearances} from './storyCasting.js';

const skills = {dance:'舞蹈', vocal:'唱功', expression:'表情', stage_presence:'舞台表現', recovery:'恢復力'};

const callbacks = {
  'count-in': { title:'今次淨係聽', prop:'phone', delay:3, dialogue:()=>[
    '今日借你部電話播伴奏，我一撳就入副歌。你聽下。',
    '好，今次練完先提你買洗衣液。我上次連自己錄低咗都唔記得。',
    '我反而記得太清楚，而家前奏一響就想起個超市。'] },
  'mirror-mark': { title:'粒星移咗半步', prop:'setlist', delay:4, dialogue:()=>[
    '上次我企錯嗰粒星仲喺度。今日我冇睇佢，由自己個交叉開始行。',
    '頭先你啱啱好行到我隔籬。留住粒星啦，下個人企錯嗰陣我哋就有得笑。'] },
  'quiet-corner': { title:'幫你留咗最靜嗰邊', prop:'phone', delay:3, dialogue:()=>[
    '上次嗰張凳一坐就吱。今日我喺佢腳底墊咗張紙，你試下坐低錄。',
    '真係靜咗喎。今次條語音開頭得返你笑嗰聲。'] },
  taiyaki: { title:'今次條尾留畀你', prop:'photo', delay:5, dialogue:()=>[
    '行過嗰檔鯛魚燒，記得我哋上次講到由邊度咬起？今次我買咗兩個。',
    '好，今次我哋各自食，睇邊個食到尾先發覺流餡。'] },
  supper: { title:'今次唔使問', prop:'phone-chat', delay:3, dialogue:first =>
    first.preferences?.sauceOnSide === first.lines[1].id ? [
      '兩個啱啱炸好。你嗰份走醬，醬包另外放。', '你冇開群組睇喎，仲記得？',
      '上次你話「另外攞包就得」，我差啲連醬都冇攞。今次我放喺紙袋面，你一眼就見到。'] : [
      '記唔記得呢條路？你上次話要行有薯仔嗰邊。','記得呀。今次食完先搭車，趁個皮仲脆。','咁我收埋電話，今日唔使睇地圖。'] },
  'chair-note': { title:'今日張凳覆得好快', prop:'letter-open', delay:4, dialogue:()=>[
    '咦，張櫈上面張紙仔，今日一早就寫咗「有呀」。','我寫㗎。上次我哋喺張紙度一問一答，今次幫你答定先。',
    '唔該。借支筆嚟，我加句「食完飯返」。費事張凳等我。'] },
  'towel-line': { title:'兩條半，定三條？', prop:'towel-open', delay:3, dialogue:()=>[
    '今日我拎返條大毛巾嚟喇。仲使唔使借你度位？','唔使。我記得兩條半。你企住終點，睇我唔望地下行一次。',
    '……啱啱好。咁今日條毛巾終於可以用嚟抹汗。'] },
};

function nextCallback(archive, week, activeIds) {
  if (archive.at(-1)?.recalls) return;
  for (const first of archive) {
    const script = callbacks[first.key];
    if (!script || week-first.week < script.delay || archive.some(s=>s.recalls?.key===first.key)) continue;
    const cast = first.lines.slice(0,2);
    if (cast.length!==2 || !cast.every(m=>activeIds.includes(m.id))) continue;
    return {key:first.key+'-return',title:script.title,prop:script.prop,background:first.background,
      detail:first.detail,recalls:{key:first.key,week:first.week,date:first.date,title:first.title},
      lines:script.dialogue(first).map((text,i)=>({id:cast[i%2].id,name:cast[i%2].name,text}))};
  }
}

export function findWeeklySurplus(goods, tick) {
  return goods?.inventory?.find(item => item.totalProduced > 0 && item.remainingUnits > item.totalProduced / 2 &&
    goods.salesLogs.some(sale => sale.projectId === item.projectId && sale.tick === tick));
}

export function recordEverydayStory(draft, state, result) {
  const archive = state.records.everydayStories ??= [];
  const week = state.meta.tick;
  const focus = state.members.byId[draft.plan.memberId];
  const roster = state.members.allIds.map(id => state.members.byId[id]);
  if (!focus || !roster.includes(focus) || roster.length < 2) return;
  const friends = roster.filter(m => m.id !== focus.id);
  const friend = friends[(week + (state.meta.seed >>> 0)) % friends.length];
  const appearances = sceneAppearances(state.records.weeklyEpisodes);
  const seniors = roster.filter(m=>m.profile.generationSort < 17);
  const ambientCast = focus.profile.generationSort < 17 && seniors.length >= 2 ? seniors : roster;
  const offset = week + (state.meta.seed >>> 0);
  const ambientLead = leastShown(ambientCast,appearances,offset);
  const ambientPartner = leastShown(ambientCast.filter(m=>m!==ambientLead),appearances,offset+1);
  const candidates = [];
  function offer(key,title,background,prop,detail,lines,actor=focus,partner=friend) {
    if (actor.id === partner.id) partner = roster.find(m=>m.id !== actor.id);
    candidates.push({key,title,background,prop,detail,week,date:state.meta.date,
      lines:lines.map((text,i)=>{const m=i%2 ? partner : actor; return {id:m.id,name:m.profile.name_ja,text};})});
  }
  const surplus = findWeeklySurplus(state.goods, draft.state.meta.tick);
  if (surplus) offer('stock','紙箱後面嗰塊鏡','20-dressing-room-a','photo',
    `《${surplus.title}》 · 餘貨 ${surplus.remainingUnits} 件`,[
      '你行過嚟兩步。再兩步。好，見到塊鏡未？','見到半邊面。另外半邊俾箱周邊遮住咗。',
      '我本來想同營運講下次訂多啲……等我先數清楚呢堆先。']);
  for (const member of [focus,...roster.filter(m=>m!==focus)]) {
    const old = draft.state.members.byId[member.id];
    const loss = Object.keys(skills).find(k=>member.attributes[k] < (old?.attributes?.[k] ?? 10));
    if (!loss) continue;
    offer('setback','鉛筆拍子','01-rehearsal-rest','towel',`${skills[loss]} ${old?.attributes?.[loss] ?? 10} → ${member.attributes[loss]}`,[
      '我想再試一次。用返上個月條片跟住做，今日總係差少少。','我幫你打拍子。你望住我支鉛筆，條片聽日先睇。',
      '……今次順啲。你支筆借我，我想喺最難嗰拍畫粒星。'],member);
    break;
  }
  const gain = Object.keys(skills).find(k=>focus.attributes[k] > (draft.state.members.byId[focus.id]?.attributes[k] ?? 10));
  if (gain) offer('progress','收工前再錄一次','02-choreography-review','phone',`${skills[gain]} ${draft.state.members.byId[focus.id].attributes[gain] ?? 10} → ${focus.attributes[gain]}`,[
    '等陣先收電話。今日練到嗰段，我想錄低。','上次你叫我錄之前數三聲，今日你自己已經入咗拍喎。',
    '原來係咁睇得出㗎。條片唔使剪，開頭你笑嗰聲都留返。']);
  const performer = [focus,...friends].find(m=>m.history?.stageLives?.some(s=>s.tick===draft.state.meta.tick && s.impact?.moraleChange>0));
  if (performer) {
    const show = performer.history.stageLives.findLast(s=>s.tick===draft.state.meta.tick && s.impact?.moraleChange>0);
    const bill = state.records.liveHistory?.find(entry => entry.eventId === show.eventId);
    const partner = roster.find(m => m.id !== performer.id && bill?.performerIds?.includes(m.id));
    if (partner) offer('encore','散場後仲哼緊','18-theater-penlights','setlist',`${show.dateKey} · 《${show.title}》`,[
      '你聽唔聽到？閂咗後台道門，個腦仲聽到尾排拍緊手。','我聽到嘅係你。由落台到依家，你一路換鞋一路哼。',
      '真係喎。今日唱尾句嗰陣，我有啲唔捨得唱完。'],performer,partner);
  }
  const outcomes = candidates.length;
  function ambientOffer(key,title,background,prop,detail,lines) {
    offer(key,title,background,prop,detail,lines,ambientLead,ambientPartner);
  }
  ambientOffer('supper','兩份可樂餅','22-akihabara-exterior','phone-chat','秋葉原 · 收工後',[
    '返車站嗰條小路有間炸物舖，個可樂餅咬開仲見到薯仔粒。你今晚行邊邊？',
    '本來行大路。依家行有薯仔嗰邊。我嗰份走醬，另外攞包就得。','記低咗。我傳個位置畀你，趁個皮仲脆一齊食。']);
  ambientOffer('umbrella','遮仔留畀邊個','29-theater-lobby-portal','towel','劇場門口 · 雨天小插曲',[
    '你把遮咁細，兩個人點行？','遮住個紙袋先。入面係我聽朝份麵包。',
    '你咁樣分優先次序都幾清楚。嚟啦，麵包行中間。']);
  for (const vignette of everydayVignettes) ambientOffer(...vignette);
  const seen = new Set(archive.map(s=>s.key));
  const freshOutcomes = candidates.slice(0,outcomes).filter(c=>!seen.has(c.key));
  const freshAmbient = candidates.slice(outcomes).filter(c=>!seen.has(c.key));
  const setting = story => story?.detail?.split(' · ')[0];
  const differentRoom = freshAmbient.filter(c=>setting(c)!==setting(archive.at(-1)));
  const pool = differentRoom.length ? differentRoom : freshAmbient;
  const pick = (Math.imul(week,2654435761) + state.meta.seed) >>> 0;
  const ambient = pool.length ? pool[pick % pool.length] : undefined;
  const follow = nextCallback(archive,week,state.members.allIds);
  const firstVisit = week===2 && !archive.some(s=>callbacks[s.key]) && freshAmbient.find(s=>s.key==='supper');
  const story = follow ? {...follow,week,date:state.meta.date} :
    firstVisit || ((week % 2 ? freshOutcomes[0] : ambient) ?? ambient ?? freshOutcomes[0]);
  if (!story) return;
  if (story.key==='supper') story.preferences = {sauceOnSide:story.lines[1].id};
  archive.push(story);
  result.everydayStory = story;
}
