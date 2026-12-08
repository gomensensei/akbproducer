// Song order from the AKB48 theatre catalogue (stage 72, 73, 69, 74 and Team A stage 4).
// MC breaks are game cues. Entries are never spliced into an existing custom setlist.
const bills={
 'ここからだ':'overture 2.0|ここからだ|恋愛カンニング|ロマンティック男爵|劇場へ　ようこそ！|MC|Lollipop|風の待ち伏せ|クリスマスリング|２月のMermaid|振り向きざまのキッス|MC|夜中過ぎのアウトロー|奇跡が消えても|シクラメンが咲く頃|まだ見たことのない景色へ|安可|緞帳を上げてくれ！|そんなに好きだったら|Hungry love',
 'RESET':'overture 2.0|RESET|洗濯物たち|彼女になれますか？|ウッホウッホホ|MC|制服レジスタンス|奇跡は間に合わない|逆転王子様|明日のためにキスを|心の端のソファー|MC|毒蜘蛛|オケラ|ホワイトデーには…|ジグソーパズル４８|安可|星空のミステイク|夢の鐘|引っ越しました',
 'そこに未来はある':'overture 2.0|RIVER|最終ベルが鳴る|Waiting room|知ったかぶりのその下に|MC|エンドロール|Bye Bye Bye|愛しさを丸めて|Stoicな美学|全力反抗期|MC|初恋ドア|抱きしめちゃいけない|君に会うたび 恋をする|見えない空はいつでも青い|安可|あの夏の防波堤|大声ダイヤモンド|言い訳Maybe|君のことが好きだから',
 '手をつなぎながら':'overture 2.0|僕らの風|マンゴーNo.2|手をつなぎながら|チャイムはLOVE SONG|MC|Glory days|この胸のバーコード|ウィンブルドンへ連れて行って|雨のピアニスト|チョコの行方|MC|Innocence|ロマンスロケット|恋の傾向と対策|大好き|安可|ロープの友情|火曜日の夜、水曜日の朝|遠くにいても',
 'ただいま 恋愛中':'overture|ただいま　恋愛中|くまのぬいぐるみ|Only today|MC|7時12分の初恋|春が来るまで|純愛のクレッシェンド|Faint|帰郷|MC|ダルイカンジ|Mr. Kissman|君が教えてくれた|BINGO!|軽蔑していた愛情|安可|LOVE CHASE|制服が邪魔をする|なんて素敵な世界に生まれたのだろう',
};
export function standardSetlist(title){return (bills[title] ?? '').split('|').join('\n');}
