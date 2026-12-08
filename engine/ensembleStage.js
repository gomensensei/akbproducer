import {namedSetlistSongs} from './theaterCues.js';

function memberAtShow(ctx, id) {
  const member = ctx.state.members?.byId?.[id] ?? ctx.draft?.state?.members?.byId?.[id];
  const profile = member?.profile;
  const name = profile?.name_zh_hk || profile?.name_ja;
  return name ? {id:String(id), name, generation:profile.generationSort} : null;
}

function line(speaker, text) {
  return {name:speaker.name, id:speaker.id, text};
}

function showDetail(show) {
  return [show.dateKey, show.title && '《' + show.title + '》'].filter(Boolean).join(' · ');
}

function billedShows(shows) {
  const booked = show => show.eventId?.startsWith('v2_full_week_live_');
  return [...shows.filter(booked), ...shows.filter(show => !booked(show))];
}

const lunchNote = {
  id:'lunch-note',
  title:'飯盒蓋背面',
  open(ctx) {
    for (const show of billedShows(ctx.shows)) {
      const cast = [...new Set(show.performerIds)].map(id => memberAtShow(ctx,id)).filter(Boolean);
      if (cast.length < 2) continue;
      const author = cast.find(person => person.generation &&
        cast.some(other => other.id !== person.id && other.generation === person.generation)) ?? cast[0];
      const partner = cast.find(person => person.id !== author.id && person.generation === author.generation)
        ?? cast.find(person => person.id !== author.id);
      return {
        key:'lunch-note-open', title:'你講嗰句本來係我嘅', background:'21-dressing-room-b', detail:showDetail(show),
        memory:{author:{id:author.id,name:author.name}, partner:{id:partner.id,name:partner.name}, eventId:show.eventId},
        lines:[
          line(partner,'「後台個鐘快五分鐘，搞到我提早咗知道自己遲到。」頭先講嗰陣，第三排個叔叔真係望咗一望隻錶。你有冇見到？'),
          line(author,'我淨係望到你。我自己喺台上都郁緊個嘴，同你一齊講到尾。'),
          line(partner,'我見你個嘴郁，仲以為你提我詞添。張紙黐喺我飯盒蓋，我以為你寫畀我㗎。'),
          line(author,'係寫畀你睇。可唔可以留一句畀我自己講？就算講完冇人笑，我都想試吓嗰陣要企幾耐。'),
          line(partner,'好。以後你摺起隻角嗰張我先攞。嗱，呢張我幫你壓返平，仲有少少豉油。'),
        ],
      };
    }
    return null;
  },
  follow(ctx, first) {
    const {author,partner,eventId} = first.memory;
    const shows = billedShows(ctx.shows).filter(show => show.eventId !== eventId);
    // Compare the two people on the same bill. They may each have appeared elsewhere that week.
    const show = shows.find(row => row.performerIds?.some(id => id === author.id || id === partner.id));
    const present = new Set(show?.performerIds);
    const both = present.has(author.id) && present.has(partner.id);
    const together = ctx.state.members?.allIds?.includes(author.id) && ctx.state.members?.allIds?.includes(partner.id);
    if (!show && (together || !shows.length)) return null;
    const scene = {key:'lunch-note-return', background:'21-dressing-room-b', detail:showDetail(show ?? shows[0])};
    if (both) return {...scene, title:'嗰下冇人接嘴', lines:[
      line(partner,'你今晚慢咗半拍先講「遲到」，我條脷頂住棚牙，差啲又搶咗你。'),
      line(author,'好彩你冇。你聽唔聽到頭排有個人笑完，後面先一齊笑？我企喺度等嗰下，原來係咁耐。'),
      line(partner,'夠我諗到多句。「咁快隻鐘，算唔算要出加班錢？」'),
      line(author,'呢句你自己講。畀張紙嚟，我想睇下你個字係咪都咁好笑。'),
    ]};
    if (!together) return {...scene, title:'信封唔好摺', lines:[
      {name:'劇場場務',text:'櫃桶有張紙攝咗喺個飯盒蓋入面。一角摺起，一角平。寫咗兩個人個名。'},
      {name:'服裝助理',text:'表面有豉油嗰張吖？我記得。攞個闊啲嘅信封嚟。'},
      {name:'劇場場務',text:'細信封摺埋都入到喎。'},
      {name:'服裝助理',text:'平嗰隻角，人哋特登留嘅。你畀返佢哋自己摺啦。'},
    ]};
    if (present.has(author.id)) return {...scene, title:'留低錄音嗰幾秒', prop:'phone', lines:[
      line(author,'今晚輪到我講飯盒嗰句。有人笑呀，我一路擰過去想望你，先醒起你今場冇份。'),
      line(partner,'你傳畀我嗰段錄音，尾嗰幾秒淨係得啲人笑。你唔剪走佢？'),
      line(author,'特登留㗎。你戴住耳機聽一次。嗰幾秒就係我上次喺你隔籬想借嘅位。'),
      line(partner,'聽到喇。頭先喺車上面，我都跟埋一齊笑，隔籬個人望咗我一眼。'),
    ]};
    return {...scene, title:'張紙平住返嚟', prop:'phone', lines:[
      line(partner,'今晚得我上嗰場，我伸手落袋，摸到張飯盒紙係平嘅。結果我同人哋講咗個關於筷子嘅笑話。'),
      line(author,'得唔得呀？'),
      line(partner,'靜到聽到自己啪返埋個咪掣。我諗我而家知，你上次話想自己企嗰陣有幾長。'),
      line(author,'筷子嗰個講畀我聽吖。今次我想做第三排嗰個。'),
    ]};
  },
};

const lighting = '燈光師阿岑';
const caller = '舞台監督阿甘';

const leftEar = {
  id:'left-ear', title:'耳機左邊',
  open(ctx) {
    for (const show of billedShows(ctx.shows)) {
      const song = namedSetlistSongs(show.setlist)[0];
      if (!song) continue;
      return {
        key:'left-ear-open', title:'入歌之前嗰把聲', background:'33-theater-ceiling-lights', detail:showDetail(show),
        memory:{song, eventId:show.eventId}, lines:[
          {name:lighting,text:'我今日洗杯嗰陣哼《'+song+'》，哼到一半，竟然唱咗句「右邊道門閂好喇」。'},
          {name:caller,text:'嗰句係我嚟㗎喎。你連我把聲都哼埋？'},
          {name:lighting,text:'我每次坐燈櫃，左耳戴住通話機。首歌嗰度究竟唱乜，我從來都聽唔齊。'},
          {name:caller,text:'我有錄音，收工傳畀你吖。'},
          {name:lighting,text:'我有隻碟添啦。我想聽埋房入面嗰班人。啲人會唔會早過歌手唱下一句？'},
        ],
      };
    }
    return null;
  },
  follow(ctx, first) {
    const shows = billedShows(ctx.shows).filter(show => show.eventId !== first.memory.eventId);
    const show = shows.find(row => namedSetlistSongs(row.setlist).length) ?? shows[0];
    if (!show) return null;
    const songs = namedSetlistSongs(show.setlist);
    const song = first.memory.song;
    const repeat = songs.find(title => title.normalize('NFKC') === song.normalize('NFKC'));
    const scene = {key:'left-ear-return',background:'36-theater-standing-area',detail:showDetail(show)};
    if (repeat) return {...scene,title:'左耳放咗一晚假',lines:[
      {name:caller,text:'今次張曲序有返《'+repeat+'》。我搵咗替更坐燈櫃。你真係揀咗企最後排？'},
      {name:lighting,text:'要企呢度，先聽到成間房。到嗰句喇，前面著綠衫嗰個早咗唱，唱得幾大聲。'},
      {name:caller,text:'你一路聽一路指住我做乜？'},
      {name:lighting,text:'等你閂門吖。等極都聽唔到，先醒起耳機喺燈櫃。你由頭到尾都冇喐過個嘴。'},
      {name:caller,text:'我放工㗎喇。你再望過嚟，我就跟綠衫嗰個唱。'},
    ]};
    if (songs.length) return {...scene,title:'冇排嗰首歌嗰晚',lines:[
      {name:caller,text:'我見今晚頭一首係《'+songs[0]+'》，諗住你會等排返《'+song+'》先落去。點知一擰轉身，你已經除咗耳機。'},
      {name:lighting,text:'阿良連杯熱茶都搬咗去燈櫃等我交更，我好意思叫佢搬返咩。起初真係為咗嗰杯茶先落去。'},
      {name:caller,text:'結果喺最後排聽到啲乜？'},
      {name:lighting,text:'前面個人一聽到頭兩粒音，對腳都未企定就拍咗手。隻碟開幾大聲，都唔會有嗰一下。阿良平時飲咩茶㗎？'},
    ]};
    return {...scene,title:'閂門嗰下',lines:[
      {name:caller,text:'今晚替更接咗燈櫃，你去咗邊張櫈？我搵唔到你。'},
      {name:lighting,text:'冇坐。企喺最後排近門口。嗰度聽到似有人跟住唱，又聽唔清係邊個。'},
      {name:caller,text:'你聽到閂門嗰聲冇？'},
      {name:lighting,text:'有。原來喺房入面聽，嗰聲好細。你平時喺我左耳度講，成間劇場好似得返你一個。'},
    ]};
  },
};

export const stageStories = [lunchNote, leftEar];
