// Start a fresh offline reader. The answer file is opened only after all replies.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';

const folder=new URL('../output/member-arcs/',import.meta.url);
const file=name=>new URL(name,folder);
const port=process.env.READER_PORT || '4389';
const url='http://127.0.0.1:'+port;
const questions=readFileSync(file('盲讀題.md'),'utf8').split(/\n\n(?=\d+\. )/).slice(1);
assert.equal(questions.length,15);
const child=spawn(process.env.LLAMA_SERVER,['--offline','-m',process.env.READER_MODEL,'--host','127.0.0.1','--port',port,
  '-ngl','24','-c','2048','-np','1','--reasoning','off'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
let tail='';
child.stderr.on('data',buf=>{tail=(tail+buf).slice(-1200);});
const closed=once(child,'exit');
try {
  let ready=false;
  for (let i=0;i<240 && child.exitCode===null;i++) {
    try {ready=(await fetch(url+'/health')).ok;} catch {}
    if (ready) break;
    await wait(1000);
  }
  assert.ok(ready,tail);
  const answers=[];
  for (const question of questions) {
    const [header,...lines]=question.split('\n');
    const [,n,axis,menu]=header.match(/^(\d+)\. (.+?)（(.+)）$/);
    const options=menu.split('，').map(s=>s.slice(2));
    const prompt='甲同乙係兩位成員。只根據以下呢一段散場對話，判斷「'+axis+'」安排。\n'+lines.join('\n')+
      '\n請抄低最符合嘅一個完整答案，只答文字：'+options.join(' ／ ');
    const res=await fetch(url+'/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({messages:[{role:'user',content:prompt}],temperature:0,max_tokens:40})});
    assert.ok(res.ok,await res.clone().text());
    const text=(await res.json()).choices[0].message.content.trim();
    const matches=options.filter(o=>text.includes(o));
    answers.push({n:Number(n),axis,text,choice:matches.length===1?'ABCD'[options.indexOf(matches[0])]:null});
    writeFileSync(file('獨立讀者回答.json'),JSON.stringify(answers,null,2));
  }
  const key=JSON.parse(readFileSync(file('核對.json')));
  const out=['# 逐題獨立盲讀','','同一份對白，每次只交一題，讀者直接答安排。未能判讀嘅答案計錯。','',
    '| 題 | 分類 | 模型原答 | 判讀 |','|---|---|---|---|'];
  let correct=0;
  for (const a of answers) {
    const ok=a.choice===key.find(k=>k.n===a.n).answer;
    if (ok) correct++;
    out.push('| '+[a.n,a.axis,a.text.replaceAll('\n',' '),ok?'✓':'✗'].join(' | ')+' |');
  }
  out.push('','合計 '+correct+' / '+answers.length);
  writeFileSync(file('逐題盲讀.md'),out.join('\n')+'\n');
  console.log(out.at(-1));
} finally {
  if (child.exitCode===null && child.signalCode===null) child.kill();
  await closed;
}
