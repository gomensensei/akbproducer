import {readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';

const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const choices = {keep:'留原陣容', trial:'畀後輩試位', replace:'約咗試位，交名單前改用原位'};

export function writeBlindPage(dir) {
  const read = name => JSON.parse(readFileSync(path.join(dir, name), 'utf8'));
  const answers = read('答案.json');
  const cards = Object.entries(answers).map(([label, route]) => {
    const lines = read(route + '.json').lines.afterShow;
    return '<fieldset><legend>' + escape(label) + '</legend>' +
      lines.map(line => '<p>「' + escape(line.body) + '」</p>').join('') +
      '<label>你覺得玩家揀咗邊條路？ <select required name="' + escape(label) + '">' +
      '<option value="">請選擇</option>' + Object.entries(choices).map(([id,name]) =>
        '<option value="' + id + '">' + name + '</option>').join('') +
      '</select></label><output></output></fieldset>';
  }).join('');
  const html = `<!doctype html>
<html lang="zh-HK"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>散場之後 · 三段對白盲讀</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f1e7;color:#292520;font:17px/1.75 system-ui,sans-serif}
main{max-width:43rem;margin:auto;padding:2.3rem 1rem 4rem}h1,legend{font-family:Georgia,"Noto Serif TC",serif}
h1{margin:0;font-size:2.2rem}header p{margin-top:.35rem}fieldset{margin:1.6rem 0;padding:.65rem 1.4rem 1.4rem;background:#fffdf8;border:1px solid #cdbfa8;border-radius:.4rem;min-width:0}
legend{font-size:1.4rem;font-weight:700;padding:0 .5rem;color:#803c2c}
fieldset p{margin:.65rem 0}label{display:block;margin:1.15rem 0 0;padding-top:.8rem;border-top:1px solid #e1dacc;font-weight:600}
select,button{font:inherit;padding:.35rem .65rem;border:1px solid #887965;border-radius:.3rem;background:#fffdf8;color:#292520}
button{background:#583529;color:white;padding:.45rem 1rem;cursor:pointer}output{display:block;font-weight:600;color:#613c29}
:focus-visible{outline:3px solid #385b75;outline-offset:3px}select{max-width:100%}#score{margin-left:1rem}
</style><main><header><h1>散場之後</h1><p>三段對白出自同一存檔。讀完再估每段之前發生過咩事。</p></header>
<form>${cards}<button>對答案</button><span id="score" role="status"></span></form></main>
<script>
const answers=${JSON.stringify(answers)}, choices=${JSON.stringify(choices)};
const form=document.querySelector('form');
form.addEventListener('submit',event=>{
  event.preventDefault();let right=0;
  for(const field of form.querySelectorAll('fieldset')){
    const select=field.querySelector('select'), answer=answers[select.name], correct=select.value===answer;
    if(correct)right++;
    field.querySelector('output').textContent=(correct?'估中。':'呢一幕係「'+choices[answer]+'」。');
  }
  document.getElementById('score').textContent='認得 '+right+' / '+Object.keys(answers).length+' 段。';
});
form.addEventListener('change',()=>{
  for(const output of form.querySelectorAll('output'))output.textContent='';
  document.getElementById('score').textContent='';
});
</script></html>`;
  writeFileSync(path.join(dir, 'blind-read.html'), html);
}
