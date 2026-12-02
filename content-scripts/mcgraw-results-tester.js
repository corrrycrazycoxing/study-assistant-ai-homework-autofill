/* Results list remains open; only a diagnostic copy clicks View attempt. */
(() => {
  if(window!==window.top||!StudyMcGrawResults.listUrl(location.href))return;
  const R=StudyMcGrawResults,send=(type,extra={})=>chrome.runtime.sendMessage({type,...extra});
  const host=document.createElement('div');host.id='study-mcgraw-results-tester';host.style.cssText='position:fixed!important;right:16px!important;top:16px!important;bottom:auto!important;height:auto!important;width:370px;max-width:calc(100vw - 32px);z-index:2147483647';
  const root=host.attachShadow({mode:'open'});root.innerHTML='<style>:host{font:14px/1.5 system-ui;color:#eef1ff}*{box-sizing:border-box}section{display:flex;flex-direction:column;max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);overflow:hidden;padding:16px;background:#141925;border:1px solid #8297dc;border-radius:14px;box-shadow:0 4px 20px #0005}header{display:flex;flex-shrink:0;align-items:center;justify-content:space-between;gap:8px}#body{overflow:auto;min-height:0;overflow-wrap:anywhere}h2{font-size:16px;margin:0}button{background:#5365ee;color:white;border:1px solid #8297dc;border-radius:7px;padding:8px;margin:5px 5px 5px 0;font:inherit;cursor:pointer}button:disabled{opacity:.5}small{color:#bfcae2}progress{width:100%}ul{max-height:30vh;overflow:auto;padding-left:20px}[hidden]{display:none!important}</style><section><header><h2>McGraw Results tester</h2><button id="min">Minimize</button></header><div id="body"><p id="status" role="status">Find sliders, drag controls and other graph interactions in submitted attempts.</p><progress id="progress" value="0" max="1"></progress><button id="start">Scan submitted attempts</button><button id="stop" disabled>Stop tester</button><p><small>Opens each review in a separate tab. SmartBook stays on the Canvas Recharge workflow. No answers or new attempts are created here.</small></p><details id="report"><summary>Inspection report</summary><ul id="issues"></ul></details></div></section>';
  document.body.append(host);const el=id=>root.getElementById(id);
  let busy=false,launched=false,waiting=0;
  el('min').onclick=()=>{el('body').hidden=!el('body').hidden;el('min').textContent=el('body').hidden?'Expand':'Minimize';};
  function render(run){
    if(!run)return;const item=run.items[run.index],active=!['done','found'].includes(run.phase);el('start').disabled=active;el('stop').disabled=!active;
    el('status').textContent=run.phase==='found'?'Tagged '+item?.title+' · the question is left open.':run.phase==='done'?'Inspection finished. Review the report below.':`${run.phase==='launching'?'Opening review':run.phase==='inspecting'?'Inspecting questions':'Moving through attempts'} · ${run.index} of ${run.items.length} · ${item?.title||''}`;
    el('progress').max=Math.max(1,run.items.length);el('progress').value=run.phase==='done'?run.items.length:run.index;
    el('issues').replaceChildren(...run.issues.map(issue=>{const li=document.createElement('li');const link=StudyCourseUI.titleLink({...issue,title:issue.title+' · attempt '+issue.attempt,url:issue.playerUrl||issue.url});li.append(link,document.createTextNode(' · '+[issue.question,issue.reason].filter(Boolean).join(' · ')));return li;}));
    if(['found','done'].includes(run.phase))el('report').open=true;
  }
  async function check(){
    if(busy)return;busy=true;
    try{
      const state=await send('mcgrawResultsState');if(!state?.received)return;
      if(state.worker){
        host.hidden=true;if(!state.launch||launched)return;
        const target=R.target(document,state.item);if(!target){if(!waiting)waiting=Date.now();if(Date.now()-waiting>15000)await send('mcgrawResultsIssue',{reason:'No unique rendered View attempt control matched this assignment.'});return;}
        if(target.toggle?.getAttribute('aria-expanded')!=='true'){target.toggle?.click();return;}
        if(!target.link.getClientRects().length)return;
        const permit=await send('mcgrawResultsLaunch',state.item);if(!permit?.launch)return;
        // Resolve again after authorization so rerenders cannot click a stale row.
        const current=R.target(document,state.item);if(current?.link!==target.link){await send('mcgrawResultsIssue',{reason:'Attempt controls changed before launch.'});return;}
        launched=true;target.link.click();return;
      }
      render(state.run);
    }catch(error){el('status').textContent=error.message||'Results tester disconnected.';}finally{busy=false;}
  }
  el('start').onclick=async()=>{try{const result=await send('mcgrawResultsStart',{items:R.discover(document)});if(!result?.received)throw Error(result?.error||'The tester could not start.');render(result.run);await check();}catch(error){el('status').textContent=error.message;}};
  el('stop').onclick=async()=>{try{const result=await send('mcgrawResultsStop');render(result.run);}catch(error){el('status').textContent=error.message;}};
  setInterval(check,1800);check();
})();
