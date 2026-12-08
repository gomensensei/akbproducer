import {namedSetlistSongs} from './theaterCues.js';

// These speakers live around the theatre. Keeping their lines free of member
// IDs leaves the audience and shop scenes outside the idol cast.
const line = (name, text) => ({name, text});

function publicShows(shows, previousId) {
  return shows.filter(show => show.subtype === 'theater' && show.attendance >= 2 &&
    show.eventId !== previousId);
}

function outside(show) {
  return `《${show.title}》散場後 · ${show.dateKey}`;
}

const sisters = {
  id:'ticket-sketch',
  title:'手帳嗰隻蝦',
  open({shows}) {
    const bills = publicShows(shows);
    const show = bills.find(bill => namedSetlistSongs(bill.setlist).length) ?? bills[0];
    if (!show) return null;
    const song = namedSetlistSongs(show.setlist)[0];
    return {
      key:'ticket-sketch-opening', title:'你點解畫我？', background:'30-theater-lobby-marquee',
      detail:outside(show), prop:'note',
      lines:[
        line('家姐阿澄','你個電子票頁可以閂喇。咦，你本手帳入面，點解有隻蝦揸住支燈？'),
        line('妹妹阿汀',`嗰個係你。${song ? '一聽到《'+song+'》' : '開場燈一著'}，你就聳起晒兩邊膊頭，成個人彈咗一下。`),
        line('阿澄','我哋抽中飛入嚟，你成晚淨係望住我？隻蝦仲有眼睫毛添！'),
        line('阿汀','第一次嚟，成間劇場我淨係認得你。你想要隻蝦？我撕呢頁畀你。'),
        line('阿澄','咪撕。隔籬留半頁畀我，下次到我畫。'),
      ],
      memory:{eventId:show.eventId, song},
    };
  },
  follow({shows}, first) {
    const bills = publicShows(shows, first.memory.eventId);
    const song = first.memory.song;
    const repeat = song && bills.find(show => namedSetlistSongs(show.setlist).some(title => title.normalize('NFKC') === song.normalize('NFKC')));
    const show = repeat || bills[0];
    if (!show) return null;
    return {
      key:'ticket-sketch-return', title:'本簿轉一轉', background:'30-theater-lobby-marquee',
      detail:outside(show), prop:'note',
      lines:[
        line('阿澄',repeat
          ? `今晚又唱《${song}》。頭幾粒音一出，我特登忍住唔郁，等你今次冇蝦畫。`
          : '我今晚特登忍住唔彈。輪到我望你，你兩隻手拍到紅晒都唔知。'),
        line('阿汀','唔使忍喇。今晚隻蝦係我。你畫完未？'),
        line('阿澄','你自己睇。紙得返半邊，我淨係畫咗你兩隻手。'),
        line('阿汀','轉一轉本簿吖。你睇，我對手啱啱好喺度拍你嗰隻蝦。'),
        line('阿澄','唔好摺。今次到我夾住佢返屋企。'),
      ],
    };
  },
};

const neighbours = {
  id:'shop-queue',
  title:'條黃線畫到邊',
  open({shows}) {
    const show = publicShows(shows)[0];
    if (!show) return null;
    return {
      key:'shop-queue-opening', title:'借你半塊黑板', background:'22-akihabara-exterior',
      detail:outside(show),
      lines:[
        line('劇場場務小林','周姐，借半塊黑板我畫個箭嘴？啱啱散場，好多人停喺你門口搵路。'),
        line('茶檔周姐','個女仔攞埋散銀出嚟，你一句「請繼續向前」，佢連杯茶都唔敢買。'),
        line('洗衣舖阿敏','兩位，收一收腳吖。架車轉唔到彎。你哋講咗三句，我仲喺呢度。'),
        line('小林','阿敏，下次收枱布叫埋我。我同你推一轉，睇下條隊擺邊至啱。'),
        line('周姐','支黃粉筆畀你。價錢嗰行留返畀我，唔係啲人真係以為我淨係識指路。'),
      ],
      memory:{eventId:show.eventId, attendance:show.attendance},
    };
  },
  follow({shows}, first) {
    const show = publicShows(shows, first.memory.eventId)[0];
    if (!show) return null;
    const previous = first.memory.attendance;
    let crowd = '今晚散場嗰陣，我企去街口望。';
    if (show.attendance > previous) crowd = '今晚入場人多過上次，我去咗隊尾望。';
    if (show.attendance < previous) crowd = '今晚場客少過上次。我本來想收起塊黑板，阿敏話等一等。';
    return {
      key:'shop-queue-return', title:'多咗隻手', background:'22-akihabara-exterior',
      detail:outside(show),
      lines:[
        line('小林',crowd+'依家個箭嘴指住水渠蓋，排隊嘅人啱啱好留得返個彎。'),
        line('周姐','我剩係見到阿敏一隻手推住成車枱布。另一隻手喺圍裙袋度摷咩呀？'),
        line('阿敏','散銀。畀杯熱茶我吖，走糖。'),
        line('周姐','原來你飲熱㗎？你架車邊粒轆會響我都認得，仲未沖過杯茶畀你。'),
        line('阿敏','平時兩隻手都要扶住架車，見到都冇得買。今日畀我自己拎喇。'),
      ],
    };
  },
};

export const audienceStories = [sisters, neighbours];
