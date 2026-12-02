/* Read-only, unified view of the metadata captured by course scans. */
(() => {
  const D=()=>globalThis.StudyCourseDates;
  const text=s=>String(s||'').replace(/\s+/g,' ').trim();
  const safeUrl=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&![...u.searchParams.keys()].some(k=>/token|password|authorization|session|ticket|secret/i.test(k))?u.href:'';}catch{return '';}};
  function collect(data){
    const found=new Map();
    function add(item,course,platform,key,updated){
      const title=text(item.title);if(!title)return;
      const dueAt=D().parse(item.dueAt),entry={title,course:text(course.title),courseKey:key,platform,dueAt,dueText:text(item.dueText),url:safeUrl(item.url||item.assignmentUrl||course.url),completed:item.scored===true||item.completed===true||/^(?:submitted|finished|completed)(?:$|\s*$)/i.test(text(item.status)),status:text(item.status)||(item.scored?'Completed':'Listed'),updated};
      const identity=title.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
      let id=key+'|'+platform+'|'+(item.id||entry.url||identity)+'|'+identity+'|'+dueAt;
      const cross=[...found.entries()].filter(([,prior])=>prior.courseKey===key&&prior.platform!==platform&&prior.title.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')===identity&&(prior.dueAt===null||dueAt===null||prior.dueAt===dueAt));
      if(cross.length===1)id=cross[0][0];
      const prior=found.get(id);if(!prior)found.set(id,entry);else found.set(id,{...prior,dueAt:dueAt??prior.dueAt,dueText:entry.dueText||prior.dueText,completed:prior.completed||entry.completed,platform:platform==='Canvas'?prior.platform:platform,status:entry.status==='Listed'?prior.status:entry.status,updated:Math.max(updated||0,prior.updated||0)});
    }
    for(const course of data.catalog?.courses||[]){
      for(const item of course.items||[])add(item,course,'Canvas',course.url,course.scannedAt||data.catalog.finishedAt);
      for(const route of course.discovery?.suggestion?.routes||[]){
        const checked=route.confirmation;if(!checked)continue;
        for(const item of checked.assignments||[])add(item,course,route.platform==='pearson'?'Pearson':'MindTap',course.url,checked.lastChecked);
      }
    }
    for(const course of data.addedCourses||[])for(const item of course.assignments||[])add(item,course,course.platform==='pearson'?'Pearson':'MindTap',course.id,course.lastChecked);
    return [...found.values()].sort((a,b)=>(a.dueAt??Infinity)-(b.dueAt??Infinity)||a.title.localeCompare(b.title));
  }
  function filter(items,{period='next7',from='',to='',course='',completed=false}={},now=Date.now()){
    const policy=period==='unknown'?null:D().policy({duePeriod:period,dueFrom:from,dueTo:to},now);
    return items.filter(item=>(completed||!item.completed)&&(!course||item.courseKey===course)&&(period==='unknown'?item.dueAt===null:period==='all'||D().allowed(item.dueAt,policy,now)));
  }
  function mount(container){
    container.innerHTML='<style>[data-agenda] select,[data-agenda] input[type=date]{font:inherit;background:#303c58;color:#edf1ff;border:1px solid #627298;border-radius:6px;padding:5px;max-width:100%;color-scheme:dark}[data-agenda] summary{cursor:pointer}</style><details data-agenda open><summary style="font-weight:650;padding:8px 0">Upcoming work <span data-agenda-count></span></summary><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0"><label>Show <select data-agenda-period aria-label="Show work due"><option value="today">Due today</option><option value="week">Due this week</option><option value="next7" selected>Next 7 days</option><option value="past">Past due</option><option value="all">All dates</option><option value="unknown">Date unknown</option><option value="custom">Custom dates</option></select></label><button type="button" data-agenda-refresh class="secondary">Refresh inventory</button></div><div data-agenda-range hidden style="display:flex;gap:8px;flex-wrap:wrap"><label>From <input type="date" data-agenda-from aria-label="Upcoming work from"></label><label>Through <input type="date" data-agenda-to aria-label="Upcoming work through"></label></div><details style="margin:6px 0"><summary>View filters</summary><label style="display:block">Course <select data-agenda-course aria-label="Upcoming work course"><option value="">All courses</option></select></label><label style="display:block"><input type="checkbox" data-agenda-completed> Show completed work</label><small>These filters change this view. Work due controls which assignments Course Auto may start.</small></details><p data-agenda-status role="status" style="margin:7px 0;color:#b9c7e4"></p><div data-agenda-list style="max-height:250px;overflow:auto"></div><button type="button" data-agenda-more class="secondary" hidden>Show more</button></details>';
    const el=name=>container.querySelector('[data-agenda-'+name+']');let items=[],limit=6,last='',scanning=false;
    const read=()=>({period:el('period').value,from:el('from').value,to:el('to').value,course:el('course').value,completed:el('completed').checked});
    function draw(){
      const choice=read();el('range').hidden=choice.period!=='custom';let shown;
      try{shown=filter(items,choice);}catch(error){el('status').textContent=error.message;el('list').replaceChildren();el('more').hidden=true;return;}
      const unknown=items.filter(i=>i.dueAt===null&&!i.completed).length;
      el('refresh').disabled=scanning;el('count').textContent='· '+shown.length;el('status').textContent=(scanning?'Updating inventory… · ':'')+shown.length+' assignments'+(unknown?' · '+unknown+' date unknown':'')+(!items.length?' · Scan all courses to populate this view.':'');
      const nodes=[];let previous='';
      for(const item of shown.slice(0,limit)){
        const group=item.dueAt===null?'Date unknown':new Date(item.dueAt).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
        if(group!==previous){const heading=document.createElement('div');heading.textContent=group;heading.style.cssText='font-size:12px;font-weight:650;color:#c1ccf3;margin:12px 0 4px';nodes.push(heading);previous=group;}
        const row=document.createElement('div');row.style.cssText='padding:7px 0;border-bottom:1px solid #62729855';
        const title=document.createElement(item.url?'a':'span');title.textContent=item.title;if(item.url){title.href=item.url;title.target='_blank';title.rel='noopener noreferrer';title.style.color='#c2ccff';}row.append(title);
        const detail=document.createElement('small');detail.style.cssText='display:block;color:#b9c7e4;font-size:11px;margin-top:3px';detail.textContent=item.course+' · '+item.platform+' · '+(item.dueAt===null?item.dueText||'No confirmed due date':new Date(item.dueAt).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}))+(item.completed?' · Completed':'');row.append(detail);nodes.push(row);
      }
      if(!shown.length){const empty=document.createElement('p');empty.textContent='No work matches these view filters.';nodes.push(empty);}
      el('list').replaceChildren(...nodes);el('more').hidden=shown.length<=limit;
    }
    for(const name of ['period','from','to','course','completed'])el(name).onchange=()=>{limit=6;draw();};
    el('more').onclick=()=>{limit+=12;draw();};
    el('refresh').onclick=()=>container.dispatchEvent(new CustomEvent('study-agenda-refresh',{bubbles:true,composed:true}));
    return {render(data){scanning=data.catalog?.phase==='scanning';const next=JSON.stringify([data.catalog?.courses,data.addedCourses,scanning]);if(next===last)return;last=next;items=collect(data);const chosen=el('course').value;el('course').replaceChildren(...[{key:'',title:'All courses'},...[...new Map(items.map(i=>[i.courseKey,{key:i.courseKey,title:i.course}])).values()]].map(c=>{const option=document.createElement('option');option.value=c.key;option.textContent=c.title;return option;}));el('course').value=chosen;draw();}};
  }
  globalThis.StudyCourseAgenda={collect,filter,mount};
})();
