(() => {
const state = (image, note, action, sound, treatment = '') => ({image, note, action, sound, treatment});
const item = (title, material, motion, states) => ({title, material, motion, states});
globalThis.akbTheaterProps = {
  towel: item('劇場推巾', '棉圈織物', 'swish', [
    state('towel', '開場前，先把摺起的一角抖開。兩粒星要同「48」一起朝向觀眾。', '攤開推巾', 'towel-swish'),
    state('towel-open', '兩端的奶白間條露出來了。沿着原來的摺痕收好，剛好放進物販袋。', '摺回一角', 'cotton-fold'),
  ]),
  tshirt: item('劇場紀念 T-shirt', '棉質網印', 'fold', [
    state('tshirt', '衫身印着紅幕拉開的一刻。先把兩邊袖口收入去，再從下襬對摺。', '摺好樣辦', 'cotton-fold'),
    state('tshirt-folded', '領口和布幕圖案都朝上，方便隔着包裝認款。', '攤開看印花', 'towel-swish'),
  ]),
  penlight: item('應援螢光棒', '透光樹脂', 'rock', [
    state('penlight', '手帶垂在枱邊。按一下拇指旁的小圓掣，試試開場用的燈。', '亮起櫻花色', 'switch-click'),
    state('penlight', '櫻花色透過燈筒亮起。公演熄燈前，再按一下收燈。', '熄燈', 'switch-click', 'rose'),
  ]),
  standee: item('舞台服立牌', '透明壓克力', 'rock', [
    state('standee', '轉一轉橢圓底座，就看得到服裝旁邊那圈透明的切邊。', '轉動底座', 'acrylic-tap'),
    state('standee-side', '側光落在透明切邊，裙襬與底座之間留着一小段空隙。', '轉回正面', 'acrylic-tap'),
  ]),
  photo: item('公演生寫真', '光面相紙', 'flip', [
    state('photo', '拎住白邊翻過來。影像背後還藏着一個很小的記號。', '翻到背面', 'photo-flick'),
    state('photo-back', '背面是一顆粉紅色心心，簽名最後一筆一路拖到紙邊。', '翻回肖像', 'photo-flick'),
  ]),
  newspaper: item('劇場新聞', '新聞紙', 'leaf', [
    state('newspaper', '頭版登了亮燈前的劇場。沿中縫打開，就看到當晚的舞台專頁。', '翻開舞台專頁', 'newsprint'),
    state('newspaper-open', '三位成員站在同一束暖光下。相片下面的小標題寫着「第一次聽見安可」。', '摺回頭版', 'newsprint'),
  ]),
  phone: item('後台聯絡電話', '工作群組', 'buzz', [
    state('phone', '舞台監督傳來訊息：「側台通道已清空，可以開門了嗎？」', '回覆「可以開門」', 'message-sent'),
    state('phone-chat', '你回覆了「可以開門」。場務在群組裏加了一句：「收到，觀眾開始入場。」', '重看原來通知', 'message-buzz'),
  ]),
  ticket: item('紀念紙票', '齒孔票紙', 'leaf', [
    state('ticket', '票號 048。扶住票面，沿着右側的齒孔撕下存根，再蓋上入場印。', '撕票及蓋印', 'ticket-tear'),
    state('ticket-torn', '右邊的存根留在櫃枱，印好章的大半張由觀眾帶走。', '換一張樣票', 'photo-flick'),
  ]),
  setlist: item('公演曲順表', '紙夾板・鉛筆', 'mark', [
    state('setlist', '第三格還空着。確認 MC 完結後的轉場訊號，才可以交給舞台監督。', '剔好轉場提示', 'pencil-check'),
    state('setlist-checked', '四格已剔好。音響、燈光和側台手上的是同一份曲順。', '取回核對樣本', 'newsprint'),
  ]),
  uchiwa: item('雙面應援團扇', '肖像印刷・膠扇柄', 'flip', [
    state('uchiwa', '白色扇柄上方是深藍蝴蝶結肖像。轉一轉手腕，讓舞台看到另一面。', '翻出應援大字', 'fan-swish'),
    state('uchiwa-back', '格紋底托着桃紅邊的「推」字。隔着幾排觀眾，台上仍然看得清。', '翻回肖像', 'fan-swish'),
  ]),
  badge: item('隨機襟章', '鋁箔袋・金屬襟章', 'mark', [
    state('badge-packet', '銀袋上只有一粒粉紅星。從壓紋邊拆開，看看今次抽到哪一款。', '拆開盲袋', 'foil-open'),
    state('badge-yellow', '抽中了奶黃色款。粉紅蝴蝶結旁邊有一道弧形反光，是襟章的圓拱面。', '換一包未開的', 'foil-pick'),
    state('badge-blue', '抽中了水藍格紋款。短髮肖像和深藍蝴蝶結印在圓拱形的金屬面上。', '換一包未開的', 'foil-pick'),
  ]),
  slogan: item('成員口號推巾', '雙面直幅織物', 'swish', [
    state('slogan', '這條推巾是直幅，正面印肖像，四周織滿小花。拎起上端，整條反過來。', '翻到口號面', 'towel-swish'),
    state('slogan-back', '「大好き」三個彩色大字由上而下排開，兩隻手拉住短邊就能舉起。', '翻回肖像面', 'towel-swish'),
  ]),
  portraitTee: item('成員肖像 T-shirt', '深藍棉布・粉紅網印', 'fold', [
    state('portrait-tee', '單色肖像四周用桃紅色筆觸圍成框，攤平才看得到整個衫身比例。', '摺成物販包裝', 'cotton-fold'),
    state('portrait-tee-folded', '兩隻袖收在背後，包裝正面剛好框住肖像。', '展開衫身', 'towel-swish'),
  ]),
  handshake: item('握手會電子券', '活動預約・手機票面', 'mark', [
    state('handshake-pass', '預約清單有兩個時段。這張樣券預約了第 2 部，集合時間是 11:45。', '選取第 2 部', 'switch-click'),
    state('handshake-pass', '已選第 2 部，剩餘 1 張。輪到你時，將這一格出示給工作人員。', '出示參加券', 'pass-beep', '第 2 部'),
    state('handshake-pass', '第 2 部已受理，這張樣券的剩餘次數是 0。', '返回預約清單', 'switch-click', '已受理'),
  ]),
  silverLight: item('銀筒應援燈', '閃粉燈筒・玫瑰金飾環', 'rock', [
    state('silver-light', '銀色燈筒配白柄，頭尾都有玫瑰金飾環。用握柄的按鍵試色。', '亮起粉紅色', 'switch-click'),
    state('silver-light-pink', '粉紅光從銀粉之間透出，下一段副歌換水藍色。', '轉水藍色', 'switch-click'),
    state('silver-light-blue', '水藍光亮起，握柄仍然是白色。', '關掉應援燈', 'switch-click'),
  ]),
  frame: item('花框紀念立牌', '金框印刷・壓克力底座', 'rock', [
    state('frame', '紅格舞台服外面有一圈金色花框。從側面看，花邊和人物原來印在同一塊透明板上。', '轉看側邊', 'acrylic-tap'),
    state('frame-side', '底座印了小花，中央的插槽把整幅舞台服肖像直直托起。', '擺回正面', 'acrylic-tap'),
  ]),
  letter: item('給成員的應援信', '信紙・心形封口貼', 'leaf', [
    state('letter-open', '你在信尾畫了一顆心，寫下「多謝你記得望向最後一排」。', '把應援信封好', 'paper-seal'),
    state('letter', '紙膠帶和心形貼紙已貼好。櫃面下方就是粉絲信件的投遞口。', '投入收信口', 'letter-drop'),
    state('letter', '信封滑進收信口。桌上還有信紙，可以再準備一封。', '取一張新信紙', 'newsprint', 'posted'),
  ]),
  theaterPass: item('劇場電子票', '公演入場・手機票面', 'mark', [
    state('theater-pass', '金色票卡列着今晚的樣本場次：17:45 開場，18:00 開演。', '出示入場票', 'pass-beep'),
    state('theater-pass', '場務已核對這張場次票，請沿大堂右邊的通道入座。', '收起入場記錄', 'switch-click', '已入場'),
  ]),
};
})();

