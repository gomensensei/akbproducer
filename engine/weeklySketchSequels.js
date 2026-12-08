function lunchDialogue(first, lead) {
  const previous = first.lunchMorale;
  const current = lead.status.morale;
  if (!Number.isFinite(previous) || !Number.isFinite(current)) {
    return ['你帶咗收音機嚟呀？上次我哋兩個聽交通消息，聽到食完飯都冇轉台。',
      '記得。今日你想聽邊台？','開住先。我帶咗兩隻煎蛋，你揀一隻。'];
  }
  if (current > previous) {
    return ['上次食飯，你陪我聽成節交通消息。今日畀我報吖：筷子去炸雞嗰條路，嚴重擠塞。',
      '收到。上次都係我搵嘢播，今日你連路況都有得報。','係呀，今日有心情講嘢。熄細聲少少吖，我想聽埋你今日點。'];
  }
  if (current < previous) {
    return ['交通消息就嚟播喇。今日個心比上次仲亂。食完飯可唔可以陪我坐多陣？',
      '得。我都記得上次你話，聽吓邊度塞車就夠。','嗯。今日聽埋天氣先返去，好嗎？'];
  }
  return ['又係呢把聲。上次一齊食飯，佢都係由首都高速開始報。','記得。今日想轉去聽歌，定留喺呢度？',
    '留喺呢度啦。我今日都係想靜靜哋食，不過想坐你隔籬。'];
}

function latestAppearance(member, firstWeek, currentWeek) {
  // A stage history entry carries the tick at the start of its performance week.
  return member.history?.stageLives?.findLast(show=>show.tick >= firstWeek && show.tick < currentWeek && show.title && show.dateKey);
}

function displayDialogue(first, lead, state) {
  const item = state.goods?.inventory?.find(row=>row.projectId === first.stock?.projectId);
  if (item && first.stock && item.soldUnits > first.stock.soldUnits) {
    return [`你記唔記得上次我隻手遮住《${item.title}》個價錢牌？嗰日之後又賣咗 ${item.soldUnits-first.stock.soldUnits} 件。`,
      '記得。今日企遠少少睇，冇人擋住，連我都見到幾多錢。','你企嗰度先。我想影低你見到嘅角度，畀下次擺檔嗰個睇。'];
  }
  return ['上次你扮客人，我先知隻手一路遮住價錢牌。今日我企出面，你擺一次畀我睇吖。',
    '得。你企到隊尾嗰邊先講。','件貨見到，價錢都見……你個名牌反轉咗。','客人望得幾仔細喎。'];
}

function openingValue(member, stat) {
  return member?.attributes?.[stat] ?? member?.status?.[stat];
}

function improved(first,member,stat) {
  return Number.isFinite(first.openingValue) && openingValue(member,stat) > first.openingValue;
}

export function rememberSketchOpening(scene, member, surplus) {
  const stat = sequels.get(scene.key)?.stat;
  const value = openingValue(member,stat);
  if (stat && Number.isFinite(value) && !Number.isFinite(scene.openingValue)) scene.openingValue = value;
  if (scene.key === 'radio-lunch' && !Number.isFinite(scene.lunchMorale) && Number.isFinite(member?.status?.morale)) {
    scene.lunchMorale = member.status.morale;
  }
  if (scene.key === 'counter-display' && !scene.stock && surplus?.projectId) {
    scene.stock = {projectId:surplus.projectId,soldUnits:surplus.soldUnits};
  }
}

const sequels = new Map([
  ['hummed-harmony', {delay:3, title:'水煲休息一堂', stat:'vocal', dialogue:(first,lead)=>[
    '上次我哋唱到一半，個水煲搶咗和音。今次我斟定凍水，你起音吖。',
    '啦——我停喺呢個音，你把聲自己行落去得唔得？',
    improved(first,lead,'vocal') ? '得。你頭先收咗聲，我嗰句仲企得穩。原來冇水煲幫手都得。' :
      '等陣，借多一次個起音。嗰句我想自己搵，唔好咁快揭盅。']}],
  ['one-elbow', {delay:3, title:'今次影闊少少', stat:'dance', dialogue:(first,lead)=>[
    '你手機仲有冇上次淨係影我右手踭嗰段？我想兩段拍住睇。','有。上次你一轉身，我成個畫面都要跟住隻手走。',
    improved(first,lead,'dance') ? '睇，今次到第四拍先收，冇咁早縮。可唔可以影闊少少？我想望埋對腳。' :
      '停喺呢格先。兩段都係呢度縮手。我想喺你部機貼粒點，下次手踭掂到粒點先收。']}],
  ['mirror-cover', {delay:4, title:'條毛巾留半邊鏡', stat:'expression', dialogue:(first,lead)=>[
    '上次遮住鏡唱，你估到我喺度忍笑。今日你背住塊鏡，我唱畀你一個睇。',
    improved(first,lead,'expression') ? '今次你一抿嘴我就識喇。你唱完先笑啦，你一笑我都頂唔順。' :
      '等陣。你一路望我估中未，我剩係見到你心急。你當我冇喺度，唱多句吖。',
    '咁條毛巾唔掛喇，畀你揸住。你估到就舉旗。']}],
  ['applause-gap', {delay:3, title:'一個觀眾嘅座位', dialogue:(first,lead,state,week)=>{
    const show = latestAppearance(lead,week,state.meta.tick);
    return [show ? `${show.dateKey} 嗰場《${show.title}》落幕嗰陣，我又諗起上次剩係講畀你聽嗰半句。` :
      '上次喺台側，你話得一個觀眾都可以講埋嗰半句。我返去將句「多謝」寫低咗。',
      '咁我坐返上次個位。今日多謝啲咩？','多謝你冇幫我接句尾。原來有人肯等，我就講得完。'];
  }}],
  ['folded-fan', {delay:4, title:'扇背留兩隻字', dialogue:(first,lead,state,week)=>{
    const show = latestAppearance(lead,week,state.meta.tick);
    return [show ? `去到《${show.title}》嗰晚，我仲記得之前放喺膝頭、寫住「好聽」嗰把扇。` :
      '你上次問我把扇寫咩，我一路淨係答你「好聽」。我而家先諗到自己想回咩。',
      '如果淨係可以寫兩隻字呢？','「收到」。人哋等到燈光先舉，我想佢知我真係睇到。'];
  }}],
  ['laces-bench', {delay:3, title:'出門前望一眼', stat:'stamina', dialogue:(first,lead)=>[
    '上次你幫我頂住道門，我差啲着室內鞋返屋企。今日你估我第一樣望咩？',
    '對腳。你仲特登伸咗一隻出嚟畀我睇。',
    improved(first,lead,'stamina') ? '係呀，今次換好仲有力行返轉頭。到我頂門，你慢慢嚟。' :
      '換啱喇。不過我都想坐低綁。你行先，到街口幫我睇吓班車到未。']}],
  ['alarm-break', {delay:4, title:'六點半嗰個名', stat:'stamina', dialogue:(first,lead)=>[
    '上次鬧鐘響，我瞓返都仲攞住隻襪。我改咗六點半嗰個鬧鐘名。','叫做「放低隻襪」？',
    improved(first,lead,'stamina') ? '叫「睇清楚今日安排」。今朝我精神好，撳熄咗，仲記得將兩隻襪配返對。' :
      '差唔多。「先睇更表，再開櫃桶」。今日睇完，發覺最想留喺床嗰個係我。']}],
  ['receipt-smile', {delay:3, title:'矇嗰張做封面', stat:'morale', dialogue:(first,lead)=>[
    '我翻到上次嗰張相。你蹲低笑到淨係影到半邊面，我反而一直冇刪。','仲睇得出係我咩？',
    improved(first,lead,'morale') ? '你一問我又想笑。企埋嚟吖，今日影多張，今次到你揸機。' :
      '睇得出。今日唔影喇，我想留返嗰張。見到你隻手仲掩住嘴，我就記得當時笑緊乜。']}],
  ['unsealed-envelope', {delay:4, title:'信紙下面留一行', stat:'loyalty', dialogue:(first,lead)=>[
    '上次嗰個信封我帶咗嚟。你話可以幫我入箱，今日都仲得唔得？','得。你想我睇埋入面，定淨係陪你行過去？',
    improved(first,lead,'loyalty') ? '陪我行過去就得。今次我簽咗名，最尾仲留咗一行，畀對方覆我。' :
      '陪我行一段先。個信封我想自己揸住。行到箱前面，我再決定。']}],
  ['door-nameplate', {delay:4, title:'兩隻手喺中間撞到', stat:'loyalty', dialogue:(first,lead)=>[
    '你仲記唔記得上次黐成員表，你由最底開始，我由最頂開始？','記得。去到中間我哋兩隻手撞到，嗰行反而冇撳實。',
    improved(first,lead,'loyalty') ? '今日我帶咗卷膠紙。今次黐埋中間嗰行，我想成張表都留得耐啲。' :
      '我帶咗細夾。你夾一邊，我夾一邊。下次換紙，邊個嚟都拆得到。']}],
  ['counter-display', {delay:4, title:'由隊尾望過嚟', dialogue:displayDialogue}],
  ['quiet-lift', {delay:3, title:'今次有人撳樓層', dialogue:()=>[
    '上次我對住部空𨋢練講嘢，練到搭返落地下。你今日可唔可以幫我撳樓層？',
    '撳咗喇。我望住個掣，你當我唔喺度。','唔使擰轉面。今次我就係想練畀一個人聽。']}],
  ['shop-voice', {delay:3, title:'讓個門鐘響完', dialogue:()=>[
    '到返呢間喇。上次我跟住門鐘嗌歡迎光臨，講好今次你行先㗎。','叮噹。你睇，老闆都望住你等緊。',
    '……老闆，唔該兩個飯糰。','做客做到落單，恭喜。']}],
  ['ceiling-stars', {delay:4, title:'畫返低嗰條魚', dialogue:()=>[
    '我畫咗嗰排燈畀你。由門口嗰盞開始連，今次你見唔見到條金魚？','見到。魚尾嗰兩筆你自己加㗎喎。',
    '係。我驚你又話似餃子。','你張紙摺埋嗰下先最似餃子。']}],
  ['cup-sleeve', {delay:3, title:'杯套入面嘅回信', dialogue:()=>[
    '上次寫喺杯套入面嗰句「辛苦晒」，今日有人將個杯套反摺好，放返我個位。',
    '入面多咗啲咩？','一隻碟同兩隻杯，下面寫「下次一齊」。我估係約我飲茶。','咁你覆佢啦。畫多件蛋糕落去。']}],
  ['blind-earphones', {delay:4, title:'左耳要再考一次', dialogue:()=>[
    '耳筒調轉晒。上次我次次揀左邊，今日用同一隻耳逐副聽。','咁揀邊副？',
    '停歌先。我聽到你一路喺隔籬忍笑，副副都似有和音。','得。今次我出門口，你揀完敲兩下。']}],
  ['last-train-note', {delay:3, title:'第三班隔籬畫隻碗', dialogue:()=>[
    '銀包張時間表俾你見過之後，我將「千祈唔好畀佢見到」嗰行摺咗入去。',
    '唔使揭。我淨係想問，今日有冇時間食碗麵？','有呀。你睇返張紙背面，我今次連間麵舖幾點收都寫埋。']}],
  ['ginger-soba', {delay:3, title:'先舀半羹湯', dialogue:()=>[
    '上次我飲你碗底嗰啖薑湯，辣到講唔出句多謝。今次你未攪之前借半羹嚟吖。',
    '畀你。我幫你留埋最後半羹，睇下爭幾遠。','唔使留尾嗰啖。我隻頸記得。']}],
  ['oden-radish', {delay:4, title:'今次個蓋閂得實', dialogue:()=>[
    '今日老闆見到我，未問就舉起把刀。我話切啦，上次真係要你揸住個蓋先食到。',
    '咁而家有兩舊，邊舊你嘅？','細嗰舊。大嗰舊係你上次喺舖頭門口，單手拎住個蓋嗰份人工。']}],
  ['ramune-marble', {delay:3, title:'樽頸轉半圈', dialogue:()=>[
    '今次我買到波子汽水第一下就識轉個樽。你聽，飲咗成啖都冇嗰聲「咯」。',
    '你終於贏到粒波喇。','但我飲完又特登搖咗一下。少咗嗰聲，總覺得未飲完。']}],
  ['capsule-change', {delay:4, title:'三隻枕頭點排', dialogue:()=>[
    '上次借你個一百円，還返畀你。嗰三隻扭蛋枕頭，我終於知點擺。',
    '你扭到隻瞓覺貓喇？','未。我將佢哋並埋一齊，手機橫放上去，啱啱好睇練習片。','咁隻貓嚟咗都要排期用張床。']}],
  ['word-chain', {delay:3, title:'今次俾你先出', dialogue:()=>[
    '上次你出飯糰，一個「糰」字困住我成堂。今日掉轉，你先出。','好。豆腐。',
    '腐皮。尋日食烏冬諗到㗎。','皮蛋。掂喎，我哋今次講到可以叫餸。']}],
  ['camera-timer', {delay:3, title:'背脊嗰張留做頭一格', dialogue:()=>[
    '上次張自拍淨係影到我個背脊。今日我一撳就行埋你度，你見我回頭就叫住我。',
    '唔使叫。我開咗連拍。你回頭、行返嚟、企定，三張都有。','唔好刪頭嗰兩張。咁樣逐張揭，我終於行到你隔籬。']}],
  ['zipper-thread', {delay:3, title:'剪低嗰截線', dialogue:()=>[
    '我今日經過個櫃桶會自動縮手。上次你條拉鏈拉埋我隻袖，嗰兩步我仲記得。',
    '你望吓個拉鏈頭。我穿咗條短繩，依家唔使貼住人哋件衫都拉得到。','咦，隻色咁熟口面。','我自己件衫嗰條線嚟㗎。你隻袖今次可以放心。']}],
  ['fridge-thursday', {delay:3, title:'淺藍盒上面畫隻眼', dialogue:()=>[
    '雪櫃又有個淺藍盒。上次差啲幫對冰墊落豉油，我今次睇清楚，個蓋畫咗隻眼。',
    '我畫㗎。放飯嗰個畫咗隻嘴，一眼分得清。','兩個盒疊埋好似有塊面，開雪櫃嗰下我同佢講咗早晨。']}],
  ['umbrella-choir', {delay:4, title:'遮柄上面個歌名', dialogue:()=>[
    '你把遮今日冇唱歌喎。上次喺遮架響嗰首，我返去一路哼但唔記得最後兩粒音。',
    '隻手錶戴返喺手喇。嚟，我播一次個鬧鐘畀你聽。','啊，原來尾音係向下。','你識唱，下次出門口你唱畀我聽，我就記得攞遮。']}],
  ['dry-stamp', {delay:4, title:'歪框隔籬嗰頁', dialogue:()=>[
    '你睇，上次用印仔蓋冚出嚟嗰個歪圈，我真係留住咗。今日嗰頁我想你幫我印。',
    '好。今次我分得清邊個係蓋，包你正中。','慢住，印偏少少吖。兩頁攤開，兩個印好似靠埋一齊睇嘢。']}],
  ['radio-lunch', {delay:3, title:'午飯時間嘅路況', dialogue:lunchDialogue}],
  ['piano-key', {delay:4, title:'今日粒糖放邊度', dialogue:()=>[
    '今日想唔想試吓自己搵中央 C？我望過，琴面冇糖。','我將粒薄荷糖擺咗入口袋。嗱，兩隻黑鍵左邊，呢粒。',
    '啱喇。今次我聽得清清楚楚。','咁我可以拆糖紙喇。頭先一路忍住，驚你以為我又要喺琴度做記號。']}],
  ['bakery-tongs', {delay:3, title:'今日買幾多個', dialogue:()=>[
    '你攞鉗之前講定先，今日買幾多個？上次你夾咗兩下，我真係攞咗兩個。','今日一個。我隻手點郁你都唔好理。',
    '咦，你夾咗兩個落盤喎。','第二個係請你嘅。今次我講到明喇。']}],
]);

function samePair(first, second) {
  const [lead, partner] = first.lines;
  return lead?.id && partner?.id && lead.id !== partner.id &&
    second.lines[0]?.id === lead.id && second.lines[1]?.id === partner.id;
}

export function nextWeeklySequel(archive, state) {
  const last = archive.at(-1);
  const sequelLastWeek = last?.week === state.meta.tick-1 && last.scenes.some(scene=>scene.originWeek != null);
  const seen = new Map();
  for (const episode of archive) {
    for (const scene of episode.scenes) {
      if (scene.originWeek == null) continue;
      if (!seen.has(scene.originKey)) seen.set(scene.originKey,[]);
      seen.get(scene.originKey).push(scene);
    }
  }
  for (const episode of archive) {
    for (const first of episode.scenes) {
      const script = sequels.get(first.key);
      // Keep a quiet week between returns unless an older pair is already waiting.
      if (!script || state.meta.tick - episode.week < script.delay + (sequelLastWeek ? 2 : 0)) continue;
      const [lead, partner] = first.lines;
      if (!lead?.id || !partner?.id || lead.id === partner.id ||
          ![lead.id,partner.id].every(id=>state.members.allIds.includes(id))) continue;
      if (seen.get(first.key)?.some(scene=>samePair(first,scene))) continue;
      const lines = script.dialogue(first,state.members.byId[lead.id],state,episode.week).map((text,index)=>{
        const speaker = index % 2 ? partner : lead;
        return {id:speaker.id, name:speaker.name, text};
      });
      return {key:first.key+'-sequel',title:script.title,background:first.background,lines,...(first.prop ? {prop:first.prop} : {}),
        originWeek:episode.week,originKey:first.key,detail:'續第 '+episode.week+' 週《'+first.title+'》'};
    }
  }
}

export function journalScenePairs(archive = []) {
  const byWeek = new Map(archive.map(episode=>[episode.week,episode]));
  const pairs = [];
  for (const episode of archive) {
    for (const sequel of episode.scenes) {
      if (sequel.originWeek == null) continue;
      const origin = byWeek.get(sequel.originWeek);
      const first = origin?.scenes.find(scene=>scene.key===sequel.originKey && samePair(scene,sequel));
      if (first) pairs.push({origin,first,episode,sequel});
    }
  }
  return pairs.reverse();
}
