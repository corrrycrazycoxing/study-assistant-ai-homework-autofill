/* Execute a selected, observed navigation plan and reuse publisher Course Mode. */
(() => {
  const key='canvasExperimentalRun';
  const types=new Set(['canvasWorkflowSelect','canvasWorkflowStart','canvasWorkflowStep','canvasWorkflowStop','canvasWorkflowAuthorize','canvasWorkflowHandoff','canvasWorkflowStopTask','canvasWorkflowNavigating','canvasWorkflowLaunch']);
  let writes=Promise.resolve();
  const serial=fn=>{const task=writes.then(fn);writes=task.catch(()=>{});return task;};
  const terminal=run=>!run||['done','stopped','attention'].includes(run.phase);
  const read=async()=>((await chrome.storage.session.get(key))[key]||null);
  const save=async run=>{await chrome.storage.session.set({[key]:run});if(terminal(run))await finishCourseItem(run);};
  function publisherReport(workflow,native){
    const rows=values=>(values||[]).slice(0,250).map(item=>({title:String(item.title||'Assignment').slice(0,180),label:String(item.label||'').slice(0,240),reason:String(item.reason||'Review needed').slice(0,400)}));
    return {id:workflow.id,platform:workflow.platform,title:workflow.title,updated:native.time||workflow.updated,phase:native.phase,total:native.assignments?.length||0,processed:native.index||0,confirmedAnswers:native.confirmedCounts?Object.values(native.confirmedCounts).filter(Number.isSafeInteger).reduce((a,b)=>a+b,0):null,questions:rows(native.skippedQuestions),assignments:rows(native.skippedAssignments),media:rows(native.pendingMediaAssignments),attention:native.attention?rows([native.attention]):[]};
  }
  async function rememberReport(parent){
    if(!parent?.origin||parent.scanOnly||!chrome.storage.local?.get)return;
    const {canvasCourseLastReports={}}=await chrome.storage.local.get('canvasCourseLastReports');
    const report={phase:'done',updated:parent.updated||Date.now(),index:parent.index,total:parent.items?.length||0,issues:(parent.issues||[]).slice(0,300).map(item=>({title:String(item.title||'').slice(0,180),reason:String(item.reason||'').slice(0,400)})),publisherReports:parent.publisherReports||[]};
    const entries=Object.entries({...canvasCourseLastReports,[parent.origin]:report}).sort((a,b)=>b[1].updated-a[1].updated).slice(0,8);await chrome.storage.local.set({canvasCourseLastReports:Object.fromEntries(entries)});
  }
  async function lastReport(origin){
    if(!chrome.storage.local?.get)return null;
    const data=await chrome.storage.local.get(['canvasCourseLastReports','canvasAddedCourses','pearsonCourseReports']);
    if(data.canvasCourseLastReports?.[origin])return data.canvasCourseLastReports[origin];
    // Older installed builds saved Pearson's own report even though Canvas's
    // session report vanished on reload. Recover only a course added here.
    const idOf=value=>{try{const u=new URL(value);return u.searchParams.get('courseId')||u.searchParams.get('courseID')||u.pathname.match(/\/courses\/(\d+)/i)?.[1]||'';}catch{return '';}};
    const courses=(data.canvasAddedCourses?.[origin]||[]).filter(c=>c.platform==='pearson'),reports=[];
    for(const [key,saved]of Object.entries(data.pearsonCourseReports||{})){
      const [url,id]=key.split('|'),course=courses.find(c=>idOf(c.url)&&(idOf(c.url)===(id||idOf(url))));if(!course)continue;
      reports.push({id:'pearson:'+saved.id,platform:'pearson',title:course.title,updated:saved.time,phase:saved.stopped?'attention':'done',confirmedAnswers:Number.isSafeInteger(saved.confirmedAnswers)?saved.confirmedAnswers:null,questions:saved.questions||[],assignments:saved.assignments||[],media:saved.media||[],attention:saved.attention?[saved.attention]:[]});
    }
    return reports.length?{phase:'done',index:reports.length,total:reports.length,updated:Math.max(...reports.map(r=>r.updated||0)),publisherReports:reports,issues:[]}:null;
  }
  async function attachReport(parent){
    const workflow=await read();
    if(!parent||!workflow?.parent||parent.tab!==workflow.parent.tab||parent.workflowToken!==workflow.parent.token)return false;
    let report=workflow.report;
    if(!report){const native=(await chrome.storage.session.get(workflow.platform+'Course'))[workflow.platform+'Course'];if(native?.tab===workflow.tab)report=publisherReport(workflow,native);}
    if(!report||JSON.stringify(parent.publisherReports?.find(item=>item.id===report.id))===JSON.stringify(report))return false;
    parent.publisherReports=[...(parent.publisherReports||[]).filter(item=>item.id!==report.id),report].slice(-20);return true;
  }
  async function finishCourseItem(workflow){
    if(!workflow.parent)return;
    const parent=(await chrome.storage.session.get('canvasMcGrawCourse')).canvasMcGrawCourse;
    if(parent?.phase!=='workflow'||parent.tab!==workflow.parent.tab||parent.index!==workflow.parent.index||parent.workflowFingerprint!==workflow.fingerprint||parent.workflowToken!==workflow.parent.token)return;
    const ownerTab=await chrome.tabs.get(parent.tab).catch(()=>null);
    let ownsLocation=false;
    try{
      const actual=new URL(ownerTab?.url),course=new URL(workflow.courseUrl);
      ownsLocation=actual.origin===course.origin&&(actual.pathname===course.pathname||actual.pathname.startsWith(course.pathname+'/'))||parent.tab===workflow.tab&&(platform(actual.href)===workflow.platform||publisherGateway(actual.href,workflow.platform));
    }catch{}
    if(workflow.phase==='stopped'){
      parent.phase='done';parent.issues.push({title:workflow.title,url:workflow.courseUrl,reason:'Stopped by user.'});
    }else if(!ownsLocation){
      parent.phase='attention';parent.issues.push({title:workflow.title,url:workflow.courseUrl,reason:workflow.error||'Publisher workflow ended after the Canvas page changed. Review it and continue explicitly.'});
    }else{
      parent.phase='returning';
      if(workflow.error)parent.issues.push({title:workflow.title,url:workflow.courseUrl,reason:workflow.error});
    }
    if(workflow.report)parent.publisherReports=[...(parent.publisherReports||[]).filter(item=>item.id!==workflow.report.id),workflow.report].slice(-20);
    parent.updated=Date.now();await chrome.storage.session.set({canvasMcGrawCourse:parent});
    // A stopped/expired workflow or a Dashboard visit never grants permission
    // to replace the user's current Canvas page with the old course.
    if(workflow.phase!=='stopped'&&ownsLocation)await chrome.tabs.update(parent.tab,{url:workflow.courseUrl,active:true}).catch(()=>{});
    if(workflow.phase==='done')await closeOwnedTabs(workflow);
  }
  async function restoreScanOwner(run){
    if(!run.checkOnly||!Number.isInteger(run.owner))return;
    try{
      const tab=await chrome.tabs.get(run.owner);
      // Return to the exact originating Canvas tab, never another tab chosen
      // by Chrome's close-tab history. Do not navigate it or replace a closed tab.
      if(new URL(tab.url).origin!==run.origin)return;
      await chrome.tabs.update(tab.id,{active:true});
      if(Number.isInteger(tab.windowId)&&chrome.windows?.update)await chrome.windows.update(tab.windowId,{focused:true});
    }catch{}
  }
  async function closeOwnedTabs(run){
    for(const id of new Set(run.ownedTabs||[])){
      if(id===run.owner||id===run.parent?.tab)continue;
      const tab=await chrome.tabs.get(id).catch(()=>null);if(!tab)continue;
      if(platform(tab.url)!==run.platform&&!publisherGateway(tab.url,run.platform))continue;
      await chrome.tabs.remove(id).catch(()=>{});
    }
    await restoreScanOwner(run);
  }
  async function courseItem(courseUrl){
    const origin=new URL(courseUrl).origin,{catalog,policies}=await StudyCanvasCatalog.state(origin);
    if(policies[courseUrl]?.enabled===false)return null;
    const {canvasWorkflowSelections={}}=await chrome.storage.local.get('canvasWorkflowSelections');
    const selection=canvasWorkflowSelections[origin]?.[courseUrl];if(!selection)return null;
    const course=catalog?.courses.find(course=>course.url===courseUrl);
    const route=course?.discovery?.suggestion?.routes?.[selection.routeIndex];
    if(!route||route.fingerprint!==selection.fingerprint||!assess(course,selection.routeIndex).ready)return null;
    return {kind:'workflow',url:courseUrl,title:course.title+' · '+route.platform+' workflow',courseId:course.id,routeIndex:selection.routeIndex,fingerprint:selection.fingerprint};
  }
  async function startCourseItem(item,sender){
    const parent=(await chrome.storage.session.get('canvasMcGrawCourse')).canvasMcGrawCourse;
    if(parent?.phase!=='workflow'||parent.tab!==sender.tab?.id||parent.items[parent.index]?.fingerprint!==item.fingerprint)throw Error('The Canvas queue no longer owns this workflow.');
    const selected=await courseItem(item.url);if(!selected||selected.fingerprint!==item.fingerprint)throw Error('The enabled workflow changed or was disabled. Review it in the course inventory.');
    return serial(()=>handle({type:'canvasWorkflowStart',...selected},sender,{tab:parent.tab,index:parent.index,token:parent.workflowToken,includeStarted:parent.includeStarted===true,duePolicy:StudyCanvasMcGrawCourse.datePolicy(parent)}));
  }
  async function startAddedItem(item,sender,parent=null,checkOnly=false){
    const origin=await StudyCanvasCatalog.originFor({},sender),records=await StudyAddedCourses.list(origin),record=records.find(c=>c.id===item.id);
    if(!record||record.url!==item.url||parent&&!record.enabled)throw Error('ADD_COURSE_CHANGED · The added course changed or was disabled.');
    const settings=await config();if(!StudyConfig.courseAllowed(record.platform,settings))throw Error('ADD_ADAPTER_DISABLED · Enable '+record.platform+' Course Mode in Settings.');
    if(!checkOnly)await requireSetup();
    const parentRun=(await chrome.storage.session.get('canvasMcGrawCourse')).canvasMcGrawCourse;
    if(!parent&&parentRun&&!['done','idle'].includes(parentRun.phase))throw Error('Stop Canvas Course Auto before checking a separate course.');
    if(parent&&(parentRun?.phase!=='workflow'||parentRun.tab!==sender.tab.id||parentRun.index!==parent.index||parentRun.workflowToken!==parent.token))throw Error('The Canvas queue no longer owns this added course.');
    const old=await read();if(!terminal(old))throw Error('Stop the current publisher workflow before checking another course.');
    const {pending,autoRun,pearsonCourse,mindtapCourse}=await chrome.storage.session.get(['pending','autoRun','pearsonCourse','mindtapCourse']);
    if(pending||autoRun&&Date.now()-autoRun.time<14400000||[pearsonCourse,mindtapCourse].some(r=>r&&!['done','stopped','idle'].includes(r.phase)))throw Error('Wait for the active assignment or publisher run to finish, or stop it first.');
    const tab=await chrome.tabs.create({url:'about:blank',active:true,openerTabId:sender.tab.id});
    const courseUrl=sender.url,run={id:crypto.randomUUID(),addedId:record.id,title:record.title,platform:record.platform,courseUrl,origin,owner:sender.tab.id,tab:tab.id,ownedTabs:[tab.id],fingerprint:item.fingerprint||StudySecurity.hash({id:record.id,url:record.url,platform:record.platform}),steps:[{operation:'handoff_course_mode',link:{id:'added-course',url:record.url,kind:'anchor'}}],index:0,phase:'navigation',started:Date.now(),updated:Date.now(),error:'',checkOnly,parent,...(parent?{includeStarted:parent.includeStarted===true,duePolicy:parent.duePolicy||{}}:{})};
    await save(run);await chrome.tabs.update(tab.id,{url:record.url,active:true});return {received:true,run};
  }
  function platform(url){try{const u=new URL(url);return StudyConfig.detect(u.href);}catch{return null;}}
  function publisherGateway(url,name){try{const host=new URL(url).hostname;return name==='mindtap'&&/(^|\.)cengage\.com$/.test(host)||name==='pearson'&&/(^|\.)pearson\.com$/.test(host);}catch{return false;}}
  function launchKind(value,name,courseUrl){
    try{
      const url=new URL(value),course=new URL(courseUrl);
      if(url.protocol!=='https:'||url.username||url.password)return '';
      if(url.origin===course.origin&&url.pathname.startsWith(course.pathname+'/external_tools/'))return 'Canvas launcher';
      if(name==='mindtap'){
        if(url.hostname==='ng.cengage.com'&&url.pathname==='/static/nb/ui/evo/index.html')return 'MindTap course';
        if(url.hostname==='gateway.cengage.com'&&/^\/rest\/launchBasicLTI\/[^/]+(?:\/|$)/.test(url.pathname))return 'Cengage LTI launcher';
        if(url.hostname==='lti.cengage.com'&&/^\/(?:lti|launch)(?:\/|$)/.test(url.pathname))return 'Cengage LTI launcher';
      }
      if(name==='pearson'&&platform(url.href)==='pearson')return 'Pearson launcher';
      return '';
    }catch{return '';}
  }
  function fingerprint(route){return StudySecurity.hash({platform:route.platform,links:route.links,workflow:route.workflow});}
  function plan(course,index){
    const route=course?.discovery?.suggestion?.routes?.[index];
    if(!route||!['mindtap','pearson'].includes(route.platform))throw Error('This workflow needs a supported MindTap or Pearson Course Mode destination.');
    const actions=StudyCanvasCatalog.validateWorkflow(route.workflow,route.links,course);
    const last=route.links.find(link=>link.id===actions.at(-1).linkId);
    const destinationKind=launchKind(last.url,route.platform,course.url);
    if(!destinationKind)throw Error('Regenerate this workflow with a publisher launch destination.');
    if(actions.some(action=>{const link=route.links.find(link=>link.id===action.linkId);return new URL(link.url).origin!==new URL(course.url).origin&&!launchKind(link.url,route.platform,course.url);}))throw Error('This plan contains a documentation page. Regenerate a route through the course launch controls.');
    return {savedRoute:{platform:route.platform,links:route.links,workflow:route.workflow,steps:route.steps||[],confidence:route.confidence||'low'},courseUrl:course.url,title:course.title,platform:route.platform,destinationKind,fingerprint:fingerprint(route),steps:actions.map(action=>({...action,link:route.links.find(link=>link.id===action.linkId)}))};
  }
  function assess(course,index){
    try{const result=plan(course,index);return {ready:true,destinationKind:result.destinationKind};}
    catch(error){return {ready:false,reason:error.message};}
  }
  async function current(message,sender){
    const origin=await StudyCanvasCatalog.originFor(message,sender);
    const {catalog}=await StudyCanvasCatalog.state(origin);
    const course=catalog?.courses.find(course=>course.id===String(message.courseId));
    return {origin,plan:plan(course,message.routeIndex)};
  }
  async function recordCheck(run,result){
    if(run.addedId)return StudyAddedCourses.record(run,result);
    const {canvasWorkflowHistory={}}=await chrome.storage.local.get('canvasWorkflowHistory');
    const courses=canvasWorkflowHistory[run.origin]||{},records=courses[run.courseUrl]||{};
    const previous=records[run.fingerprint]||{};
    const checkedAt=Date.now();
    const assignments=Array.isArray(result.assignments)?result.assignments.slice(0,500).map(item=>({
      id:String(item.id||'').slice(0,100),title:String(item.title||'Assignment').slice(0,300),
      status:String(item.status||'Listed').slice(0,150),eligible:item.eligible===true,dueAt:globalThis.StudyCourseDates?.parse(item.dueAt)||null,dueText:String(item.dueText||'').slice(0,120),completed:item.completed===true
    })):[];
    const route=run.savedRoute;
    records[run.fingerprint]={...previous,confirmedAt:previous.confirmedAt||checkedAt,lastChecked:checkedAt,successfulChecks:(previous.successfulChecks||0)+1,assignments,totalAssignments:result.totalAssignments??assignments.length,eligibleAssignments:assignments.filter(item=>item.eligible).length,lastError:'',route};
    // Keep a short history if the course navigation is revised repeatedly.
    const recent=Object.entries(records).sort((a,b)=>b[1].lastChecked-a[1].lastChecked).slice(0,5);
    courses[run.courseUrl]=Object.fromEntries(recent);canvasWorkflowHistory[run.origin]=courses;
    await chrome.storage.local.set({canvasWorkflowHistory});
    return records[run.fingerprint];
  }
  async function recordFailure(run,reason){
    if(run.addedId){await StudyAddedCourses.record(run,null,reason);return;}
    const {canvasWorkflowHistory={}}=await chrome.storage.local.get('canvasWorkflowHistory');
    const previous=canvasWorkflowHistory[run.origin]?.[run.courseUrl]?.[run.fingerprint];
    if(previous){previous.lastError=reason;previous.lastAttempt=Date.now();await chrome.storage.local.set({canvasWorkflowHistory});}
  }
  async function pause(run,reason){await recordFailure(run,reason);run.phase='attention';run.error=reason;run.updated=Date.now();await save(run);if(run.checkOnly)await closeOwnedTabs(run);return {received:true,run};}
  async function stopNative(run){
    if(run.nativeStarted)await chrome.tabs.sendMessage(run.tab,{type:'canvasExperimentalStopNative',platform:run.platform}).catch(()=>{});
  }
  async function owner(run,sender){
    if(!run)return false;
    if(sender.id!==chrome.runtime.id||sender.frameId!==0||sender.tab?.id!==run?.tab)return false;
    const tab=await chrome.tabs.get(run.tab),actual=new URL(tab.url),reported=new URL(sender.url);
    // Chrome can retain the injection document URL in sender.url across a
    // Pearson history transition. Both URLs must still be the owned publisher.
    const publisherSPA=run.addedId&&platform(actual.href)===run.platform&&platform(reported.href)===run.platform;
    return (actual.href===reported.href||publisherSPA)&&(actual.origin===run.origin||platform(actual.href)===run.platform);
  }
  async function inject(tabId){
    const run=await read();if(run?.tab!==tabId||terminal(run)||run.phase==='native')return;
    try{
      const tab=await chrome.tabs.get(tabId);
      if((run.addedId||run.checkOnly)&&run.phase==='navigation'&&tab.url==='about:blank'&&Date.now()-run.started<45000)return;
      const currentURL=new URL(tab.url),courseURL=new URL(run.courseUrl);
      if(currentURL.origin===run.origin&&currentURL.pathname!==courseURL.pathname&&!currentURL.pathname.startsWith(courseURL.pathname+'/')){await pause(run,'You left the workflow course. Navigation paused; run it again explicitly when ready.');return;}
      if(new URL(tab.url).origin!==run.origin&&platform(tab.url)!==run.platform){if(publisherGateway(tab.url,run.platform)){if(run.addedId)await pause(run,'ADD_SIGN_IN_REQUIRED · Sign in on the publisher page, then Check assignments from Canvas.');return;}await pause(run,'The launch opened an unexpected destination. Review this tab before retrying.');return;}
      await chrome.scripting.executeScript({target:{tabId},files:['shared/floating-panel.js','content-scripts/canvas-workflow-navigation.js']});
    }catch(error){if(run.phase!=='native')await pause(run,'Could not attach workflow navigation · '+error.message);}
  }
  async function handle(message,sender,parent=null){
    if(['canvasWorkflowSelect','canvasWorkflowStart'].includes(message.type)){
      const selected=await current(message,sender),p=selected.plan;
      if(message.fingerprint!==p.fingerprint)throw Error('This suggestion changed. Review and enable its current steps.');
      const {canvasWorkflowSelections={}}=await chrome.storage.local.get('canvasWorkflowSelections');
      const selection=canvasWorkflowSelections[selected.origin]||{};
      if(message.type==='canvasWorkflowSelect'){
        if(typeof message.enabled!=='boolean')throw Error('Invalid workflow selection.');
        if(message.enabled)selection[p.courseUrl]={fingerprint:p.fingerprint,routeIndex:message.routeIndex};
        else if(selection[p.courseUrl]?.fingerprint===p.fingerprint)delete selection[p.courseUrl];
        canvasWorkflowSelections[selected.origin]=selection;await chrome.storage.local.set({canvasWorkflowSelections});
        const run=await read();if(!message.enabled&&run?.courseUrl===p.courseUrl&&!terminal(run)){await stopNative(run);run.phase='stopped';await save(run);}
        return {received:true};
      }
      if(selection[p.courseUrl]?.fingerprint!==p.fingerprint)throw Error('Enable this experimental workflow first.');
      if(!message.checkOnly)await requireSetup();
      const settings=await config();if(!StudyConfig.courseAllowed(p.platform,settings))throw Error('Enable '+p.platform+' Course Mode in Settings.');
      const old=await read();
      if(old?.phase==='native'){
        const native=(await chrome.storage.session.get(old.platform+'Course'))[old.platform+'Course'];
        if(native&&native.tab===old.tab&&!['done','stopped','idle'].includes(native.phase))throw Error('The publisher course is still running. Stop it before starting another workflow.');
      }else if(!terminal(old))throw Error('An experimental workflow is already running.');
      const {pending,autoRun,canvasMcGrawCourse,mindtapCourse,pearsonCourse}=await chrome.storage.session.get(['pending','autoRun','canvasMcGrawCourse','mindtapCourse','pearsonCourse']);
      if(pending){
        if(pending.navigation?.origin===selected.origin&&typeof cancel==='function'){await cancel(pending);await StudyCanvasCatalog.suggestionResult(pending,{error:'Workflow execution started. Regenerate this suggestion after the run.'});}
        else throw Error('The current AI request is still running. Wait for it to finish or stop it first.');
      }
      const active=typeof activeRun==='function'?await activeRun():autoRun;
      if(active||[parent?null:canvasMcGrawCourse,mindtapCourse,pearsonCourse].some(run=>run&&!['done','stopped','idle'].includes(run.phase)))throw Error('Stop the current assignment or course run first.');
      const tab=await chrome.tabs.get(sender.tab?.id||message.tab);
      const run={...p,id:crypto.randomUUID(),origin:selected.origin,tab:tab.id,owner:tab.id,ownedTabs:[],index:0,phase:'navigation',started:Date.now(),updated:Date.now(),error:'',checkOnly:message.checkOnly===true,parent,...(parent?{includeStarted:parent.includeStarted===true,duePolicy:parent.duePolicy||{}}:{})};
      await save(run);
      if(tab.url===p.courseUrl&&tab.status==='complete')await inject(tab.id);
      else if(tab.url!==p.courseUrl)await chrome.tabs.update(tab.id,{url:p.courseUrl});
      return {received:true,run};
    }
    const run=await read();
    if(message.type==='canvasWorkflowStop'){
      if(!run)return {received:true};
      if(!await owner(run,sender)){
        const origin=await StudyCanvasCatalog.originFor(message,sender);
        if(origin!==run.origin)throw Error('This workflow belongs to another Canvas site.');
      }
      await stopNative(run);run.phase='stopped';await save(run);return {received:true,run};
    }
    const publisherFrame=message.type==='canvasWorkflowAuthorize'&&run?.platform==='pearson'&&sender.id===chrome.runtime.id&&sender.tab?.id===run.tab&&platform(sender.url)==='pearson';
    if(!publisherFrame&&!await owner(run,sender))return {received:false};
    if(message.runId&&message.runId!==run.id)return {received:false};
    if(message.type==='canvasWorkflowAuthorize')return {received:run.phase==='starting'&&message.platform===run.platform,runId:run.id,...(run.duePolicy?{duePolicy:run.duePolicy}:{}),...(typeof run.includeStarted==='boolean'?{includeStarted:run.includeStarted}:{})};
    if(message.type==='canvasWorkflowStopTask'){await stopNative(run);run.phase='stopped';await save(run);return {received:true,run};}
    if(message.type==='canvasWorkflowLaunch'){
      const step=run.steps[run.index],url=new URL(sender.url);
      if(!step||!['open_publisher','handoff_course_mode'].includes(step.operation)||url.origin!==run.origin||!url.pathname.startsWith(new URL(run.courseUrl).pathname+'/external_tools/'))return {received:false};
      run.phase='launching';run.updated=Date.now();await save(run);return {received:true};
    }
    if(message.type==='canvasWorkflowNavigating'){
      const step=run.steps[run.index];
      if(run.phase!=='navigation'||message.url!==step?.link.url)return {received:false};
      run.pending={index:run.index,sourceUrl:sender.url};await save(run);return {received:true};
    }
    if(terminal(run)||run.phase==='native')return {received:true,run};
    const settings=await config();
    if(!StudyConfig.courseAllowed('canvas',settings)||!StudyConfig.courseAllowed(run.platform,settings))return pause(run,'Course automation was disabled in Settings.');
    if(Date.now()-run.updated>45000)return pause(run,'The navigation step did not finish. Review the destination and run the workflow again.');
    if(message.type==='canvasWorkflowHandoff'){
      if(run.phase!=='handoff'||platform(sender.url)!==run.platform)return {received:false};
      run.phase='starting';run.updated=Date.now();await save(run);
      const result=await chrome.tabs.sendMessage(run.tab,{type:'canvasExperimentalStartNative',platform:run.platform,runId:run.id,checkOnly:run.checkOnly,...(typeof run.includeStarted==='boolean'?{includeStarted:run.includeStarted}:{})},...(Number.isInteger(run.nativeFrame)?[{frameId:run.nativeFrame}]:[])).catch(error=>({error:error.message}));
      const latest=await read();if(latest?.id!==run.id||latest.phase==='stopped'){await stopNative({...run,nativeStarted:true});return {received:true,run:latest};}
      if(result?.checked===true){
        const report=await recordCheck(run,result);run.lastChecked=report.lastChecked;
        if(!result.started){run.phase='done';run.summary='Workflow confirmed · '+report.eligibleAssignments+' eligible assignments of '+report.totalAssignments+' checked';run.updated=Date.now();await save(run);if(run.checkOnly)await closeOwnedTabs(run);return {received:true,run};}
      }
      if(!result?.started)return pause(run,result?.error||'Publisher Course Mode is not ready. Open its assignment outline and retry.');
      run.phase='native';run.nativeStarted=true;run.updated=Date.now();await save(run);return {received:true,run};
    }
    if(message.type!=='canvasWorkflowStep')return {received:false};
    if(run.addedId&&run.platform==='pearson'&&platform(sender.url)==='pearson'){
      const links=(Array.isArray(message.links)?message.links:[]).filter(link=>{try{const url=new URL(link.url);return platform(url.href)==='pearson'&&(/\/student\/doassignments\.aspx$/i.test(url.pathname)||/^\/courses\/\d+\/assignments\/?$/i.test(url.pathname));}catch{return false;}});
      const here=new URL(sender.url),list=/\/student\/doassignments\.aspx$/i.test(here.pathname)||/^\/courses\/\d+\/assignments\/?$/i.test(here.pathname);
      // The shell's iframe src can remain an authenticated launcher after the
      // frame redirects. Inspect only a boolean at each permitted frame's real
      // document URL; never copy its transient authentication URL or fields.
      let embeddedList=false;
      if(!list&&!links.some(link=>link.kind==='iframe')){
        const frames=await chrome.scripting.executeScript({target:{tabId:run.tab,allFrames:true},func:()=>({
          ready:['https://mylab.pearson.com','https://tdx.acs.pearson.com'].includes(location.origin)&&
          (/^\/student\/doassignments\.aspx$/i.test(location.pathname)||/^\/courses\/\d+\/assignments\/?$/i.test(location.pathname))&&Boolean(document.querySelector('table')),
          attached:Boolean(document.getElementById('study-pearson-course'))
        })}).catch(()=>[]);
        const frame=frames.find(frame=>frame.result?.ready===true);
        if(frame){
          // Pearson may reach this route through history.replaceState, which
          // does not trigger manifest content-script matching. Attach the
          // existing adapter once, only to the verified assignment document.
          if(!frame.result.attached){
            await chrome.scripting.executeScript({target:{tabId:run.tab,frameIds:[frame.frameId]},files:['shared/build.js','shared/floating-panel.js','shared/course-dates.js','shared/config.js','shared/pearson-course-ui.js','shared/added-courses.js','shared/course-ui.js','content-scripts/pearson-course.js']});
            await chrome.scripting.executeScript({target:{tabId:run.tab},files:['shared/build.js','shared/floating-panel.js','shared/course-dates.js','shared/config.js','shared/pearson-course-ui.js','shared/added-courses.js','shared/course-ui.js','content-scripts/pearson-course-shell.js']});
            return {received:true,run,waiting:true};
          }
          run.nativeFrame=frame.frameId;await save(run);embeddedList=true;
        }
      }
      if(!list&&!embeddedList&&!links.some(link=>link.kind==='iframe')){
        const targets=[...new Map(links.filter(link=>link.kind==='anchor').map(link=>[link.url,link])).values()];
        if(targets.length===1)return {received:true,run,action:{url:targets[0].url,kind:'anchor',operation:'open_publisher'}};
        return {received:true,run,waiting:true};
      }
    }
    if(platform(sender.url)===run.platform){run.phase='handoff';run.updated=Date.now();await save(run);return {received:true,run,handoff:true};}
    if(run.phase==='starting')return {received:true,run};
    const step=run.steps[run.index];
    if(run.pending?.index===run.index&&sender.url!==run.pending.sourceUrl&&step){
      const destination=new URL(sender.url),expected=new URL(step.link.url);
      const arrived=destination.origin===expected.origin&&destination.pathname===expected.pathname;
      const moduleRedirect=step.operation==='open_module_item'&&destination.origin===run.origin&&[new URL(run.courseUrl).pathname+'/pages/',new URL(run.courseUrl).pathname+'/external_tools/'].some(prefix=>destination.pathname.startsWith(prefix));
      if(arrived||moduleRedirect){
        delete run.pending;run.updated=Date.now();
        if(arrived&&['open_publisher','handoff_course_mode'].includes(step.operation)&&destination.pathname.startsWith(new URL(run.courseUrl).pathname+'/external_tools/')){await save(run);return {received:true,run,launch:true};}
        run.index++;await save(run);return {received:true,run};
      }
    }
    if(!step)return pause(run,'The navigation plan ended before reaching '+run.platform+'. Regenerate the workflow with a publisher destination.');
    if(new URL(sender.url).origin===new URL(step.link.url).origin&&new URL(sender.url).pathname===new URL(step.link.url).pathname){
      if(['open_publisher','handoff_course_mode'].includes(step.operation)&&new URL(sender.url).pathname.startsWith(new URL(run.courseUrl).pathname+'/external_tools/'))return {received:true,run,launch:true};
      run.index++;run.updated=Date.now();await save(run);return {received:true,run};}
    const observedLinks=Array.isArray(message.links)?message.links:[];
    const endpoint=new URL(step.link.url);
    const form=observedLinks.some(link=>link.kind==='form'&&link.url===endpoint.origin+endpoint.pathname)&&
      ['open_publisher','handoff_course_mode'].includes(step.operation)&&launchKind(step.link.url,run.platform,run.courseUrl)==='Cengage LTI launcher';
    const observed=form||observedLinks.some(link=>link.url===step.link.url&&['anchor','iframe'].includes(link.kind));
    if(!observed)return {received:true,run,waiting:true};
    if(run.phase==='navigation')return {received:true,run,action:{url:step.link.url,kind:form?'form':step.link.kind,operation:step.operation}};
    return {received:true,run};
  }
  const launchedTabs=new Map();
  chrome.tabs.onCreated.addListener(tab=>{void serial(async()=>{
    const run=await read();if(terminal(run))return;
    if(tab.openerTabId!==run.tab&&!(run.ownedTabs||[]).includes(tab.openerTabId))return;
    // Persist this run's newly opened descendants; never sweep existing tabs.
    run.ownedTabs=[...new Set([...(run.ownedTabs||[]),tab.id])];await save(run);
    if(run.phase!=='native')launchedTabs.set(tab.id,run.id);
  });});
  chrome.tabs.onUpdated.addListener((tabId,change)=>{
    if(change.status!=='complete'&&!change.url)return;
    void serial(async()=>{
      const run=await read();
      if(run&&launchedTabs.get(tabId)===run.id){
        const tab=await chrome.tabs.get(tabId),expected=run.steps[run.index]?.link.url;
        if(platform(tab.url)===run.platform||tab.url===expected){
          const source=await chrome.tabs.get(run.tab).catch(()=>null);
          run.tab=tabId;run.updated=Date.now();await save(run);launchedTabs.delete(tabId);
          if(source?.active)await chrome.tabs.update(tabId,{active:true});
        }
      }
      await inject(tabId);
    });
  });
  async function refreshNative(run){
    if(run?.phase!=='native')return;
    const native=(await chrome.storage.session.get(run.platform+'Course'))[run.platform+'Course'];
    if(!native||native.tab!==run.tab){run.phase='stopped';await save(run);}
    else if(native.phase==='done'||native.phase==='attention'){run.report=publisherReport(run,native);run.phase=native.phase;if(native.phase==='attention'){run.error=native.attention?.reason||'Publisher Auto stopped before completion. Review the current question.';await stopNative(run);}await save(run);}
  }
  // Publisher completion can happen while the Canvas owner tab is away.
  chrome.storage.onChanged?.addListener((changes,area)=>{
    if(area!=='session'||!changes.mindtapCourse&&!changes.pearsonCourse)return;
    void serial(async()=>{
      const run=await read(),change=changes[run?.platform+'Course'];
      const before=change?.oldValue,after=change?.newValue;
      if(run?.parent&&run.phase==='native'&&before?.tab===run.tab&&after?.tab===run.tab&&after.index>before.index&&before.playerTab!==run.tab&&(run.ownedTabs||[]).includes(before.playerTab)){
        await closeOwnedTabs({...run,ownedTabs:[before.playerTab]});
        run.ownedTabs=run.ownedTabs.filter(id=>id!==before.playerTab);await save(run);
      }
      await refreshNative(run);
    });
  });
  async function snapshot(origin){
    return serial(async()=>{
      const run=await read();if(run?.origin!==origin)return null;
      // Inventory reads must be observational. save/pause/refreshNative can
      // finish a parent queue and navigate its tab, even from a fresh Dashboard.
      if(!terminal(run)&&run.phase!=='native'&&Date.now()-run.updated>45000)return {...run,phase:'attention',error:'The saved workflow expired. Run it again explicitly when ready.'};
      if(run.phase==='native'){
        const native=(await chrome.storage.session.get(run.platform+'Course'))[run.platform+'Course'];
        if(!native||native.tab!==run.tab)return {...run,phase:'stopped',error:'The publisher run is no longer active. Start it explicitly to continue.'};
        if(['done','attention'].includes(native.phase))return {...run,phase:native.phase,report:publisherReport(run,native)};
      }
      return run;
    });
  }
  async function checkRoutes(origin){
    const {catalog}=await StudyCanvasCatalog.state(origin),{canvasWorkflowSelections={}}=await chrome.storage.local.get('canvasWorkflowSelections');
    const found=[];
    for(const course of catalog?.courses||[]){
      const selected=canvasWorkflowSelections[origin]?.[course.url];if(!selected)continue;
      try{const p=plan(course,selected.routeIndex);const route=course.discovery.suggestion.routes[selected.routeIndex];
        if(p.fingerprint===selected.fingerprint&&route.confirmation?.confirmedAt)found.push({kind:'workflow',id:course.id,courseId:course.id,url:course.url,title:course.title,routeIndex:selected.routeIndex,fingerprint:selected.fingerprint});
      }catch{}
    }
    return found;
  }
  async function startCheck(item,sender){return serial(async()=>{
    const origin=await StudyCanvasCatalog.originFor({},sender),routes=await checkRoutes(origin);
    if(!routes.some(route=>route.url===item.url&&route.fingerprint===item.fingerprint))throw Error('The confirmed workflow changed. Review its current suggestion.');
    const existing=await read();if(!terminal(existing))throw Error('Stop the current publisher workflow before scanning.');
    const tab=await chrome.tabs.create({url:'about:blank',active:true,openerTabId:sender.tab.id});
    try{
      const result=await handle({type:'canvasWorkflowStart',courseId:item.courseId,routeIndex:item.routeIndex,fingerprint:item.fingerprint,checkOnly:true},{id:chrome.runtime.id,frameId:0,tab,url:item.url});
      const run=result.run;run.owner=sender.tab.id;run.ownedTabs=[tab.id];await save(run);return {...result,run};
    }catch(error){await chrome.tabs.remove(tab.id).catch(()=>{});await restoreScanOwner({checkOnly:true,owner:sender.tab.id,origin});throw error;}
  });}
  async function closeCheck(id,origin){return serial(async()=>{
    const run=await read();if(run?.id!==id||run.origin!==origin||!run.checkOnly)return;
    if(!terminal(run)){run.phase='stopped';run.error='Scan stopped.';await save(run);}
    // Include Canvas navigation tabs as well as publisher descendants.
    for(const tabId of new Set(run.ownedTabs||[])){if(tabId!==run.owner)await chrome.tabs.remove(tabId).catch(()=>{});}
    await restoreScanOwner(run);
  });}
  async function stopAll(){const run=await read();if(run&&!terminal(run)){await stopNative(run);run.phase='stopped';await save(run);}}
  chrome.tabs.onRemoved.addListener(tabId=>{void serial(async()=>{const run=await read();if(run?.tab===tabId&&!terminal(run)){const nativeKey=run.platform+'Course',native=(await chrome.storage.session.get(nativeKey))[nativeKey];if(native?.tab===tabId)await chrome.storage.session.remove(nativeKey);run.phase='stopped';run.error='The workflow tab was closed.';await save(run);}launchedTabs.delete(tabId);});});
  globalThis.StudyCanvasWorkflows={attachReport,rememberReport,lastReport,assess,courseItem,startCourseItem,startAddedItem:(...args)=>serial(()=>startAddedItem(...args)),snapshot,checkRoutes,startCheck,closeCheck,stopAll,handles:type=>types.has(type),handle:(message,sender)=>['canvasWorkflowAuthorize','canvasWorkflowStop','canvasWorkflowStopTask'].includes(message.type)?handle(message,sender):serial(()=>handle(message,sender)),fingerprint};
})();
