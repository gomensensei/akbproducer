// Only loaded for a seat in the eight-week study. Its game checkpoint owns
// the action log so a failed or repeated settlement cannot add an extra week.
export function createTrial(seat) {
  let plan;
  const key = 'first-eight-interview-'+seat;
  const answers = () => JSON.parse(localStorage.getItem(key) || '{}');
  let dialog;
  function survey(runtime) {
    if (dialog?.open) return;
    const state = runtime.getState();
    const week = state.meta.tick;
    const notes = answers();
    if (week !== 8 && (week !== 4 || notes.goal)) return;
    const last = week === 8;
    dialog = document.createElement('dialog');
    dialog.style.cssText = 'width:min(90vw,32rem);padding:1.5rem;border:1px solid #798c85;border-radius:15px;color:#172c23;';
    const question = last ? '返望頭先四週，你做到幾多？有邊一步想做，但搵唔到點做？' : '未來四週，你最想邊個做到咩？';
    dialog.innerHTML = '<form><label><strong></strong><textarea rows="4" required maxlength="3000" style="display:block;width:100%;margin:1rem 0"></textarea></label><button type="submit"></button><p role="status"></p></form>';
    dialog.querySelector('strong').textContent=question;
    const field=dialog.querySelector('textarea');
    field.value=(last ? notes.reflection : notes.goal) || '';
    dialog.querySelector('button').textContent=last ? '儲存回應及下載試玩紀錄' : '記低，繼續玩';
    dialog.addEventListener('cancel',e=>e.preventDefault());
    dialog.querySelector('form').onsubmit=e=>{
      e.preventDefault();
      if (!field.value.trim()) { field.focus(); return; }
      const response={...answers(),[last?'reflection':'goal']:field.value.trim()};
      localStorage.setItem(key,JSON.stringify(response));
      if (!last) { dialog.close(); dialog.remove(); return; }
      const report = {seat,mode:'dome',seed:state.meta.seed,...response,weeks:state.records.firstEightWeeks};
      const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
      const a=document.createElement('a'); a.href=url; a.download='八週試玩-'+seat+'.json'; a.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      dialog.querySelector('[role=status]').textContent='試玩完成。請將下載嘅紀錄交畀主持人，可以關閉此頁。';
    };
    document.body.append(dialog); dialog.showModal();
  }
  return {
    recordSave(save) {
      return {...save,async write(state,result) {
        if (plan && result) {
          const week=state.meta.tick;
          const rows=state.records.firstEightWeeks ??= [];
          if (!rows.some(row=>row.week===week)) rows.push({week,plan:structuredClone(plan),
            focus:result.abilityReport?.name,recap:result.recap.map(r=>({label:r.label,text:r.text})),
            progress:result.domeReview?.metrics?.map(({label,value,target,met})=>({label,value,target,met}))});
        }
        return save.write(state,result);
      }};
    },
    observe(core,runtime) {
      return {...core,async resolveWeek(choice) {
        const week=runtime.getState().meta.tick;
        if (week>=8 || week===4 && !answers().goal) {
          survey(runtime); throw Error('請先完成試玩回應。');
        }
        plan=choice;
        try { return await core.resolveWeek(choice); } finally { plan=null; }
      }};
    },
    start(runtime) {
      document.addEventListener('close',e=>{
        if (e.target.matches?.('.dome-review')) survey(runtime);
      },true);
      document.addEventListener('click',e=>{
        if (e.target.closest('[data-career-switch]')) {e.preventDefault();e.stopImmediatePropagation();return;}
        const action=e.target.closest('[data-v2-action]')?.dataset.v2Action;
        if (!['next-briefing','start-plan'].includes(action)) return;
        const week=runtime.getState().meta.tick;
        if (week===8 || week===4 && !answers().goal) {
          e.preventDefault();e.stopImmediatePropagation();survey(runtime);
        }
      },true);
      if (runtime.getState().meta.tick===8) survey(runtime);
    },
  };
}
