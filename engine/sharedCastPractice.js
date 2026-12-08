// Keep the member's own preparation when the producer changes their partner.
// The full-week facade has already verified both calendar slots for a rest day.
export function practiceReceipt(draft,training) {
  const memberId=draft.plan.memberId;
  if(training?.memberId!==memberId) return;
  if(draft.plan.support==='full-rest' && draft.restDate) return {memberId,kind:'rest'};
  if(!training.isRecoverySession && training.totalExpGain>0 &&
      ['social','mental','physical'].includes(training.focus)) return {memberId,kind:training.focus};
}

const replies={
  rest:[
    ['放足一日假嗰朝，我慣咗時間就醒。一伸手摸唔到個袋，先記得今日唔使趕。','咁你有冇瞓返？我好想試一次，醒咗都可以揀再瞓。'],
    ['今次抖嗰日，我連鬧鐘都冇較。以前放假都覺得自己遲咗到。','怪唔得你今日一嚟就慢慢坐低。以前你未除低個袋就想開工。']
  ],
  mental:[
    ['上次練定神，我試住唔即刻答。好奇怪，等多一口氣，有啲本來唔敢講嘅嘢就講到。','咁我唔幫你接住先。你幾時諗好，我幾時聽。'],
    ['我練咗幾次，終於分得出自己係想停一停，定係想你幫我。','好。下次你望我，我等你點頭先接。']
  ],
  social:[
    ['練傾偈嗰陣，我發現自己成日掛住諗下一句，連人哋答咗咩都漏咗。','頭先你等咗我講埋後半句。我本來仲諗住吞返落去。'],
    ['我再練嗰陣，試吓淨係記住對方最後嗰個字。今日你一停，我先聽得出你仲有嘢想講。','嗯。你冇接住講，我先有膽改口，講返我真係點諗。']
  ],
  physical:[
    ['練體能嗰日，我一路行一路講，去到樓梯口先發現自己吞咗半句。','抖順先。我想聽埋你頭先吞咗嗰半句。'],
    ['呢排練落，我終於肯喺唞唔到氣嗰陣舉手。以前我會扮綁鞋帶。','原來係咁。下次你舉手，我陪你行慢兩步。']
  ]
};

export function recallPractice(scene,archive,current) {
  const shared=scene.memory.sharedCast;
  if(shared.receipts.length || scene.ensemble.part<2) return;
  const last=archive.findLast(e=>e.scenes.some(s=>s.ensemble?.id===scene.ensemble.id));
  if(!last) return;
  const pair=scene.memory.pair;
  const recent=[...archive.filter(e=>e.week>last.week).map(e=>e.memberPractice),current];
  const receipt=recent.findLast(r=>r && pair.some(p=>p.id===r.memberId));
  if(!receipt) return;
  const prior=archive.filter(e=>e.memberPractice?.memberId===receipt.memberId && e.memberPractice.kind===receipt.kind);
  const repeated=prior.length+(current===receipt?1:0)>1;
  const speaker=pair.find(p=>p.id===receipt.memberId), listener=pair.find(p=>p!==speaker);
  const words=replies[receipt.kind][Number(repeated)];
  scene.lines.unshift({...speaker,text:words[0]},{...listener,text:words[1]});
  shared.practice={...receipt,repeated};
}
