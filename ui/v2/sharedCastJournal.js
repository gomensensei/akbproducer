function leadName(scene) {
  return scene.lines.find(line=>line.id===scene.memory.sharedCast.leadId)?.name ?? scene.detail;
}

export function sharedCastReport(episode,followIds,escape) {
  const scenes=(episode?.scenes ?? []).map((scene,index)=>({scene,index})).filter(({scene})=>
    scene.memory?.sharedCast && !(followIds?.length===2 && followIds.every(id=>scene.lines.some(l=>l.id===id))));
  if (!scenes.length) return '';
  return '<details class="v2-details"><summary>本週成員故事 · '+scenes.length+' 幕</summary>'+
    scenes.map(({scene,index})=>'<p><button type="button" class="v2-secondary-button" data-v2-action="follow-scene" data-index="'+index+'">'+
      escape(scene.detail)+' · '+escape(scene.title)+'</button></p>').join('')+'</details>';
}

export function sharedCastJournal(stories,escape) {
  const byLead=new Map();
  for(const story of stories){
    const first=story.scenes[0];
    if(!first.memory?.sharedCast) continue;
    const id=first.memory.sharedCast.leadId;
    if(!byLead.has(id)) byLead.set(id,{name:leadName(first),entries:[]});
    byLead.get(id).entries.push(story);
  }
  if(!byLead.size) return '';
  return '<details class="v2-details" data-cast-journal><summary>成員故事 · 按主角重睇</summary>'+
    [...byLead.values()].map(({name,entries})=>'<details><summary>'+escape(name)+'</summary>'+
      entries.map(story=>{
        const first=story.scenes[0],last=story.scenes.at(-1);
        return '<article><h3>'+escape(first.title)+'</h3><p>'+escape(first.detail)+' · 第 '+first.chapterWeek+
          (last.chapterWeek===first.chapterWeek?'':' 至 '+last.chapterWeek)+' 週</p>'+
          (last.journalHint?'<p>'+escape(last.journalHint)+'</p>':'')+
          '<button type="button" class="v2-secondary-button" data-v2-action="replay-ensemble" data-story="'+escape(story.id)+
          '">重播 '+story.scenes.length+' 幕</button></article>';
      }).join('')+'</details>').join('')+'</details>';
}
