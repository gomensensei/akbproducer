import {followAppointment,followName,followReceipts} from '../../engine/pairFollow.js';
import {previousCooperation,cooperationHint} from '../../engine/cooperationMemory.js';

export function followCard(game,escape,canPlan=false) {
  if (game.meta.tick>=game.meta.maxWeeks || game.flags?.runState?.locked) return '';
  const saved=game.records.pairFollow;
  if (!saved) return '<button type="button" class="v2-secondary-button" data-v2-action="edit-pair-follow">下週繼續跟 · 揀兩位成員，寫低想做嘅事</button>';
  const {pair,wish}=saved;
  const receipts=followReceipts(game,pair);
  const ids=pair.map(p=>p.id);
  const memory=ids.every(id=>game.members.allIds.includes(id)) && previousCooperation(game,ids,game.meta.tick);
  return '<section class="v2-journal-highlight" data-follow-card><small>下週繼續跟</small><h2>'+pair.map(p=>escape(p.name)).join(' × ')+
    '</h2><p><strong>我想幫佢哋做</strong>　'+escape(wish)+'</p>'+
    (game.meta.tick===0?'<p>第一週未結算。</p>':'<strong>第 '+game.meta.tick+' 週已做過</strong>'+
      (receipts.length?'<ul>'+receipts.map(row=>'<li>'+escape(row)+'</li>').join('')+'</ul>':'<p>未有呢對成員嘅焦點練習、單曲、工作或自訂公演紀錄。</p>'))+
    (memory?'<p><strong>再合作之前</strong>　'+escape(memory.date+' · '+cooperationHint(memory,id=>pair.find(p=>p.id===id).name))+'</p>':'')+
    '<p><strong>已約定嘅章節</strong>　'+escape(followAppointment(game,pair))+'</p>'+
    (canPlan?'<button type="button" class="v2-primary-button" data-v2-action="follow-plan">由呢個心願排入本週</button> ':'')+
    '<button type="button" class="v2-secondary-button" data-v2-action="edit-pair-follow">更改跟進</button></section>';
}

export function editFollow(root,game,facade,escape,refresh) {
  if (root.querySelector('[data-follow-dialog]')) return;
  const saved=game.records.pairFollow;
  const dialog=document.createElement('dialog');
  dialog.dataset.followDialog='';
  dialog.setAttribute('aria-label','下週繼續跟');
  const picker=(label,previous)=>'<label class="v2-field">'+label+'<select required><option value="">揀成員</option>'+
    game.members.allIds.map(id=>'<option value="'+escape(id)+'" '+(id===previous?'selected':'')+'>'+escape(followName(game.members.byId[id]))+'</option>').join('')+'</select></label>';
  dialog.innerHTML='<form class="v2-full-week-fields"><h2>下週繼續跟</h2>'+picker('第一位成員 · 故事主角',saved?.pair[0].id)+picker('第二位成員 · 拍檔',saved?.pair[1].id)+
    '<label class="v2-field">下週想幫佢哋做咩？<textarea required maxlength="160" rows="3">'+escape(saved?.wish ?? '')+'</textarea></label>'+
    '<span role="alert"></span><button class="v2-primary-button">記入簡報</button>'+
    (saved?'<button type="button" data-clear class="v2-secondary-button">停止跟進呢一對</button>':'')+
    '<button type="button" data-cancel class="v2-secondary-button">取消</button></form>';
  const form=dialog.querySelector('form'), error=form.querySelector('[role=alert]');
  async function save(clear) {
    const buttons=[...form.querySelectorAll('button')];
    buttons.forEach(b=>b.disabled=true);
    try {
      await facade.savePairFollow(clear?null:[...form.querySelectorAll('select')].map(el=>el.value),form.querySelector('textarea').value);
      dialog.close();refresh();
    } catch(e) {error.textContent=e.message;buttons.forEach(b=>b.disabled=false);}
  }
  form.onsubmit=e=>{e.preventDefault();save(false);};
  form.querySelector('[data-cancel]').onclick=()=>dialog.close();
  const clear=form.querySelector('[data-clear]');
  if(clear) clear.onclick=()=>save(true);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  root.append(dialog);dialog.showModal();
}
