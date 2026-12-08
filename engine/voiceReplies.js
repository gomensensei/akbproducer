import { TRAINING_FOCUS } from './trainingEngine.js';
import { getFmAttributes } from '../data/memberAttributeModel.js';

const skills = { dance:'舞步', vocal:'唱功', expression:'表情', stage_presence:'台上表現',
  pressure:'抗壓', consistency:'穩定性', professionalism:'專注度', fan_service:'粉絲互動',
  talk:'談話', variety_sense:'綜藝反應', sns_skill:'社交媒體', stamina:'體能', availability:'出勤能力', recovery:'恢復力' };
const talk = { stay:'我想你留低。畀多幾星期自己，之後我再聽你點諗。', prepare:'你想準備畢業，我會陪你。幾時行到嗰一步，由你話我知。' };
const choices = { ambition:[['dance','自己試副歌舞步'],['vocal','自己唱副歌尾句']], audience:[['mc','下場親自帶謝幕 MC']], ceiling:[['stay','挽留佢，再傾一次'],['prepare','支持佢準備畢業']], variety: [['host','主持一次後台訪問'],['guest','今次先做受訪嘉賓']],
  frustration: [['split','拆開一項單獨練'],['whole','再完整練一次']] };

function repliesFor(story) {
  if (!story.reply) return [];
  return [story.reply, ...(story.reply.encore ? [story.reply.encore] : []), ...(story.reply.followups ?? [])];
}

export function latestVoiceReply(story) {
  return repliesFor(story).at(-1);
}

export function voiceReplyOptions(state) {
  return (state.records.memberVoices?.stories ?? []).flatMap(story => {
    if (!Object.hasOwn(choices, story.key) || !state.members.allIds.includes(story.id)) return [];
    const member = state.members.byId[story.id];
    const attempts = repliesFor(story);
    const latest = attempts.at(-1);
    let options = choices[story.key];
    if (latest) {
      if (story.key === 'audience') {
        const completed = attempts.filter(reply => reply.curtainMc).length;
        if (completed >= 2) return [];
        options = completed ? [['mc-again','再帶一次謝幕 MC']] : [['mc','重新安排謝幕 MC']];
      } else if (story.key === 'ceiling') {
        if (latest.intent === 'leave') options = [['farewell','安排畢業公演，演出後離隊']];
        else if (latest.intent === 'stay' && attempts.length === 1) {
          options = [['stay','再傾一次留隊安排'],['prepare','再傾畢業準備']];
        } else return [];
      } else {
        if (!latest.reflectionWeek || attempts.filter(reply => reply.completed !== false).length >= 2) return [];
      }
    }
    const focus = story.key === 'ambition' ? 'technical' :
      story.key === 'frustration' ? story.focus ?? Object.keys(TRAINING_FOCUS).find(k => story.detail.startsWith(TRAINING_FOCUS[k].label)) : undefined;
    if (story.key === 'frustration' && !focus) return [];
    const attrs = getFmAttributes(member.attributes);
    const weakest = focus && TRAINING_FOCUS[focus].primary.filter(k => skills[k]).sort((a,b) => attrs[a]-attrs[b])[0];
    return options.filter(([choice]) => choice !== 'stay' || !member.contracts?.cannotPersuade).map(([choice,label]) => {
      const skill = story.key === 'ambition' ? choice : latest?.skill ?? weakest;
      const retry = latest && ['ambition','frustration','variety'].includes(story.key) ? '跟進 · ' : '';
      return {
        token:[story.week,story.id,choice].join('/'), week:story.week, id:story.id, name:story.name,
        key:story.key, choice, focus, skill, quote:talk[choice],
        label:retry + label + (story.key === 'frustration' && skill ? ' · '+skills[skill] : ''),
      };
    });
  });
}

export function settleVoiceReplies(draft, state, result, training, eventId, practice, liveId) {
  const stories = state.records.memberVoices?.stories ?? [];
  const week = state.meta.tick;
  const selected = draft.voiceReply;
  if (selected && selected.choice !== 'farewell') {
    const story = stories.find(s => s.week === selected.week && s.id === selected.id && s.key === selected.key);
    const previous = latestVoiceReply(story);
    let detail, text, curtainMc, completed;
    if (selected.key === 'ceiling') {
      detail = talk[selected.choice];
    } else if (selected.key === 'audience') {
      const show = state.schedules.calendar.find(e => e.metadata?.voiceMcId === selected.id && e.metadata?.storyWeek === week);
      const appearance = show && state.members.byId[selected.id]?.history?.stageLives?.find(s => s.eventId === show?.id);
      const quality = show?.liveSettlement?.performance?.quality;
      detail = show ? show.dateKey+' · '+show.title+(appearance ? ' · 已主持謝幕 MC · 公演評分 '+quality : ' · 未能出演') : '今週未有可安排嘅公演';
      curtainMc = appearance?.curtainMc;
      completed = Boolean(curtainMc);
      text = curtainMc ? show.dateKey+'《'+show.title+'》嗰段謝幕 MC，'+curtainMc.memory :
        '你幫我留咗謝幕嗰段，可惜嗰次未講得成。我仲想親口同尾排講聲多謝。';
    } else if (selected.key === 'variety') {
      const job = state.records.jobHistory.find(j => j.eventId === eventId);
      completed = job?.status === 'completed' && job.participantCount === 1;
      detail = completed ? job.dateKey+' · '+job.title+' · 製作品質 '+job.quality : '今次拍攝未能完整進行';
      if (!completed) text = '上次你幫我留咗拍攝個位，可惜嗰日未拍得完。我仲留住張問題卡，下次想再試。';
      else if (selected.choice === 'host') text = job.quality >= 74
        ? '你真係將張主持卡畀咗我。對方答完第一句，我冇望稿，竟然追問到落去。嗰句係我最想留喺片入面嘅。'
        : '你畀我做主持嗰次，我準備咗五條問題，成日掛住下一條。重睇先發覺，人哋第一個答案已經有嘢可以追問。';
      else text = job.quality >= 74 ? '你叫我先坐嘉賓位。主持等多一秒，我就講咗句連自己都估唔到嘅說話。輪到我問人嗰陣，我都想留嗰一秒。'
        : '嗰次做嘉賓，我一緊張就剩係答「係」。而家寫訪問稿，我會先劃走啲人哋一個字就答得完嘅問題。';
    } else {
      const skill = skills[selected.skill];
      const worked = training?.memberId === selected.id && !training.isRecoverySession && selected.skill in (training.primaryGains ?? {});
      completed = Boolean(worked);
      detail = worked ? skill+' '+practice.before.toFixed(2)+' → '+practice.after.toFixed(2) : '當週未能完成原定練習';
      const improved = worked && practice.after > practice.before;
      if (!worked) text = '你記得我嗰日圈住嗰頁。嗰堂未練得成，我留住個記號，等下次由嗰度開始。';
      else if (selected.key === 'ambition') text = '你話今次畀我'+choices.ambition.find(([choice]) => choice === selected.choice)[1]+'，真係等我做完先出聲。'+(improved ? '我自己搵到個入拍位，嗰一下先知原來冇提示都得。' : '冇人提示先發覺，我去到中間會猶豫。下次想喺嗰個位再試。');
      else if (selected.choice === 'split') text = improved
        ? '嗰日你同我淨係練'+skill+'，其他嘢擺低先。上次卡住嗰一下，今次好似順咗少少。我想試吓駁返前後兩段。'
        : '嗰堂單獨練「'+skill+'」，暫時仲未好咗。不過而家我指得出卡喺邊，唔使再由頭試到尾。';
      else text = improved ? '你叫我照舊成段練。今次去到上次圈住嗰個位，我接得返落去喇。嗰粒星可以擦走。'
        : '你陪我成段試多次，「'+skill+'」嗰度仲係過唔順。下次不如由圈住嗰格開始？';
    }
    if (previous && completed && selected.key !== 'audience') {
      if (selected.key === 'variety') {
        text = (previous.completed === false ? '上次嗰段未拍完，我今次再打開張問題卡。' :
          previous.choice === selected.choice ? '上次嗰段返去睇咗一次，今次開機我想試下唔睇足份稿。' :
            previous.choice === 'guest' ? '上次我坐嘉賓位，今次張問題卡喺我手。' : '上次係我問人，今次換我坐另一邊。') + text;
      } else {
        text = (previous.completed === false ? '上堂未練成，我仲留住嗰個記號。' :
          previous.choice === selected.choice ? '上堂嗰個位我仲記得，今次由嗰度開始。' :
            selected.key === 'ambition' ? '上次試完嗰段，今次你畀我換另一段試。' :
              selected.choice === 'split' ? '上次成段練到嗰度就卡住，今次終於可以停喺嗰格。' :
                '上次拆開練嘅一格，今次要駁返前後。') + text;
      }
    }
    const reply = { choice:selected.choice, label:selected.label, skill:selected.skill, week, date:state.meta.date, detail, text, completed };
    if (previous) (story.reply.followups ??= []).push(reply);
    else story.reply = reply;
    if (curtainMc) reply.curtainMc = curtainMc;
    result.responseReport = structuredClone(story);
    if (selected.key === 'ceiling') {
      const { morale, loyalty, graduationRisk } = state.members.byId[story.id].status;
      Object.assign(reply, { baseline:{morale,loyalty,graduationRisk}, arrangements:[] });
    }
    result.recap.push({label:story.name+' · '+selected.label, text:detail});
  }
  for (const story of stories) {
    const r = latestVoiceReply(story);
    if (story.key !== 'ceiling' || !r || r.reflectionWeek || week <= r.week || !state.members.allIds.includes(story.id)) continue;
    const m = state.members.byId[story.id];
    const performed = liveId && m.history?.stageLives?.find(s => s.eventId === liveId);
    const booking = result.seniorScene;
    const rows = r.arrangements;
    const add = (kind, description) => rows.push({week,kind,description});
    if (draft.plan.gradAction === 'persuade' && draft.plan.gradId === m.id) add('talk','你再搵我坐低傾嗰日');
    if (performed) add('stage','你排我上《'+performed.title+'》嗰晚');
    if (draft.lead?.id === m.id && eventId && state.records.jobHistory.some(j => j.eventId === eventId && j.status === 'completed' && j.participantCount === 1))
      add('shoot','你安排我拍官方節目嗰日');
    if (booking?.mentorId === m.id && ['同後輩練接咪','第一次自己撐場','獨立主持 MC'].includes(booking.title)) add('mentor','你排我同後輩一齊上台嗰晚');
    if (booking?.mentorId === m.id && booking.title === '減少公演' && booking.removedDates?.length) add('rest','你幫我推咗例行公演嗰日');
    if (draft.restDate && draft.plan.memberId === m.id) add('rest','你留畀我休息嗰日');
    if (draft.plan.careId === m.id) add('rest','你幫我安排理療嗰日');
    if (training?.memberId === m.id && !training.isRecoverySession && Object.keys(training.primaryGains ?? {}).length)
      add('practice','你排我返練習室嗰堂');
  }
  const due = stories.filter(s => state.members.allIds.includes(s.id)).flatMap(story =>
    repliesFor(story).filter(r => !r.reflectionWeek && week >= r.week+2).map(reply => ({story, reply})))
    .sort((a,b) => a.reply.week-b.reply.week)[0];
  if (due) {
    const {story, reply:r} = due;
    if (story.key === 'ceiling') {
      const s = state.members.byId[story.id].status;
      const event = r.arrangements.find(e => e.kind !== 'practice') ?? r.arrangements[0];
      const change = (s.morale-r.baseline.morale)+(s.loyalty-r.baseline.loyalty)-(s.graduationRisk-r.baseline.graduationRisk);
      const supportedWeeks = new Set(r.arrangements.filter(e => e.kind !== 'practice' || s.stamina >= 50).map(e => e.week)).size;
      const settled = supportedWeeks >= 2 && s.morale >= 70 && s.loyalty >= 50 && s.graduationRisk < 35;
      const stay = settled || s.graduationRisk < 20 || (s.morale >= 50 && s.loyalty >= 45 && change + Math.min(2,supportedWeeks)*5 >= 6);
      r.intent = stay ? 'stay' : 'leave';
      const opening = r.choice === 'stay' ? '你嗰日叫我畀多幾星期自己，我有認真諗。' : '你嗰日話幾時準備好，由我話你知。我今日想答你。';
      const memory = event ? '第 '+event.week+' 週，'+event.description+'，我返去又翻開本手帳。' : '呢幾週照平時咁過，到收工搭車我先有時間問自己。';
      const feeling = s.stamina < 30 ? '近排換完衫坐低，我成日想抖耐啲。' : s.morale < 50 ? '以前收工會一路哼歌返去，近排少咗。' : '';
      r.text = opening+memory+feeling+(stay ? '我發覺自己仲會諗下一場想點唱。畢業嘅事，我想放低一陣，再留低試吓。' : '我諗到最後，最想好好唱嘅係道別嗰場。我仲係想畢業。可以開始排公演喇。');
    }
    r.reflectionWeek = week;
    result.voiceReflection = structuredClone(story);
  }
}
