/* Uses the production reader; never requests AI, edits answers or grades. */
(() => {
  const clean=value=>String(value||'').replace(/\s+/g,' ').trim();
  const visible=node=>node?.isConnected&&node.getClientRects().length&&!node.closest('[hidden],[aria-hidden="true"],.q4-explanation');
  function prompt(node){
    if(node?.nodeType===3)return node.textContent;
    if(!node||!visible(node)||node.matches('input,textarea,select,option,button,svg,canvas,script,style,.q4-select-container,.q4-explanation,.q4-task-scoring,.q4-numericEntry-answer'))return '';
    return [...node.childNodes].map(prompt).join(' ');
  }
  function overviewURL(doc=document){
    const here=new URL(doc.location.href);
    if(here.searchParams.get('quiz_action')==='showContents')return here.href;
    const links=[...doc.querySelectorAll('a[href]')].filter(link=>visible(link)&&/^Back to Assignment$/i.test(clean(link.textContent||link.getAttribute('aria-label'))));
    if(links.length!==1)return null;
    const raw=links[0].getAttribute('href'),match=/^javascript:jumpTo\(\s*['"]([^'"]+)['"]\s*\)\s*;?$/i.exec(raw);
    try{const u=new URL(match?match[1]:raw,here.origin);return u.origin===here.origin&&u.pathname===here.pathname&&u.searchParams.get('ctx')===here.searchParams.get('ctx')&&u.searchParams.get('quiz_action')==='showContents'?u.href:null;}catch{return null;}
  }
  function capture(root,read){
    let snap,error='';try{snap=read(root);}catch(e){error=clean(e.message);}
    const taskNodes=[...root.querySelectorAll('.q4-task')].filter(visible);
    const parts=(taskNodes.length?taskNodes:[root]).slice(0,30).map((part,index)=>{
      const fields=(snap?.fields||[]).filter(field=>part===root||part.contains(field.el)||field.graph?.charts?.some(chart=>part.contains(chart.svg)));
      const types=[...new Set(fields.map(field=>field.kind==='graph'?'Graph: '+(snap.graph?.mode||'unknown'):field.kind))];
      const issues=[];
      const extra=[...part.querySelectorAll('input[type="range"],[role="slider"],[draggable="true"],canvas,iframe,[contenteditable="true"],input[type="file"],video,audio')].filter(visible);
      for(const node of extra){const kind=node.matches('input[type="range"],[role="slider"]')?'Slider':node.matches('[draggable="true"]')?'Drag / matching':node.tagName==='CANVAS'?'Canvas / hotspot':node.tagName==='IFRAME'?'Embedded player':node.matches('[contenteditable]')?'Rich text':node.matches('input[type="file"]')?'File upload':'Media';if(!types.includes(kind))types.push(kind);if(!issues.includes(kind+' integration needed'))issues.push(kind+' integration needed');}
      const graphs=[...part.querySelectorAll('svg')].filter(node=>globalThis.StudyMedia?.drawn(node));
      if(snap?.manualGraph&&graphs.length&&(!snap.graph||!part.contains(snap.graph.svg)))issues.push('Unrecognized editable graph integration needed');
      if(snap?.incomplete)issues.push('Some answer controls were not recognized; inspect this part');
      if(error)issues.push('Reader could not inspect this question: '+error);
      const score=[...part.querySelectorAll('.q4-task-scoring')].some(visible);
      if(!fields.length&&!extra.length&&!score&&!issues.length)issues.push(graphs.length?'Graph or reference needs manual classification':'No recognized answer controls; manual classification needed');
      if(score&&!fields.length)types.push('Scored result (original controls unavailable)');
      const label=clean(part.querySelector('.q4-task-title,.q4-part-title,h3,h4')?.textContent)||'Part '+(index+1);
      // Use the reader's prompt extractor upstream, never field values/answers.
      const excerpt=clean(prompt(part.querySelector('.q4-prompt'))).slice(0,600);
      return {label,prompt:excerpt,types,issues};
    });
    const step=clean(root.querySelector('.msp-step-title,.msp-progress,[class*="step-label"]')?.textContent)||clean(root.textContent).match(/\bSTEP\s+\d+\s+of\s+\d+\b/i)?.[0]||'';
    const limitations=[];
    if(/STEP\s+\d+\s+of\s+\d+/i.test(step))limitations.push('Only '+step+' was visible. Later steps requiring grading were not opened.');
    if(parts.some(part=>part.types.includes('Scored result (original controls unavailable)')))limitations.push('Scored results do not prove support for the original editable controls.');
    if(taskNodes.length>30)limitations.push('Only the first 30 visible parts were inspected.');
    return {guid:new URL(location.href).searchParams.get('quiz_probGuid'),question:(clean(prompt(root.querySelector('.q4-container-root')))||clean(root.querySelector('.q4-problem-title')?.textContent)).slice(0,2000),step,parts,limitations};
  }
  function create({read,roots,items,overview,isBusy,show}){
    let busy=false,navigating=false,active=false,signature='',stable=0,lastAt=0;
    const send=(type,more={})=>chrome.runtime.sendMessage({type,...more});
    function existing(){
      for(const root of roots()){
        let snap;try{snap=read(root);}catch{if([...root.querySelectorAll('input,textarea,select,[aria-checked="true"],[aria-selected="true"]')].some(node=>visible(node)&&(/^(?:radio|checkbox)$/.test(node.type)?node.checked:node.matches('input,textarea,select')?!!node.value: true)))return true;continue;}
        if(snap.answeredFields?.length||snap.graph?.populated)return true;
      }return false;
    }
    async function tick(){
      if(busy||navigating||Date.now()-lastAt<750)return;busy=true;lastAt=Date.now();
      try{
        const current=roots()[0],list=overview()?items():null;
        if(!current&&!list?.length)return;
        const key=location.href+'|'+(current?clean(current.querySelector('.q4-problem-title')?.textContent)+'|'+current.querySelectorAll('input,svg,select,.q4-task').length:list.map(item=>item.id).join('|'));
        stable=key===signature?stable+1:1;signature=key;if(stable<2)return;
        const result=await send('mindtapInspectVisit',{items:list||undefined,receipt:current?capture(current,read):undefined});
        if(!result?.received){if(result?.error&&active)show(result.error,false);return;}
        active=result.active===true;if(result.note)show(result.note,active);
        if(!result.navigate)return;
        if(isBusy()||existing()){await send('mindtapInspectVisit',{blocked:'Existing answers or answer Auto are present. Save/review the work manually before scanning.'});active=false;show('Scan stopped to preserve existing answers. Partial results are saved.',false);return;}
        const allowed=result.reopen?result:await send('mindtapInspectAuthorize',{revision:result.revision});
        if(!allowed?.received||!allowed.navigate)return;
        const target=new URL(allowed.navigate),here=new URL(location.href);
        if(target.origin!==here.origin||target.pathname!==here.pathname||target.searchParams.get('ctx')!==here.searchParams.get('ctx')||!['showContents','takeQuiz'].includes(target.searchParams.get('quiz_action')))throw Error('Unsafe inspection navigation rejected.');
        if(target.href===here.href)return;
        navigating=true;location.assign(target.href);
      }catch(error){if(active){show('Question scan stopped: '+error.message,false);await send('mindtapInspectStop').catch(()=>{});}active=false;}
      finally{busy=false;}
    }
    chrome.runtime.onMessage.addListener((message,sender,reply)=>{
      if(sender.id!==chrome.runtime.id)return;
      if(message.type==='mindtapInspectPrepare'){
        (async()=>{try{if(isBusy())throw Error('Stop answer Auto before scanning.');if(existing())throw Error('Save/review existing answers and open the assignment question list before scanning.');const target=overviewURL();if(!target)throw Error('Open the assignment question list or a question with Back to Assignment.');const scope=await send('mindtapInspectPrepareFrame');reply({received:true,frame:scope.frame,context:new URL(location.href).searchParams.get('ctx'),overview:target,assignment:clean(document.querySelector('h1,.assignment-title')?.textContent)});}catch(error){reply({received:false,error:error.message});}})();return true;
      }
      if(message.type==='mindtapInspectWake'){signature='';stable=0;tick();reply({received:true});}
      if(message.type==='mindtapInspectStopped'){active=false;show('Question scan stopped. Partial results are saved.',false);reply({received:true});}
    });
    setInterval(tick,900);tick();
    return {active:()=>active,stop:async()=>{await send('mindtapInspectStop');active=false;show('Question scan stopped. Partial results are saved.',false);}};
  }
  globalThis.StudyMindTapInspector={overviewURL,capture,create};
})();
