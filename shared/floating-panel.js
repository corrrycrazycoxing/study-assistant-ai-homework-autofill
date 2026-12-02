/* Shared floating-panel docking. Stores a corner only, never page content. */
(() => {
  'use strict';
  if(globalThis.StudyFloatingPanel)return;
  const corners=['top-left','top-right','bottom-left','bottom-right'],gap=14;
  const valid=value=>corners.includes(value);
  function target(corner,size,viewport){
    const width=Math.max(0,viewport.width),height=Math.max(0,viewport.height);
    return {x:corner.endsWith('right')?Math.max(gap,width-size.width-gap):Math.min(gap,Math.max(0,width-size.width)),y:corner.startsWith('bottom')?Math.max(gap,height-size.height-gap):Math.min(gap,Math.max(0,height-size.height))};
  }
  function nearest(rect,viewport){return (rect.y+rect.height/2<viewport.height/2?'top':'bottom')+'-'+(rect.x+rect.width/2<viewport.width/2?'left':'right');}
  function clampPosition(point,size,viewport){return {x:Math.max(0,Math.min(Math.max(0,viewport.width-size.width),point.x)),y:Math.max(0,Math.min(Math.max(0,viewport.height-size.height),point.y))};}
  const mounted=new WeakMap(),controllers=new Set();
  function attach(host,{handle,key=host.id}={}){
    if(mounted.has(host))return mounted.get(host);
    if(!handle)return null;
    const root=host.shadowRoot||host,storeKey='floatingPanelCorner:'+key;
    let corner=null,drag=null,animation=null,settling=null,revision=0,disposed=false,writing=false;
    let heightLimited=false,widthLimited=false;
    const viewport=()=>({width:window.innerWidth,height:window.innerHeight});
    const rect=()=>{const r=host.getBoundingClientRect();return {x:r.left,y:r.top,width:r.width,height:r.height};};
    const set=(name,value)=>{if(host.style.getPropertyValue(name)!==value||host.style.getPropertyPriority(name)!=='important')host.style.setProperty(name,value,'important');};
    function fit(){
      const bounds=host.getBoundingClientRect(),view=viewport();
      const surface=root.querySelector?.('.card,section,details')||host;
      if(bounds.height>view.height-gap*2||heightLimited){
        heightLimited=true;const limit='calc(100dvh - '+gap*2+'px)';if(surface.style.getPropertyValue('max-height')!==limit)surface.style.setProperty('max-height',limit,'important');if(surface.style.getPropertyValue('overflow-y')!=='auto')surface.style.setProperty('overflow-y','auto','important');
      }
      if(bounds.width>view.width-gap*2||widthLimited){widthLimited=true;set('max-width','calc(100vw - '+gap*2+'px)');set('box-sizing','border-box');}
    }
    function paint(){
      if(disposed||(!corner&&!drag&&!settling))return;
      writing=true;set('position','fixed');set('transform','none');set('margin','0');
      const point=drag||settling;
      if(point){set('left',point.x+'px');set('top',point.y+'px');set('right','auto');set('bottom','auto');}
      else {set('left',corner.endsWith('left')?gap+'px':'auto');set('right',corner.endsWith('right')?gap+'px':'auto');set('top',corner.startsWith('top')?gap+'px':'auto');set('bottom',corner.startsWith('bottom')?gap+'px':'auto');}
      writing=false;
    }
    async function save(){
      try{await chrome.storage.local.set({[storeKey]:corner});moveButton.title='Drag to move · Arrow keys dock to a corner';}
      catch{moveButton.title='Moved for this page. Position could not be saved.';}
    }
    function cancelAnimation(){if(animation!==null)cancelAnimationFrame(animation);animation=null;settling=null;}
    function dock(next,{persist=true,animate=true}={}){
      if(!valid(next)||disposed)return;
      const before=rect();cancelAnimation();corner=next;drag=null;revision++;fit();paint();
      const after=rect(),reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if(animate&&!reduce&&before.width&&after.width){
        const began=performance.now();settling={x:before.x,y:before.y};paint();
        const frame=now=>{
          const t=Math.min(1,Math.max(0,(now-began)/440)),ease=1-Math.pow(1-t,3);
          settling={x:before.x+(after.x-before.x)*ease,y:before.y+(after.y-before.y)*ease};paint();
          if(t<1)animation=requestAnimationFrame(frame);else{animation=null;settling=null;paint();}
        };
        animation=requestAnimationFrame(frame);
      }
      moveButton.setAttribute('aria-label','Move panel · '+next.replace('-',' ')+' · Arrow keys choose a corner');
      if(persist)save();
    }
    const moveButton=document.createElement('button');moveButton.type='button';moveButton.dataset.studyPanelMove='true';moveButton.textContent='⠿';moveButton.title='Drag to move · Arrow keys dock to a corner';moveButton.setAttribute('aria-label','Move panel · Drag or use arrow keys');
    moveButton.style.cssText='font:20px/1 system-ui;cursor:grab;touch-action:none;flex:0 0 auto;align-self:center;min-width:26px;min-height:28px;padding:2px 4px;margin:0 4px;border:0;background:transparent;color:inherit;opacity:.7;border-radius:5px;';
    handle.append(moveButton);const oldTouch=handle.style.touchAction;handle.style.touchAction='none';handle.style.cursor='grab';
    const interactive='button,a,input,textarea,select,summary,[role="button"],[contenteditable]';
    function down(event){
      if(event.button!==0||event.isPrimary===false||disposed)return;
      const path=event.composedPath();
      if(path.some(node=>node!==moveButton&&node!==handle&&node.matches?.(interactive)))return;
      const initial=rect();if(!initial.width||!initial.height)return;
      cancelAnimation();revision++;
      drag={id:event.pointerId,startX:event.clientX,startY:event.clientY,originX:initial.x,originY:initial.y,x:initial.x,y:initial.y,width:initial.width,height:initial.height,moved:false,previous:corner};
      try{handle.setPointerCapture(event.pointerId);}catch{}
      event.preventDefault();
    }
    function move(event){
      if(!drag||event.pointerId!==drag.id)return;
      const dx=event.clientX-drag.startX,dy=event.clientY-drag.startY;
      if(!drag.moved&&Math.hypot(dx,dy)<5)return;
      drag.moved=true;Object.assign(drag,clampPosition({x:drag.originX+dx,y:drag.originY+dy},drag,viewport()));paint();handle.style.cursor='grabbing';moveButton.style.cursor='grabbing';event.preventDefault();
    }
    function release(event,cancelled=false){
      if(!drag||event.pointerId!==drag.id)return;
      const current=drag;drag=null;handle.style.cursor='grab';moveButton.style.cursor='grab';
      if(current.moved){
        if(cancelled&&current.previous)dock(current.previous,{persist:false});else dock(nearest({x:current.x,y:current.y,width:current.width,height:current.height},viewport()));
        suppressClick=true;setTimeout(()=>{suppressClick=false;},0);
      }
      try{if(handle.hasPointerCapture?.(event.pointerId))handle.releasePointerCapture(event.pointerId);}catch{}
    }
    let suppressClick=false;
    const click=event=>{if(suppressClick){event.preventDefault();event.stopImmediatePropagation();}};
    const up=event=>release(event),cancel=event=>release(event,true);
    const keydown=event=>{
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
      event.preventDefault();event.stopPropagation();
      const current=corner||nearest(rect(),viewport()),[vertical,horizontal]=current.split('-');
      dock(event.key==='ArrowLeft'?vertical+'-left':event.key==='ArrowRight'?vertical+'-right':event.key==='ArrowUp'?'top-'+horizontal:'bottom-'+horizontal);
    };
    handle.addEventListener('pointerdown',down);handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',up);handle.addEventListener('pointercancel',cancel);handle.addEventListener('lostpointercapture',cancel);handle.addEventListener('click',click,true);moveButton.addEventListener('keydown',keydown);
    const styles=new MutationObserver(()=>{if(!writing)paint();});styles.observe(host,{attributes:true,attributeFilter:['style']});
    const resize=()=>{if(corner||drag)fit();if(animation!==null)cancelAnimation();if(drag){Object.assign(drag,clampPosition(drag,drag,viewport()));}paint();};window.addEventListener('resize',resize);
    let sizeObserver;if(typeof ResizeObserver!=='undefined'){sizeObserver=new ResizeObserver(resize);sizeObserver.observe(host);}
    const initialRevision=revision;
    try{Promise.resolve(chrome.storage.local.get(storeKey)).then(data=>{if(!disposed&&revision===initialRevision&&valid(data?.[storeKey]))dock(data[storeKey],{persist:false,animate:false});}).catch(()=>{});}catch{}
    const controller={dock,get corner(){return corner;},destroy(){disposed=true;cancelAnimation();styles.disconnect();sizeObserver?.disconnect();window.removeEventListener('resize',resize);for(const [name,fn] of [['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',cancel],['lostpointercapture',cancel]])handle.removeEventListener(name,fn);handle.removeEventListener('click',click,true);moveButton.removeEventListener('keydown',keydown);moveButton.remove();handle.style.touchAction=oldTouch;controllers.delete(controller);mounted.delete(host);},host};
    mounted.set(host,controller);controllers.add(controller);return controller;
  }
  // Only extension-owned floating surfaces. Native site dialogs and the docked
  // Chrome side panel are never changed. A late-mounted shadow header is retried.
  const panels={
    'study-assignment-ui':['assignment','.heading'],
    'study-canvas-mcgraw-course':['course','.heading'],
    'study-pearson-course-shell':['course','.bar'],
    'study-pearson-course':['course','.study-course-heading,.heading,.card > h2'],
    'study-mindtap-course':['course','.heading'],
    'study-canvas-quiz-launch':['quiz-launch',':scope > div'],
    'study-connect-assistant':['assignment','section > h3'],
    'canvas-assistant-panel':['assignment','summary'],
    'mylab-assistant-panel':['assignment','summary'],
    'mindtap-assistant-panel':['assignment','summary'],
    'study-first-use':['setup','section > strong'],
    'study-notebook-cleanup':['notebook-cleanup','.cleanup-heading'],
    'study-hirevue':['interview','h2,h3'],
    'study-interview-helper':['interview','.bar,.heading,header,h2,h3,strong,b'],
    'study-prevent-zone':['prevent-zone','h2,h3'],
    'study-mcgraw-results-tester':['results-tester','header,.heading,h2,h3'],
    'study-experimental-workflow':['workflow','section > b']
  };
  const pending=new Map();let scheduled=false;
  function scan(){
    scheduled=false;
    for(const controller of controllers)if(!controller.host.isConnected)controller.destroy();
    for(const [host,observer] of pending)if(!host.isConnected){observer.disconnect();pending.delete(host);}
    for(const [id,[key,selector]] of Object.entries(panels)){
      const host=document.getElementById(id);if(!host||mounted.has(host))continue;
      const root=host.shadowRoot||host;let handle=root.querySelector(selector);
      if(handle?.matches('h2,h3,strong,b')){
        // Keep heading semantics, with the move button beside the title.
        const wrapper=document.createElement('div');wrapper.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:6px';handle.before(wrapper);wrapper.append(handle);handle=wrapper;
      }
      if(handle){pending.get(host)?.disconnect();pending.delete(host);attach(host,{key,handle});}
      else if(!pending.has(host)){const observer=new MutationObserver(schedule);observer.observe(root,{childList:true,subtree:true});pending.set(host,observer);}
    }
  }
  function schedule(){if(scheduled)return;scheduled=true;queueMicrotask(scan);}
  globalThis.StudyFloatingPanel={attach,target,nearest,clampPosition,corners,scan};
  if(typeof document!=='undefined'){
    const observer=new MutationObserver(records=>{if(records.some(record=>record.addedNodes.length||record.removedNodes.length))schedule();});
    observer.observe(document.documentElement||document,{childList:true,subtree:true});schedule();
  }
})();
