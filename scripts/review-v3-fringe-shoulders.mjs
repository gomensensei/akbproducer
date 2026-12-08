import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { avatarSvg } from '../ui/v3/avatarVector.js';
import { sampleAvatar } from '../ui/v3/avatarMotion.js';

const sharp = createRequire(import.meta.url)('sharp');
const beforeFolder = process.argv[2];
if (!beforeFolder) throw new Error('Pass the folder containing the previous 384 × 576 PNG poses.');
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const roster = await json('assets/v3/avatars/roster.json');
const heads = await json('assets/v3/avatars/vector-heads.json');
const JSZip = createRequire(import.meta.url)('jszip');
const previousMasters = await JSZip.loadAsync(await readFile('artifact/v3-roster/V3-49-Illustrator-crown-fringe-shoulders-20261208.zip'));
// These exported drawing groups contain direct editable path children.
function groupPaths(source,id) {
  const match = source.match(new RegExp('<g id="'+id+'"[^>]*>(.*?)</g>','s'));
  if (!match) throw new Error('Missing archived drawing '+id);
  return [...match[1].matchAll(/<path fill="([^"]+)"[^>]* d="([^"]*)"\/>/g)].map(([,fill,d])=>[fill,d]);
}
async function previousHead(member,current) {
  const name = member.id.padStart(2,'0')+'-'+member.referenceFile.replace(/\.jpg$/i,'.svg');
  const source = await previousMasters.file(name).async('string');
  const [silhouette,fringe,...planes] = groupPaths(source,'hairBack');
  const [front,...frontPlanes] = groupPaths(source,'hairFront');
  const [face] = groupPaths(source,'face_neutral__faceBase');
  return {...current,hair:front[0],silhouette:silhouette[1],fringe:fringe[1],planes,front:front[1],frontPlanes,face:face[1]};
}
const repairs = new Set(['3','10','14','19','25','30','31','35','34','37','45','49','52','53']);
const restorations = new Set(['5','36','51','54']);
const references = await json('artifact/v3-roster/references/appearance.json');
const poses = [
  ['idle','idle','training',0,'待機 · 訓練服'],
  ['wave','wave','u73_resistance_2',.59,'揮手 · 制服レジスタンス'],
  ['dance','chorus','theater',.27,'副歌 · 公演服'],
];
const cards = [];
const details = [];
const featured = ['1','14','27','54'];
const panelWidth = 200, panelHeight = 187;
const templeExamples = ['3','19','35','52'];
const templeTiles = [];
const embed = async image => 'data:image/webp;base64,' + (await image.webp({quality:90}).toBuffer()).toString('base64');
for (const member of roster) {
  const h = heads.find(head => head.id === member.id);
  const group = repairs.has(member.id) ? 'repair' : restorations.has(member.id) ? 'restore' : '';
  const lastHead = group && await previousHead(member,h);
  const reference = references.find(ref => ref.id === member.id);
  const folder = member.generation === '22期生' ? join(homedir(),'AppData/Local/Temp/akb-v3-portraits-22') : '../../AKB Tools Website/Tool48 Stage Lab/members img';
  const photo = sharp(join(folder,member.referenceFile));
  const {width,height} = await photo.metadata();
  const [l,t,r,b] = reference.faceBox, w=r-l, faceHeight=b-t;
  const left=Math.max(0,Math.floor(l-w*.37)), top=Math.max(0,Math.floor(t-faceHeight*.50));
  const portrait=await embed(photo.extract({left,top,width:Math.min(width,Math.ceil(r+w*.37))-left,height:Math.min(height,Math.ceil(b+faceHeight*.55))-top}).resize(246,318,{fit:'contain',background:'#f6f2ec'}));
  const examples = {};
  for (const [key,action,outfit,progress] of poses) {
    const state = {action,outfit,progress,reaction:'neutral',accessory:false};
    const neutral = sampleAvatar({heightScale:member.heightScale});
    const crop = {left:32,top:Math.max(0,Math.floor(neutral.headY-248)),width:320,height:360};
    const current = Buffer.from(avatarSvg(member,h,state));
    const tile = source => embed(sharp(source).extract(crop).flatten({background:'#f6f2ec'}));
    const previous = join(beforeFolder,member.id+'-'+key+'.png');
    examples[key] = await Promise.all([tile(previous),tile(current)]);
    if (lastHead) examples[key].push(await tile(Buffer.from(avatarSvg(member,lastHead,state))));
    if (lastHead && key === 'idle' && templeExamples.includes(member.id)) {
      const x = 57 + templeExamples.indexOf(member.id)*200;
      const eyeY = Math.round(neutral.headY + h.eyeY*1.025);
      for (const [row,source] of [Buffer.from(avatarSvg(member,lastHead,state)),current].entries()) {
        const input = await sharp(source).extract({left:90,top:eyeY-70,width:204,height:135}).resize(196,130).flatten({background:'#f6f2ec'}).png().toBuffer();
        templeTiles.push({input,left:x,top:32+138*row});
      }
      templeTiles.push({input:Buffer.from(`<svg width="196" height="28"><text x="98" y="21" text-anchor="middle" font-family="Meiryo,Microsoft JhengHei" font-size="17" fill="#362f2c">${member.name}</text></svg>`),left:x,top:1});
    }
    if (key === 'idle' && featured.includes(member.id)) {
      const x = 56 + featured.indexOf(member.id)*panelWidth;
      const eyes = Math.round(neutral.headY + h.eyeY*1.025);
      const top = Math.max(0,eyes-180);
      const close = {left:83,top,width:218,height:eyes+14-top};
      for (const [index,source] of [previous,current].entries()) {
        const pic = await sharp(source).extract(close).resize(panelWidth,panelHeight,{fit:'contain',background:'#f6f2ec'}).flatten({background:'#f6f2ec'}).png().toBuffer();
        details.push({input:pic,left:x,top:31+index*(panelHeight+8)});
      }
      details.push({input:Buffer.from(`<svg width="200" height="29"><text x="100" y="22" text-anchor="middle" font-family="Meiryo,Microsoft JhengHei" font-size="17" fill="#362f2c">${member.name}</text></svg>`),left:x,top:1});
    }
  }
  cards.push({name:member.name,generation:member.generation,group,portrait,examples});
}
const html = `<!doctype html><html lang="zh-HK"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>髮頂、前髮與肩線 · 49 位成員對照</title>
<style>*{box-sizing:border-box}body{font:16px/1.45 system-ui,"Microsoft JhengHei",sans-serif;background:#f6f2ec;color:#352d2c;margin:0}main{max-width:1120px;margin:auto;padding:1.5rem 1rem}h1{font-size:clamp(1.45rem,4vw,2rem);margin:0 0 .8rem}header{position:sticky;top:0;background:#f6f2ecf5;padding:.7rem 0;border-bottom:1px solid #c9c0b7;z-index:1}label{display:inline-flex;align-items:center;gap:.4rem;margin:.15rem 1rem .15rem 0}select{font:inherit;padding:.3rem;max-width:90vw}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,430px),1fr));gap:1.5rem}article{scroll-margin-top:6.8rem;border-bottom:1px solid #c9c0b7;padding:.5rem 0}h2{font-size:1.05rem;margin:.65rem 0 .4rem}small{font-weight:400;color:#6f605b}figure{margin:0;text-align:center}figure img{display:block;width:100%;aspect-ratio:8/9;object-fit:contain}figcaption{font-size:.85rem}.views{display:grid;grid-template-columns:.86fr 1fr 1fr}</style>
<style>@media(max-width:520px){article{scroll-margin-top:10rem}}</style>
<main><h1>髮頂、前髮與肩線 · 成員對照</h1>
<header>
<label>範圍 <select id="group"><option value="all">全員 · 49 人</option><option value="repair">鬢髮接位 · 14 人</option><option value="restore">回復舊髮型 · 4 人</option></select></label>
<label>動作 <select id="pose">${poses.map(([id,,,,name])=>`<option value="${id}">${name}</option>`).join('')}</select></label>
<label>跳至成員 <select id="person"></select></label></header><section id="list"></section></main>
<script>
const cards = ${JSON.stringify(cards)};
const list = document.querySelector('#list');
const pose = document.querySelector('#pose');
const group = document.querySelector('#group');
const person = document.querySelector('#person');
const initialGroup = new URLSearchParams(location.search).get('group');
if ([...group.options].some(option => option.value === initialGroup)) group.value = initialGroup;
function renderPoses() {
  const targeted = group.value !== 'all';
  for (const article of list.children) {
    const card = cards[Number(article.dataset.index)];
    const [original, current, previous] = card.examples[pose.value];
    const [, left, right] = article.querySelectorAll('img');
    left.src = targeted ? previous : original;
    right.src = current;
  }
}
function renderGroup() {
  const targeted = group.value !== 'all';
  list.replaceChildren();
  person.replaceChildren();
  for (const [i, card] of cards.entries()) {
    if (targeted && card.group !== group.value) continue;
    const article = document.createElement('article');
    article.id = 'm' + i;
    article.dataset.index = i;
    person.add(new Option(card.name,article.id));
    const heading = document.createElement('h2');
    heading.textContent = card.name + ' ';
    const generation = document.createElement('small');
    generation.textContent = card.generation;
    heading.append(generation);
    const views = document.createElement('div');
    views.className = 'views';
    for (const label of ['本人相',targeted ? '上一稿' : '修改前',targeted ? '今次修正' : '修改後']) {
      const figure = document.createElement('figure'), img = new Image(), caption = document.createElement('figcaption');
      img.alt = card.name + ' ' + label;
      caption.textContent = label;
      figure.append(img,caption);
      views.append(figure);
    }
    views.querySelector('img').src = card.portrait;
    article.append(heading,views);
    list.append(article);
  }
  renderPoses();
}
group.onchange = () => { renderGroup(); window.scrollTo(0,0); };
pose.onchange = renderPoses;
person.onchange = () => document.getElementById(person.value).scrollIntoView();
renderGroup();
</script></html>`;
await writeFile('artifact/v3-roster/fringe-shoulders-review.html',html);
for (const [i,label] of ['修改前','修改後'].entries()) {
  details.push({input:Buffer.from(`<svg width="56" height="28"><text x="28" y="22" text-anchor="middle" font-family="Microsoft JhengHei" font-size="14" fill="#554843">${label}</text></svg>`),left:0,top:105+i*(panelHeight+8)});
}
await sharp({create:{width:56+panelWidth*featured.length,height:31+panelHeight*2+8,channels:3,background:'#f6f2ec'}})
  .composite(details).png().toFile('artifact/v3-roster/front-crown-comparison.png');
if (templeTiles.length) {
  for (const [i,label] of ['上一稿','接回後'].entries()) {
    const input=Buffer.from(`<svg width="55" height="26"><text x="27" y="20" text-anchor="middle" font-family="Microsoft JhengHei" font-size="14" fill="#554843">${label}</text></svg>`);
    templeTiles.push({input,left:0,top:83+i*138});
  }
  await sharp({create:{width:855,height:303,channels:3,background:'#f6f2ec'}})
    .composite(templeTiles).png().toFile('artifact/v3-roster/sidelock-comparison.png');
}
