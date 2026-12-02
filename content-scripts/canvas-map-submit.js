/* Finalize only a verified Canvas-owned Connect MAP assignment. */
(() => {
  if(window!==window.top||location.origin!=='https://ezto.mheducation.com'||location.pathname!=='/ext/map/index.html'||globalThis.__studyCanvasMapSubmit)return;
  globalThis.__studyCanvasMapSubmit=true;
  const clean=value=>String(value||'').replace(/\s+/g,' ').trim();
  const visible=el=>!!el?.isConnected&&el.getClientRects().length>0&&!el.closest('[hidden],[aria-hidden="true"]');
  const usable=el=>visible(el)&&!el.disabled&&el.getAttribute('aria-disabled')!=='true';
  const all=(selector,root=document)=>[...root.querySelectorAll(selector)];
  const label=el=>clean(el.getAttribute('aria-label')||el.textContent);
  const button=(pattern,root=document)=>{const matches=all('button',root).filter(el=>usable(el)&&pattern.test(label(el)));return matches.length===1?matches[0]:null;};
  const dialog=pattern=>{const matches=all('[role="dialog"]').filter(el=>visible(el)&&pattern.test(clean(el.querySelector('h1,h2')?.textContent)));return matches.length===1?matches[0]:null;};
  const terminal=()=>{const text=clean(document.querySelector('.footer__progress__heading')?.textContent),m=text.match(/^(?:Question\s+)?(\d+)\s+of\s+(\d+)(?:\s+Total)?$/i);return m&&Number(m[1])>0&&m[1]===m[2]?Number(m[2]):0;};
  function answeredMap(root){
    const percent=clean(root?.querySelector('.intro__progress__heading')?.textContent),text=clean(root?.querySelector('.intro__progress__desc')?.textContent);
    const m=text.match(/^(\d+)\s*(?:out of\s*)?\/\s*(\d+)\s+questions answered$/i);
    return /^100% complete$/i.test(percent)&&m&&Number(m[1])>0&&m[1]===m[2]?Number(m[2]):0;
  }
  async function repairSkipped(map,token,total,submissionId){
    // Native Skipped rows are assessed items. Field-free media can instead be
    // labelled Unanswered, so never blindly select every Unanswered row.
    let target;
    for(let page=0;page<40;page++){
      const candidates=all('button',map).filter(usable).map(el=>({el,match:label(el).match(/^Question\s+(\d+)\b.*\bSkipped$/i)})).filter(x=>x.match&&Number(x.match[1])<total);
      if(candidates.length){target=candidates.sort((a,b)=>Number(a.match[1])-Number(b.match[1]))[0];break;}
      const previous=button(/^Previous page of questions$/i,map);if(!previous)break;
      const before=clean(map.textContent);previous.click();
      await wait(()=>dialog(/Question map$/i)&&clean(map.textContent)!==before,token,'The question map did not finish changing pages.');
    }
    if(!target)return false;
    const question=Number(target.match[1]),before=location.href;
    const response=await send('repair',{submissionId,total,question});
    if(token!==generation||location.href!==before||!usable(target.el))throw Error('The skipped question changed.');
    if(!response?.authorized)throw Error(response?.error||'This skipped question already needed review after a retry.');
    note('Course Auto: returning to skipped question '+question+' of '+total+'…');target.el.click();
    let stable='',since=0;
    await wait(()=>{
      const progress=clean(document.querySelector('.footer__progress__heading')?.textContent),m=progress.match(/^(?:Question\s+)?(\d+)\s+of\s+(\d+)(?:\s+Total)?$/i);
      const root=document.querySelector('.question-wrap'),marker=clean(document.querySelector('#question-info-holder')?.textContent);
      if(location.href===before||dialog(/Question map$/i)||!m||Number(m[1])!==question||Number(m[2])!==total||!root||!new RegExp('^Item\\s+'+question+'\\b','i').test(marker)){stable='';return false;}
      const signature=location.href+'|'+progress+'|'+clean(root.textContent)+'|'+all('iframe',root).map(e=>e.getAttribute('src')).join();
      if(signature!==stable){stable=signature;since=Date.now();return false;}return Date.now()-since>=500;
    },token,'The skipped question did not finish loading.');
    const result=await send('repairReady',{submissionId,question});
    if(!result?.received)throw Error('Course Auto could not resume this skipped question.');
    return true;
  }
  function receipt(){
    const summary=document.querySelector('#post-submission-content.successful-submission'),heading=document.querySelector('#submisison-heading');
    return location.hash==='#/activity/activity-completed'&&visible(summary)&&visible(heading)&&/^You[’']re done!$/i.test(clean(heading.textContent))&&/^You submitted this assignment\./.test(clean(summary.textContent))&&!dialog(/^Ready to submit\?$/i);
  }
  let generation=0,active=false,resumeTried=false;const used=new Set();
  const send=(action,extra={})=>chrome.runtime.sendMessage({type:'canvasCourseMapSubmission',action,...extra});
  const note=text=>globalThis.StudyMonitor?.notice(text);
  async function wait(read,token,message,ms=15000){const end=Date.now()+ms;while(Date.now()<end){if(token!==generation)throw Error('Stopped.');const value=read();if(value)return value;await new Promise(resolve=>setTimeout(resolve,100));}throw Error(message);}
  async function finish(message){
    if(active)return;active=true;const token=++generation,total=terminal(),questionUrl=location.href,submissionId=message.submissionId;
    const guard=()=>{if(token!==generation||location.href!==questionUrl||terminal()!==total)throw Error('The assignment changed or Course Auto stopped.');};
    const authorize=async stage=>{guard();const result=await send('authorize',{submissionId,total,answered:total,stage});guard();if(!result?.authorized)throw Error(result?.error||'Course Auto no longer owns this submission.');};
    try{
      if(!total)throw Error('The last question could not be verified.');
      note('Course Auto: checking every question before submission…');
      const mapButton=button(/\bVisit question map$/i);if(!mapButton)throw Error('The question map control is unavailable or ambiguous.');mapButton.click();
      const map=await wait(()=>dialog(/Question map$/i),token,'The question map did not open.');guard();
      if(answeredMap(map)!==total){
        if(await repairSkipped(map,token,total,submissionId))return;
        throw Error('Connect does not confirm every question is answered. No supported skipped question was found to retry; review the question map.');
      }
      const close=button(/close dialog$/i,map);if(!close)throw Error('The question map could not be closed safely.');close.click();
      await wait(()=>!dialog(/Question map$/i),token,'The question map did not close.');await authorize('open');
      const submit=button(/^Submit$/i);if(!submit)throw Error('The Submit button is unavailable or ambiguous.');submit.click();
      const review=await wait(()=>dialog(/^Ready to submit\?$/i),token,'Connect did not open its submission confirmation.');
      const text=clean(review.textContent);if(/\bunanswered|incomplete|not answered\b/i.test(text))throw Error('Connect reported unfinished questions. Submission stopped for review.');
      await authorize('confirm');const confirm=button(/^Submit$/i,review);if(!confirm)throw Error('The confirmation Submit button is unavailable or ambiguous.');
      note('Course Auto: submitting the completed assignment…');confirm.click();
      await wait(receipt,token,'Connect has not confirmed submission. Review the assignment before continuing.',30000);
      const result=await send('confirmed',{submissionId,confirmed:true});if(!result?.verified)throw Error('Submission receipt could not be matched to this course run.');
    }catch(error){if(token===generation){note('Course Auto needs review: '+error.message);await send('failed',{submissionId,reason:error.message}).catch(()=>{});}}
    finally{if(token===generation)active=false;}
  }
  chrome.runtime.onMessage.addListener((message,sender,reply)=>{
    if(sender.id!==chrome.runtime.id||sender.tab)return;
    if(message.type==='studyStop'){generation++;active=false;return;}
    if(message.type!=='canvasMapCourseFinish'||typeof message.submissionId!=='string'||!message.submissionId||message.submissionId.length>80||used.has(message.submissionId))return;
    used.add(message.submissionId);reply({received:true});finish(message);return;
  });
  const resume=()=>{if(active||resumeTried)return;if(receipt()){resumeTried=true;send('receipt',{confirmed:true}).catch(()=>{});return;}if(!terminal())return;resumeTried=true;send('resume',{lastQuestion:true}).catch(()=>{});};
  setInterval(resume,1800);resume();
})();
