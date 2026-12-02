/* Read-only question inventory. Navigation targets live in session storage;
   durable receipts contain course/activity/question identities, never auth URLs. */
let mindtapInspectorQueue=Promise.resolve();
function mindtapInspectorMessage(message,sender){
  const task=mindtapInspectorQueue.catch(()=>{}).then(()=>handleMindtapInspector(message,sender));
  mindtapInspectorQueue=task;return task;
}
async function mindtapInspectorBusy(tab){
  const {mindtapInspection:run}=await chrome.storage.session.get('mindtapInspection');
  return run?.tab===tab&&Date.now()-run.time<90000;
}
async function handleMindtapInspector(message,sender){
  if(sender.id!==chrome.runtime.id)throw Error('Unknown inspection sender.');
  const page=sender.url?.split('?')[0]===chrome.runtime.getURL('popup/mindtap-inspector.html');
  const side=sender.url===chrome.runtime.getURL('sidepanel/panel.html');
  let url;try{url=new URL(sender.url);}catch{}
  const player=url?.origin==='https://aplia.apps.ng.cengage.com'&&url.pathname==='/af/servlet/quiz';
  const host=url?.origin==='https://ng.cengage.com'&&url.pathname==='/static/nb/ui/evo/index.html';
  const clean=(value,max=2000)=>StudySecurity.redact(String(value||'')).slice(0,max);
  const courseURL=raw=>{
    const u=new URL(raw);
    if(u.origin!=='https://ng.cengage.com'||u.pathname!=='/static/nb/ui/evo/index.html'||!/^\d{1,16}$/.test(u.searchParams.get('id')||'')||!/^\d{1,30}$/.test(u.searchParams.get('deploymentId')||''))throw Error('Open a MindTap assignment before using the finder.');
    const safe=new URL(u.origin+u.pathname);for(const key of ['id','deploymentId','eISBN','snapshotId'])if(u.searchParams.has(key))safe.searchParams.set(key,u.searchParams.get(key));return safe.href;
  };
  const nativeURL=(raw,context,action)=>{
    const u=new URL(raw,'https://aplia.apps.ng.cengage.com');
    if(u.origin!=='https://aplia.apps.ng.cengage.com'||u.pathname!=='/af/servlet/quiz'||u.searchParams.get('ctx')!==context||u.searchParams.get('quiz_action')!==action||u.href.length>4000)throw Error('The native question link does not belong to this assignment.');
    if(action==='takeQuiz'&&!/^Q[A-Za-z0-9_-]{8,100}$/.test(u.searchParams.get('quiz_probGuid')||''))throw Error('Invalid question identity.');
    if(action==='showContents'&&!/^PSET[A-Za-z0-9_-]{8,100}$/.test(u.searchParams.get('quiz_psetGuid')||''))throw Error('Invalid assignment identity.');
    return u.href;
  };
  let {mindtapInspection:run,mindtapInspectionReturn:back}=await chrome.storage.session.get(['mindtapInspection','mindtapInspectionReturn']);
  let {mindtapInspectionReports:reports=[]}=await chrome.storage.local.get('mindtapInspectionReports');
  const persist=async report=>{reports=[report,...reports.filter(item=>item.id!==report.id)].slice(0,5);await chrome.storage.local.set({mindtapInspectionReports:reports});};
  const finish=async reason=>{
    const report=reports.find(item=>item.id===run?.id);
    if(report){report.status=reason;report.finishedAt=Date.now();await persist(report);}
    await chrome.storage.session.remove('mindtapInspection');run=null;
  };
  if(run&&Date.now()-run.time>90000)await finish('Stopped: the next question did not become readable. Partial results are saved.');
  if(message.type==='mindtapInspectOpen'){
    const tab=side?message.tab:sender.tab?.id;
    if(!(host||player||side)||!Number.isInteger(tab))throw Error('Open the finder from MindTap Controls.');
    await chrome.tabs.create({url:chrome.runtime.getURL('popup/mindtap-inspector.html')+'?tab='+tab});return {received:true};
  }
  if(message.type==='mindtapInspectStatus'){
    if(!page)throw Error('Open the saved finder report.');
    return {received:true,reports,run:run?{id:run.id,tab:run.tab,index:run.index,total:run.items.length,phase:run.phase}:null};
  }
  if(message.type==='mindtapInspectStop'){
    if(!page&&!side&&!(player&&run?.tab===sender.tab?.id))return {received:false};
    if(run){const tab=run.tab;await finish('Stopped by you. Partial results are saved.');await chrome.tabs.sendMessage(tab,{type:'mindtapInspectStopped'}).catch(()=>{});}
    return {received:true};
  }
  if(message.type==='mindtapInspectStart'){
    if(!page||message.acknowledged!==true||!Number.isInteger(message.tab))throw Error('Acknowledge the scan walkthrough first.');
    if(run)throw Error('Stop the active question scan first.');
    const top=await chrome.tabs.get(message.tab),course=courseURL(top.url);
    const state=await chrome.storage.session.get(['autoRun','pending','mindtapCourse','mindtapAssignmentRun']);
    if(state.autoRun||state.pending||state.mindtapCourse?.tab===top.id&&['opening','running','review','submitting'].includes(state.mindtapCourse.phase)||state.mindtapAssignmentRun?.tab===top.id&&state.mindtapAssignmentRun.phase!=='review')throw Error('Stop answer Auto and Course Mode before scanning.');
    const prepared=await chrome.tabs.sendMessage(top.id,{type:'mindtapInspectPrepare'});
    if(!prepared?.received)throw Error(prepared?.error||'Open the Aplia question or question list, then reload MindTap and try again.');
    const context=prepared.context;
    if(typeof context!=='string'||!context||context.length>200||!Number.isInteger(prepared.frame))throw Error('The current assignment could not be identified.');
    const overview=nativeURL(prepared.overview,context,'showContents');
    const id=crypto.randomUUID();
    run={id,tab:top.id,frame:prepared.frame,course,context,overview,phase:'overview',items:[],index:0,time:Date.now(),revision:0};
    const report={id,course,assignment:clean(prepared.assignment||top.title,300),startedAt:Date.now(),build:globalThis.StudyBuild?.id||'unknown',status:'Scanning question list…',total:null,questions:[]};
    await persist(report);await chrome.storage.session.set({mindtapInspection:run});
    await chrome.tabs.update(top.id,{active:true});
    await chrome.tabs.sendMessage(top.id,{type:'mindtapInspectWake'},{frameId:run.frame}).catch(()=>{});
    return {received:true,id};
  }
  if(message.type==='mindtapInspectReopen'){
    if(!page)throw Error('Use the saved report to reopen a question.');
    if(run)throw Error('Stop the scan before opening a receipt.');
    const report=reports.find(item=>item.id===message.report),receipt=report?.questions.find(item=>item.guid===message.guid);
    if(!receipt)throw Error('Saved question receipt not found.');
    const course=courseURL(report.course),tab=await chrome.tabs.create({url:course,active:true});
    await chrome.storage.session.set({mindtapInspectionReturn:{tab:tab.id,course,guid:receipt.guid,time:Date.now()}});
    return {received:true};
  }
  if(!player||!sender.tab||!Number.isInteger(sender.frameId))return {received:false};
  if(message.type==='mindtapInspectPrepareFrame')return {received:true,frame:sender.frameId};
  if(!run){
    if(message.type!=='mindtapInspectVisit'||back?.tab!==sender.tab.id||Date.now()-back.time>120000)return {received:true,active:false};
    if(courseURL((await chrome.tabs.get(sender.tab.id)).url)!==back.course)return {received:false};
    if(url.searchParams.get('quiz_probGuid')===back.guid){await chrome.storage.session.remove('mindtapInspectionReturn');return {received:true,active:false,note:'Opened saved question. Use the receipt’s part label to locate the exact section.'};}
    if(url.searchParams.get('quiz_action')!=='showContents')return {received:true,active:false};
    const match=message.items?.find(item=>item.id===back.guid);
    if(!match){await chrome.storage.session.remove('mindtapInspectionReturn');return {received:true,active:false,note:'The saved question is no longer in this assignment. Open its receipt for the recorded title and part.'};}
    const target=nativeURL(match.href,url.searchParams.get('ctx'),'takeQuiz');
    await chrome.storage.session.remove('mindtapInspectionReturn');
    return {received:true,active:false,navigate:target,reopen:true};
  }
  if(run.tab!==sender.tab.id||run.frame!==sender.frameId)return {received:true,active:false};
  if(courseURL((await chrome.tabs.get(run.tab)).url)!==run.course||url.searchParams.get('ctx')!==run.context){await finish('Stopped: assignment context changed.');return {received:false};}
  const report=reports.find(item=>item.id===run.id);if(!report){await finish('Report unavailable.');return {received:false};}
  if(message.type==='mindtapInspectAuthorize'){
    if(message.revision!==run.revision)return {received:false};
    run.time=Date.now();await chrome.storage.session.set({mindtapInspection:run});
    return {received:true,navigate:run.next||null};
  }
  if(message.type!=='mindtapInspectVisit')return {received:false};
  if(message.blocked){await finish('Stopped: '+clean(message.blocked,400));return {received:true,active:false,note:report.status};}
  if(run.phase==='overview'){
    if(url.searchParams.get('quiz_action')!=='showContents')run.next=run.overview;
    else if(Array.isArray(message.items)&&message.items.length){
      if(message.items.length>100)throw Error('Assignment has more than 100 question sets; inspect it in smaller groups.');
      run.items=message.items.map(item=>({id:item.id,title:clean(item.title,300),href:nativeURL(item.href,run.context,'takeQuiz')}));
      if(new Set(run.items.map(item=>item.id)).size!==run.items.length||run.items.some(item=>new URL(item.href).searchParams.get('quiz_probGuid')!==item.id))throw Error('Question identities are ambiguous.');
      report.total=run.items.length;run.phase='questions';run.next=run.items[0].href;
    }else return {received:true,active:true,note:'Waiting for the native question list…'};
  }else if(url.searchParams.get('quiz_action')==='takeQuiz'&&url.searchParams.get('quiz_probGuid')===run.items[run.index]?.id&&message.receipt){
    const raw=message.receipt;
    if(raw.guid!==run.items[run.index].id||!Array.isArray(raw.parts)||raw.parts.length>30)throw Error('Question receipt does not match the current question.');
    const receipt={guid:raw.guid,title:run.items[run.index].title,question:clean(raw.question),step:clean(raw.step,100),capturedAt:Date.now(),parts:raw.parts.map((part,index)=>({part:index+1,label:clean(part.label,180),prompt:clean(part.prompt,600),types:Array.isArray(part.types)?part.types.slice(0,20).map(type=>clean(type,100)):[],issues:Array.isArray(part.issues)?part.issues.slice(0,10).map(issue=>clean(issue,300)):[]})),limitations:Array.isArray(raw.limitations)?raw.limitations.slice(0,10).map(value=>clean(value,400)):[]};
    report.questions.push(receipt);run.index++;
    report.status='Inspected '+run.index+' of '+run.items.length+' questions';
    if(JSON.stringify(report).length>1200000){await persist(report);await finish('Stopped: report size limit reached. Partial results are saved.');return {received:true,active:false,note:'Report size limit reached.'};}
    if(run.index>=run.items.length){await persist(report);await finish('Scan finished. Visible parts inspected; later gated steps remain uninspected.');return {received:true,active:false,note:'Question scan finished. Open Controls → Find unsupported question types to review saved receipts.'};}
    run.next=run.items[run.index].href;
  }else return {received:true,active:true,note:'Waiting for question '+(run.index+1)+' of '+run.items.length+'…'};
  run.revision++;run.time=Date.now();await persist(report);await chrome.storage.session.set({mindtapInspection:run});
  return {received:true,active:true,navigate:run.next,revision:run.revision,note:report.status};
}
