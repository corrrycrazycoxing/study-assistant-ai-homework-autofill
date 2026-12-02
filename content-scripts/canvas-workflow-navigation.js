/* Fixed navigation operations for a background-owned experimental workflow. */
(() => {
  if(globalThis.__studyExperimentalNavigation)return;
  globalThis.__studyExperimentalNavigation=true;
  let busy=false,runId='',acted='',rejected=0;
  const host=document.createElement('div'),root=host.attachShadow({mode:'open'});
  host.id='study-experimental-workflow';
  host.style.cssText='position:fixed;bottom:16px;left:16px;z-index:2147483647';
  root.innerHTML='<style>section{background:#141925;color:#edf1ff;border:1px solid #6d7da5;border-radius:10px;padding:10px;font:13px system-ui;max-width:340px}button{background:#693c4d;color:white;border:1px solid #a27686;border-radius:6px;padding:6px;cursor:pointer}p{margin:6px 0}</style><section><b>Experimental Course Auto</b><p role="status"></p><button>Stop workflow</button></section>';
  const status=root.querySelector('p');document.body.append(host);
  const dispose=()=>{host.remove();clearInterval(timer);globalThis.__studyExperimentalNavigation=false;};
  const send=(type,extra={})=>chrome.runtime.sendMessage({type,runId,...extra});
  root.querySelector('button').onclick=async()=>{const r=await send('canvasWorkflowStopTask');if(r?.received){dispose();}};
  function links(){
    const found=[...document.querySelectorAll('a[href],iframe[src]')].map(el=>({el,url:el.tagName==='IFRAME'?el.src:el.href,kind:el.tagName==='IFRAME'?'iframe':'anchor'}));
    for(const form of document.querySelectorAll('form[action]')){
      if(form.method.toLowerCase()!=='post')continue;
      try{const url=new URL(form.action);found.push({el:form,url:url.origin+url.pathname,kind:'form'});}catch{}
    }
    return found;
  }
  async function tick(){
    if(busy)return;busy=true;
    try{
      const found=links(),result=await send('canvasWorkflowStep',{links:found.slice(0,1000).map(({url,kind})=>({url,kind}))});
      if(!result?.received){if(++rejected>=8)dispose();return;}
      rejected=0;
      if(!result.run){dispose();return;}
      const run=result.run;runId=run.id;
      if(['native','done','stopped'].includes(run.phase)){dispose();return;}
      status.textContent=run.error||run.title+' · Step '+(run.index+1)+' of '+run.steps.length;
      if(result.launch&&acted!==run.id+':launch'){
        const label=run.platform==='mindtap'?'mindtap|cengage':'pearson|mylab';
        const launchers=[...document.querySelectorAll('button,a,input[type="submit"]')].filter(el=>{
          const name=(el.innerText||el.value||'').trim();
          return el.getClientRects().length&&!el.disabled&&(/^Load .+ in a new window$/i.test(name)||new RegExp('^(?:open|launch|load) (?:'+label+')(?: in (?:a )?new (?:window|tab))?$','i').test(name));
        });
        if(launchers.length===1){
          const button=launchers[0],form=button.form||button.closest('form');
          const allowed=await send('canvasWorkflowLaunch');
          if(allowed?.received){
            acted=run.id+':launch';
            // Preserve Canvas's own LTI submission while keeping the owned tab.
            if(form)form.target='_self';
            button.click();
          }
        }
        return;
      }
      if(result.handoff){status.textContent='Starting '+run.platform+' Course Mode…';await send('canvasWorkflowHandoff');return;}
      if(result.action&&acted!==run.id+':'+run.index){
        const destination=new URL(result.action.url);
        const candidates=found.filter(link=>link.url===result.action.url||result.action.kind==='form'&&link.kind==='form'&&link.url===destination.origin+destination.pathname);
        const forms=candidates.filter(link=>link.kind==='form');
        if(result.action.kind==='form'&&forms.length!==1)return;
        const form=forms[0];
        const anchor=candidates.find(link=>link.kind==='anchor'&&link.el.getClientRects().length);
        const allowed=await send('canvasWorkflowNavigating',{url:result.action.url});
        if(!allowed?.received)return;
        if(form&&result.action.kind==='form'){
          acted=run.id+':'+run.index;form.el.target='_self';form.el.requestSubmit();
        }else if(anchor){acted=run.id+':'+run.index;anchor.el.target='_self';anchor.el.click();}
        else if(candidates.some(link=>link.kind==='iframe')){acted=run.id+':'+run.index;location.assign(result.action.url);}

      }
    }catch(error){status.textContent=error.message;}finally{busy=false;}
  }
  const timer=setInterval(tick,1200);void tick();
})();
