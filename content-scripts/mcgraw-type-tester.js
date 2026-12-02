/* One-session inspection only. Never writes fields or clicks grade/submit/Begin. */
(() => {
  if(window!==window.top)return;
  const send=(type,extra={})=>chrome.runtime.sendMessage({type,...extra});
  const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
  const visible=e=>e?.getClientRects().length&&!e.closest('[hidden],[aria-hidden="true"]');
  let busy=false,finished=false,last='',stable=0,awaiting='',waitingSince=0,count=0,rewound=false,backCount=0;
  const visited=new Set();let host;
  function show(text){if(!host){host=document.createElement('div');host.id='study-mcgraw-type-tester';host.style.cssText='position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#141925;color:white;padding:12px;border:1px solid #949fff;border-radius:10px;max-width:70vw';document.body.append(host);}host.textContent='Question type tester · '+text;}
  function docs(doc=document,seen=new Set()){
    if(seen.has(doc))return [];seen.add(doc);const found=[doc];
    for(const frame of doc.querySelectorAll('iframe')){if(!visible(frame))continue;try{if(frame.contentDocument)found.push(...docs(frame.contentDocument,seen));}catch{}}
    return found;
  }
  function detect(documents){
    const types=new Set();
    for(const doc of documents){
      let scope=doc.body;
      if(doc===document){const root=doc.querySelector('.question-wrap'),marker=doc.querySelector('#question-info-holder');scope=root;for(let parent=marker?.parentElement;parent&&parent!==doc.body;parent=parent.parentElement){if(root&&parent.contains(root)){scope=parent;break;}}}
      if(!scope)continue;
      for(const node of scope.querySelectorAll('input[type="range"],[role="slider"],[draggable="true"],.drag-drop,.matching,.hotspot,canvas')){
        if(!visible(node)||node.closest('.video-player,.video-js,.audio-player,[aria-label="Video Player"],#study-assignment-ui,.study-pace-controls'))continue;
        types.add(node.matches('input[type="range"],[role="slider"]')?'Slider':node.matches('canvas,.hotspot')?'Canvas / hotspot':'Drag / matching');
      }
    }
    return [...types];
  }
  async function finish(reason,found=false,question=''){
    finished=true;show(reason);await send('canvasCourseInspectResult',{reason,found,question});
  }
  async function check(){
    if(busy||finished)return;busy=true;
    try{
      const state=await send('canvasCourseInspect',{ready:!!document.querySelector('.question-wrap')});if(!state?.inspect){if(host)host.textContent='Question type tester stopped.';return;}
      const unavailable=document.querySelector('#post-submission-content');
      if(visible(unavailable)&&/Your instructor is not displaying scores right now\./i.test(clean(unavailable.textContent))){
        await finish('Review unavailable: McGraw is not displaying this submitted attempt. Revisit through Canvas if another attempt is available.');return;
      }
      const documents=docs(),question=clean(document.querySelector('.footer__progress__heading')?.textContent||document.querySelector('#question-info-holder')?.textContent);
      if(documents.some(doc=>[...doc.querySelectorAll('[role="dialog"],.modal.show')].some(visible))){await finish('Navigation requires a dialog response; inspect this assignment manually.',false,question);return;}
      const root=document.querySelector('.question-wrap'),key=location.hash+'|'+question+'|'+clean(root?.textContent).slice(0,500);
      if(!root||!visible(root)){
        if(!waitingSince)waitingSince=Date.now();if(Date.now()-waitingSince>30000)await finish('Question/review controls did not become readable.');return;
      }
      if(awaiting){if(key===awaiting){if(Date.now()-waitingSince>12000)await finish('Next did not open another question.',false,question);return;}awaiting='';last='';stable=0;}
      stable=key===last?stable+1:1;last=key;if(stable<2)return;
      const progress=question.match(/(?:Question\s+)?(\d+)\s+of\s+(\d+)/i);
      if(!rewound&&progress&&Number(progress[1])>1){
        const previous=[...document.querySelectorAll('a,button')].filter(e=>visible(e)&&!e.disabled&&e.getAttribute('aria-disabled')!=='true'&&/^(?:prev|previous)(?: question)?$/i.test(clean(e.getAttribute('aria-label')||e.textContent)));
        if(previous.length!==1||++backCount>200){await finish('Could not return to the first question; manual review needed.',false,question);return;}
        if(!(await send('canvasCourseInspect',{ready:true}))?.inspect)return;
        awaiting=key;waitingSince=Date.now();show('Returning to Question 1 for inspection…');previous[0].click();return;
      }
      rewound=true;
      if(visited.has(key)){await finish('Reached a previously inspected question.',false,question);return;}
      visited.add(key);count++;const types=detect(documents);
      if(types.length){await finish('Found '+types.join(', ')+' · '+question,true,question);return;}
      if(documents.some(doc=>[...doc.querySelectorAll('iframe')].some(frame=>{if(!visible(frame))return false;try{return !frame.contentDocument;}catch{return true;}}))){await finish('An embedded question could not be inspected; review it manually.',false,question);return;}
      if(count>=200||progress&&Number(progress[1])>=Number(progress[2])){await finish('No match found in '+count+' inspected questions. Review manually if needed.',false,question);return;}
      const next=[...document.querySelectorAll('.footer__link--next')].filter(e=>visible(e)&&!e.disabled&&e.getAttribute('aria-disabled')!=='true');
      if(next.length!==1){await finish('No unique Next question control; '+count+' questions inspected.',false,question);return;}
      // Reauthorize immediately before navigation. The tester never starts answer Auto.
      if(!(await send('canvasCourseInspect',{ready:true}))?.inspect)return;
      show('Inspected '+count+' questions · moving to the next');awaiting=key;waitingSince=Date.now();next[0].click();
    }catch(error){finished=true;show(error.message||'Inspection disconnected.');}finally{busy=false;}
  }
  setInterval(check,1800);check();
})();
