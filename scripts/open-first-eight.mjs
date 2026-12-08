import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';

const cwd=fileURLToPath(new URL('../',import.meta.url));
const url='http://127.0.0.1:4498/output/first-eight/';
const entry=url+'index.html';
async function ready() {
  try {
    const r=await fetch(entry,{signal:AbortSignal.timeout(1500)});
    return r.ok && (await r.text()).includes('first-eight=C');
  } catch { return false; }
}
if (!await ready()) {
  const server=spawn(process.execPath,['preview-server.mjs','4498'],{cwd,windowsHide:true,stdio:['ignore','pipe','inherit']});
  const started=await Promise.race([once(server.stdout,'data').then(()=>true),once(server,'exit').then(()=>false)]);
  if (!started || !await ready()) throw Error('試玩入口未能開啟。');
}
console.log(entry);
spawn('explorer.exe',[entry],{windowsHide:true,stdio:'ignore'}).unref();
