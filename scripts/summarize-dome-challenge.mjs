import assert from 'node:assert/strict';
import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
const dir=new URL('../output/dome-challenge/',import.meta.url);
const list=readdirSync(dir);
const read=file=>JSON.parse(readFileSync(new URL(file,dir)));
const runs=list.filter(f=>/-\d+\.json$/.test(f)).map(read);
const replays=list.filter(f=>/-ui\.json$/.test(f)).map(read);
for (const run of [...runs,...replays]) {
  assert.deepEqual(run.weeks.map(w=>w.week),Array.from({length:52},(_,i)=>i+1));
}
const money=new Intl.NumberFormat('zh-HK');
function csv(file,rows) {
  const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';
  writeFileSync(new URL(file,dir),'\uFEFF'+rows.map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n');
}
function route(strategy,seed) {
  const result=runs.find(r=>r.strategy===strategy && r.seed===seed);
  assert.ok(result);
  return result;
}
const labels={
  routine:'常規訓練',studio:'加操、地獄排舞師及排練室',rotation:'8人場輪演、均分焦點',
  recovery:'休養及理療',specialist:'集中最高潛力成員',scout:'休養加招募',relief:'副隊輪演、沿用場次規模',
  late:'分開兩期發單、輪流加操',finale:'分開兩期發單、輪流加操',medical:'醫療室優先',
  steady:'加入公關',company:'加入公關及舞監',spotlight:'主力每週參演一場',ensemble:'主力參演加公關',
  spotcare:'主力參演加公關及舞監','late-team':'前段用副隊發單','final-only':'只在季末立項',
  shield:'預留22人、均分焦點',selective:'預留18人、均分焦點',pool:'預留30人、均分焦點',
  fresh:'預留22人並招募',lightcoach:'回復師長期指導',energy:'預留16人、按狀態加操',deep:'預留25人、按狀態加操',
  strong:'預留20人、按狀態加操','all-dates':'嘗試改編全週場次','late-med':'分開發單、先升醫療室',
  two:'2場・週計劃小數',three:'3場・週計劃小數',four:'4場・週計劃小數',
  'roster-two':'2場・名冊整數','roster-three':'3場・名冊整數','roster-four':'4場・名冊整數','roster-full':'5至6場・名冊整數',
};
csv('comparison.csv', [['路線','輸入策略','種子','週數','第52週正式選拔平均','當週可選最高16人平均','資金（日圓）','粉絲信任','核心粉絲','正式人數','首次正式選拔達16週數','已發行單曲','結局','介面重播週數'],
  ...runs.sort((a,b)=>a.strategy.localeCompare(b.strategy)||a.seed-b.seed).map(r=>{
    const w=r.weeks.at(-1),e=w.evaluation;
    return [labels[r.strategy],r.strategy,r.seed,w.week,e.squad.averageAbility,w.eligibleMean,e.funds,e.fanTrust,e.coreFans,e.squad.checkedCount,
      r.weeks.find(w=>w.evaluation.squad.averageAbility>=16)?.week,w.releases,e.endingKey,replays.find(u=>u.seed===r.seed && u.strategy===r.strategy)?.weeks.length??0];
  })]);

for (const [strategy,seed] of [['roster-four',919],['roster-four',1021],['three',1021],['roster-full',1021]]) {
  const r=route(strategy,seed);
  const name=id=>r.initial.find(m=>m.id===id)?.name??id;
  const cast=ids=>(ids??[]).map(name).join('、');
  const staff={aoi_recovery_physio:'蒼井回復師',kayano_director:'茅野總監'};
  const facility={rehearsalRoom:'排練室',medicalRoom:'醫療室'};
  const maxShows=Math.max(...r.weeks.map(w=>w.plan.savedShows.length));
  const showHeaders=Array.from({length:maxShows},(_,i)=>'劇場 '+(i+1)+'（日期及8人名單）');
  csv('weekly-'+strategy+'-'+seed+'.csv',[
    ['週數','週末日期','焦點成員','訓練方向','強度','作息','指導／聘請教練','升級設施','深層理療','焦點開週 CA','焦點週末 CA','單曲立項','C 位','提交選拔',
      ...showHeaders,'週末正式選拔平均','資金（日圓）','粉絲信任','核心粉絲','正式選拔成員（逐人週末 CA）'],
    ...r.weeks.map(w=>{
      const p=w.plan,e=w.evaluation;
      const shows=Array.from({length:maxShows},(_,i)=>{const s=p.savedShows[i];return s?s.liveDate+' '+cast(s.liveCast):'';});
      return [w.week,e.date,name(p.memberId),'社交','集中加操',p.support==='full-rest'?'預留全日休養':'維持原定作息',
        p.hireCoach?'聘用 '+staff[p.hireCoach]:staff[p.coachId.slice(6)],facility[p.facilityKey],name(p.careId),
        w.before,w.after,p.singleTitle,name(p.singleCenter),cast(p.singleCast),...shows,e.squad.averageAbility,e.funds,e.fanTrust,e.coreFans,
        w.actual.map(m=>m.name+' '+m.ca.toFixed(2)).join('、')];
    })]);
}
const report=[];
const add=(...lines)=>report.push(...lines,'');
add('# 52 週東京巨蛋挑戰實測','', '以現行完整週玩法、49 位開局可選成員、舞台派製作人及原有困難模式勝負判定，測試種子 919 和 1021。');
add('## 玩家可照做的四場路線','',
  '1. 每週先查看成員名冊的 CA，同分時先看 PA，再依名單編號。留起可選單曲成員中排名最高的 20 人，作為主力和候補。',
  '2. 在當週頭六日提供的劇場場次，先揀原訂 16 人場，再按日期補至四場。於「安排劇場公演」逐場改為 8 人。先從預留名單以外、當日可出場的人選起，本週已排場數少者優先，同場數則先選體力高者，其餘沿名單次序。每場按「保留這場，再排另一日」。其餘場次沿用原安排。',
  '3. 在當週 CA 最高的 16 人中，選可訓練而「體力＋士氣÷2」最高的一位。四場主路線使用成員名冊上的整數。分數相同則先選以往焦點次數少、PA 高、CA 高者。選「社交」及「集中加操」，預留全日休養，預覽報休息撞期時改回原定作息。倦怠跟進名單上先替焦點成員做深層理療，否則選名單中最高風險的選拔主力。',
  '4. 第 1 週聘蒼井回復師，第 2 週聘茅野總監，之後由茅野總監指導焦點。月初可升設施時先升排練室，第 27 週到 Lv.8，再升醫療室。全季沿用開局成員。',
  '5. 第 1、44、49 週開單曲企劃，各揀當週 CA 最高的 16 人，最高者擔任 C 位。兩局最後判定都取自第 44 週立項、其後發行的單曲，重新讀取該 16 人的第 52 週能力。第 49 週提交的企劃在判定時仍在排隊。');
add('## 每週手排場數的對照','',
  '下表只改手排劇場場數，其餘沿用四場路線。每一格是遊戲在第 52 週實際用於裁決的 16 人平均 CA。','',
  '| 每週改為 8 人的場數 | 種子 919 | 種子 1021 |','|---|---:|---:|',
  ...[['2','roster-two'],['3','roster-three'],['4','roster-four'],['通常 5，個別週 6','roster-full']].map(([n,k])=>'| '+n+' | '+[919,1021].map(seed=>{const e=route(k,seed).weeks.at(-1).evaluation;return e.squad.averageAbility.toFixed(2)+' · '+(e.verdict==='win'?'勝':'負');}).join(' | ')+' |'));
add('兩局開局時最強 16 人的 CA 合計 234，平均 14.625。要達到平均 16，目標合計是 256，差約 22 點，可由各成員不平均地分擔。按常規練習、沿原定作息及劇場安排，兩局最後分別只有 14.76、14.77。','',
  '最高分一局是種子 1021 的每週五至六場路線。第 31 週正式選拔首次達 16，季尾為 16.32。千葉恵里由 15 升至 19.55，下尾みう由 16 升至 18.59；同隊最後兩位各為 14.63。少排一至兩場可以保留較多粉絲信任，但排得太少時，部分主力會按原定劇場安排上場。');
add('## 四場路線的週末判定','',
  '| 種子 | 首次達 16 的週數 | 第 13 週 | 第 26 週 | 第 39 週 | 第 44 週 | 第 52 週 | 資金（日圓） | 粉絲信任 | 核心粉絲 |','|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
  ...[919,1021].map(seed=>{const r=route('roster-four',seed), e=r.weeks.at(-1).evaluation;
    return '| '+[seed,r.weeks.find(w=>w.evaluation.squad.averageAbility>=16)?.week,...[13,26,39,44,52].map(i=>r.weeks[i-1].evaluation.squad.averageAbility.toFixed(2)),money.format(e.funds),e.fanTrust,money.format(e.coreFans)].join(' | ')+' |';}),
  '', '勝利要求資金至少 5,000 萬日圓、粉絲信任高於 80、核心粉絲多於 50,000，以及正式單曲選拔 16 人的平均 CA 至少 16。');
add('## 最後獲判定的 16 人','',
  '| 種子 919 | 開局 CA | 第 52 週 | 種子 1021 | 開局 CA | 第 52 週 |','|---|---:|---:|---|---:|---:|',
  ...Array.from({length:16},(_,i)=>'| '+[919,1021].flatMap(seed=>{const r=route('roster-four',seed),m=r.weeks.at(-1).actual[i];return [m.name,r.initial.find(x=>x.id===m.id).ca,m.ca.toFixed(2)];}).join(' | ')+' |'));
add('## 核對方式','',
  'V2 主選單目前固定開休閒模式。測試以獨立新檔在開局設為 hardcore 並指定種子，採用遊戲原有 52 週時限、門檻及結算。批次試算略過未選用的預覽比較，再經遊戲原有的預覽驗證及確認結算。瀏覽器重播使用完整預覽、玩家按鈕及 IndexedDB 自動存檔。每週對照實際入選 ID、平均 CA、資金、信任及核心粉絲，四場主路線亦逐人核對 CA。',
  '', '較早的對照以週計劃資料中一位小數的體力和士氣排列相近成員，按週表可逐次在介面點選。這會改變平手人選及之後的賽季結果。三場小數路線兩局達 16.03 及 16.04；直接依名冊整數挑人時，三場結果見上表。兩個種子展示可行性，並不足以估計一般玩家的勝率。',
  '', '比較表記錄了 '+runs.length+' 次完整賽季。瀏覽器逐週覆核的 '+replays.length+' 次是同一批試算的重播，另列於比較表。輸出目錄內的 JSON 保存各週計劃、實際名單及遊戲判定。',
  '', '可於專案根目錄以 Node 24 執行 `node scripts/dome-challenge.mjs roster-four 919` 重新計算。已安裝 Playwright 和 Edge 的環境可執行 `node scripts/replay-dome-ui.mjs output/dome-challenge/roster-four-919.json` 重播，若 Playwright 安裝在其他位置，可設定 `PLAYWRIGHT_MODULE` 為其模組路徑。');
writeFileSync(new URL('東京巨蛋52週實測.md',dir),report.join('\n'));
