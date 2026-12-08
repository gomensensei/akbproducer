const rehearsal = '26-rehearsal-formation';
const dressingRoom = '20-dressing-room-a';
const stageDoor = '27-backstage-doors';
const releaseDesk = '10-release-week';

function opening(story, junior, incumbent) {
  const source = story.source ?? {};
  const show = source.title ? '《' + source.title + '》' : '嗰場公演';
  let memory = '上次排我跳' + show + '，我將自己個位畫咗粒星。你睇，擦極都有個印。';
  if (source.role === 'mentor') {
    memory = '上次喺' + show + '，前輩遞支咪過嚟，我先知原來台燈底下係睇唔到張提示紙嘅。';
  } else if (source.role === 'soloMC') {
    memory = '上次喺' + show + '自己揸咪，開口之前好靜。我想再試吓，今次連入拍都由我自己嚟。';
  }
  return [
    junior(memory),
    incumbent('我嗰個位，副歌要背住人行。對面嗰個會伸手嚟，佢一路都慣咗喺嗰度搵我。'),
    junior('如果畀我試，可唔可以有一次你唔數出聲？我想知自己接唔接得住。'),
    incumbent('得。你望住對面先。嗰下係佢等緊你。'),
  ];
}

function afterShow(story, junior, incumbent) {
  switch (story.outcome) {
    case 'kept':
      return [
        junior('返到屋企未？我重播咗你哋轉身嗰段三次。你次次都伸左手㗎？'),
        incumbent('係呀。跳咗咁耐，你一問，我坐喺架車度都要伸隻手出嚟試。'),
        junior('我都伸咗。媽問我食飯做咩攞住對筷子指住部電話。'),
        incumbent('聽日排練早少少到吖。你企我嗰邊試，記得放低對筷子。'),
      ];
    case 'performed':
      return [
        junior('散場喇。排練嗰陣我成日早半拍，頭先隻手伸過嚟，我忍到佢掂我先轉。'),
        incumbent('第一下定第二下？我睇緊重播。'),
        junior('你倒返少少。見到我突然笑嗰度就係。原來有人等我伸手，係咁開心㗎。'),
        incumbent('睇到喇。頭先我一路望住自己平時企嗰個位。播多次先，我想睇你個樣。'),
      ];
    case 'replaced':
      if (story.showWeek && !story.decisionTiming) return [
        junior('你哋打嚟話要換返嗰陣，我已經綁好鞋帶。想鬆返開，偏偏打咗個死結。'),
        incumbent('我記得。散場想打畀你，又怕你唔想聽我講嗰場。'),
        junior('嗰場聽日先講。你收工食咗嘢未？'),
      ];
      return [
        junior('名單出之前收到你哋個電話，我話「知喇」。其實我本來想問，排練嗰段片可唔可以留。'),
        incumbent('可以。我仲有你轉啱嗰次。要唔要我傳過嚟？'),
        junior('聽日先。今晚一撳開，就會記返起我幾想係自己。'),
        incumbent('好。'),
        junior('……你收工食咗嘢未？呢句唔使等到聽日覆。'),
      ];
    case 'cancelled':
      return [
        junior('你收埋卷地板膠紙喇？我帶返去。今日嗰場開唔成，仲有成卷。'),
        incumbent('畀段我吖。我返屋企貼喺地，行到嗰度就練習伸手。'),
      ];
    case 'missed':
      return [
        junior(story.show?.performerId
          ? '我將啱啱嗰場公演倒返去睇。轉身嗰格，我認得對鞋，係另一個人。'
          : '我將啱啱嗰場公演倒返去睇。轉身嗰格空咗出嚟，我隻手都跟住縮咗一下。'),
        incumbent('你將段片停喺伸手之前啦。我想同你由呢度行一次，慢慢嚟。'),
      ];
    default:
      return [];
  }
}

export function lastSlotScenes(story, phase) {
  if (!story) return [];
  const junior = text => ({id:story.juniorId, name:story.juniorName, text});
  const incumbent = text => ({id:story.incumbentId, name:story.incumbentName, text});
  const cast = [story.juniorId, story.incumbentId];
  function scene(key, title, background, detail, lines, week, date) {
    return {key:'last-slot-' + key, title, background, detail, cast, lines,
      chapterWeek:week, chapterDate:date};
  }
  if (phase === 'opening') {
    const detail = story.singleTitle ? '《' + story.singleTitle + '》排練前' : '排練前';
    return [scene('opening', '走位紙上嘅鉛筆印', rehearsal, detail,
      opening(story, junior, incumbent), story.openingWeek)];
  }
  if (phase === 'afterShow') {
    const lines = afterShow(story, junior, incumbent);
    if (!lines.length) return [];
    const message = ['kept','performed','replaced'].includes(story.outcome);
    const item = scene('after-show', '散場之後', dressingRoom, [story.show?.title, message && '收工後嘅私人訊息'].filter(Boolean).join(' · '),
      lines, story.showWeek, story.show?.date);
    if (message) Object.assign(item, {remote:true, prop:'phone'});
    return [item];
  }
  if (phase === 'closed') {
    if (story.closeReason === 'roster') {
      return [scene('closed', '留喺抽屜入面', dressingRoom, '單曲草案收起嗰日', [
        junior('我喺張紙背脊寫低咗嗰個位點行。你有日執到，會認得係我啲字。'),
        incumbent('認得呀。你畫啲箭嘴好大隻，好似驚後面嗰個人會蕩失路咁。'),
      ], story.closeWeek)];
    }
    return [scene('closed', '收埋張走位紙', dressingRoom, '任期最後一晚', [
      junior('張走位紙可唔可以畀返我？留低啲鉛筆印，遲啲我仲認得。'),
      incumbent('拎去啦。反面有我寫低嗰個轉身位，一齊收好。'),
    ], story.closeWeek)];
  }
  if (phase !== 'release' || !story.release) return [];
  const single = story.release;
  const credits = new Set(single.senbatsuIds.map(String));
  const hasJunior = credits.has(String(story.juniorId));
  const hasIncumbent = credits.has(String(story.incumbentId));
  const title = '《' + single.title + '》發行日';
  const atDesk = hasJunior
    ? [junior('我阿媽傳咗張相嚟。佢用手指遮住我個名旁邊嗰行，話咁樣先影得清楚。'),
       incumbent('叫佢影多張，成頁嗰種。遲啲你會想記得嗰陣同邊啲人一齊唱。')]
    : [junior('我摷勻本歌詞簿，其實一早知冇我個名。原來知道都仲係會搵。'),
       incumbent('我本來想叫你唔好再揭。你揭啦，我陪你坐多陣。')];
  const atDoor = hasIncumbent
    ? [incumbent('我攞咗兩隻。一隻拆開嚟聽，一隻寄返屋企。等佢哋自己揭到我個名嗰頁。'),
       junior('用呢個袋啦。袋底我摺咗兩摺，唔會撞花。')]
    : [incumbent('我嗰張走位紙改過咁多筆。見到歌詞簿上面冇我，一時都唔知支筆可以寫咩。'),
       junior(hasJunior ? '咁今次到我寫畀你。你想我寫咩？' : '幫我寫今日個日期吖。我想記得我哋一齊拆開佢。')];
  return [
    scene('release-desk', '拆開第一隻碟', releaseDesk, title, atDesk, single.week),
    scene('release-door', '出門口之前', stageDoor, title, atDoor, single.week),
  ];
}
