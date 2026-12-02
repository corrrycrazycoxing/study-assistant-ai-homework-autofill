/* Runs only in an explicitly requested local fixture iframe. */
(() => {
 const params=new URLSearchParams(location.search),id=params.get('demoCase'),token=params.get('demoToken');
 if(!['127.0.0.1','localhost'].includes(location.hostname)||window.parent===window||!token)return;
 const send=(type,extra={})=>parent.postMessage({source:'study-course-rehearsal',id,token,type,...extra},location.origin);
 let active=false,finished=false,observer,timer,started=0,last='',events=0;
 function output(){return document.querySelector('#results,#result')?.textContent||'';}
 function finish(status,details){if(finished)return;finished=true;active=false;observer?.disconnect();clearTimeout(timer);send('result',{status,details,checks:(details.match(/\bPASS\b/g)||[]).length,durationMs:Date.now()-started});}
 function check(){if(!active)return;const text=output();if(text!==last){last=text;send('progress',{text:text.slice(-2400)});}if(/(?:^|\n)\s*(?:FAIL|ERROR)\b/.test(text))finish('failed',text);else if(/ALL CHECKS PASSED/.test(text))finish('passed',text);}
 addEventListener('message',event=>{
  const m=event.data;if(event.source!==parent||event.origin!==location.origin||m?.source!=='study-course-rehearsal-control'||m.token!==token||m.id!==id||!['run','resume'].includes(m.type)||active||finished)return;
  if(m.type==='resume'){active=true;started=Date.now();observer=new MutationObserver(check);observer.observe(document.body,{subtree:true,childList:true,characterData:true});timer=setTimeout(()=>finish('failed',output()+'\nFAIL: Reloaded fixture did not complete.'),90000);check();return;}
  const buttons=[...document.querySelectorAll('button')].filter(b=>b.textContent.trim()===m.label&&b.getClientRects().length&&!b.disabled);
  if(buttons.length!==1){send('notReady',{text:'Waiting for local fixture controls: '+m.label});return;}
  active=true;started=Date.now();send('started');observer=new MutationObserver(check);observer.observe(document.body,{subtree:true,childList:true,characterData:true});
  timer=setTimeout(()=>finish('failed',output()+'\nFAIL: Local fixture exceeded its time limit.'),Math.min(150000,m.timeout||90000));
  try{buttons[0].click();check();}catch(error){finish('failed','FAIL: '+error.message);}
 });
 // Observe events without changing answer values or grading behavior.
 for(const kind of ['input','change','click'])document.addEventListener(kind,event=>{if(!active||events++>180)return;const el=event.target;if(!el?.matches?.('input,select,textarea,button,[role="option"]'))return;send('event',{text:kind+' · '+String(el.getAttribute('aria-label')||el.textContent||el.name||el.id||el.tagName).trim().replace(/\s+/g,' ').slice(0,100)});},true);
 addEventListener('securitypolicyviolation',event=>{send('event',{text:'Blocked external operation · '+event.violatedDirective});});
 send('ready');
 // Reload recovery cases replace this document: the new driver can observe the
 // fixture's own restored run rather than clicking its test button a second time.
 if(params.get('demoResume')==='1'){active=true;started=Date.now();observer=new MutationObserver(check);observer.observe(document.body,{subtree:true,childList:true,characterData:true});timer=setTimeout(()=>finish('failed',output()+'\nFAIL: Reloaded fixture did not complete.'),90000);check();}
})();
