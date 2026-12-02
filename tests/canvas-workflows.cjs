const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const origin='https://canvas.csuchico.edu',courseUrl=origin+'/courses/1',publisher='https://ng.cengage.com/static/nb/ui/evo/index.html?deploymentId=course1';
const links=[
 {id:'L0',url:courseUrl,title:'Course',kind:'course'},
 {id:'L1',url:courseUrl+'/modules',title:'Modules',kind:'link'},
 {id:'L2',url:courseUrl+'/modules/items/2',title:'Launch page',kind:'link'},
 {id:'L3',url:publisher,title:'Embedded MindTap',kind:'iframe'}
];
const route={platform:'mindtap',links,steps:['Open modules'],workflow:[{operation:'open_course',linkId:'L0'},{operation:'open_modules',linkId:'L1'},{operation:'open_module_item',linkId:'L2'},{operation:'follow_embedded_link',linkId:'L3'},{operation:'handoff_course_mode',linkId:'L3'}]};
const course={id:'1',url:courseUrl,title:'Econ',discovery:{suggestion:{routes:[route]}}};
const local={canvasCatalogs:{[origin]:{id:'catalog',courses:[course]}}},session={},tabs=new Map([[1,{id:1,url:origin+'/dashboard'}]]),injected=[],messages=[],removed=[],events={};
const area=data=>({get:async()=>structuredClone(data),set:async values=>Object.assign(data,structuredClone(values)),remove:async key=>{delete data[key];}});
let settings={platformMode:'auto'};
const ctx={URL,Date,crypto:require('node:crypto').webcrypto,config:async()=>settings,requireSetup:async()=>{},chrome:{runtime:{id:'ext'},permissions:{contains:async()=>true},storage:{local:area(local),session:area(session),onChanged:{addListener:fn=>events.storage=fn}},scripting:{executeScript:async value=>injected.push(value)},tabs:{
 remove:async id=>{removed.push(id);tabs.delete(id);},
 query:async()=>[...tabs.values()],
 get:async id=>{if(!tabs.has(id))throw Error('No tab');return tabs.get(id);},
 create:async()=>{throw Error('Workflow must reuse its originating tab');},update:async(id,data)=>{const tab={...tabs.get(id),...data,status:'loading'};tabs.set(id,tab);return tab;},
 sendMessage:async(id,message)=>{
  messages.push(message);
  if(message.type==='canvasExperimentalStartNative'){
   const allowed=await ctx.StudyCanvasWorkflows.handle({type:'canvasWorkflowAuthorize',platform:'mindtap',runId:message.runId},actor(tabs.get(id).url,id));
   if(typeof session.canvasExperimentalRun.includeStarted==='boolean'){assert.equal(message.includeStarted,session.canvasExperimentalRun.includeStarted);assert.equal(allowed.includeStarted,message.includeStarted);}
   assert(allowed.received,'native start revalidates the active owner without a queue deadlock');
   const assignments=ctx.checkedAssignments||[{id:'7',title:'Homework 7',status:'Not started',eligible:true}];
   if(message.checkOnly)return {checked:true,started:false,totalAssignments:assignments.length,assignments};
   session.mindtapCourse={tab:id,phase:'running'};return {checked:true,started:true,totalAssignments:assignments.length,assignments};
  }
  if(message.type==='canvasExperimentalStopNative')delete session.mindtapCourse;
  return {received:true};
 },
 onUpdated:{addListener:fn=>events.updated=fn},onCreated:{addListener:fn=>events.created=fn},onRemoved:{addListener:fn=>events.removed=fn}
}}};
vm.createContext(ctx);for(const path of ['shared/security.js','shared/config.js','background/canvas-catalog.js','background/canvas-workflows.js','shared/canvas-mcgraw-course.js','background/canvas-mcgraw-course.js'])vm.runInContext(fs.readFileSync(path,'utf8'),ctx);
function actor(url=tabs.get(1).url,tab=1){return {id:'ext',frameId:0,tab:{id:tab},url};}
const send=(type,values={},sender=actor())=>{if(type==='canvasWorkflowStart'){tabs.get(1).url=courseUrl;sender=actor();}return ctx.StudyCanvasWorkflows.handle({type,...values},sender);};
const main=(type,values={},url=tabs.get(1).url)=>ctx.canvasMcGrawCourse({type,...values},actor(url));
const list=courseUrl+'/assignments';
const selected={courseId:'1',routeIndex:0,fingerprint:ctx.StudyCanvasWorkflows.fingerprint(route)};
const step=(values={})=>send('canvasWorkflowStep',values,actor(tabs.get(1).url,1));
const flush=async()=>{for(let i=0;i<6;i++)await new Promise(setImmediate);};
(async()=>{
 await assert.rejects(send('canvasWorkflowStart',selected),/Enable this/);
 await send('canvasWorkflowSelect',{...selected,enabled:true});
 // Reproduce the screenshot: enabled and ready, with no prior check record.
 assert.equal(local.canvasWorkflowHistory,undefined);
 tabs.get(1).url=origin+'/dashboard';
 await main('canvasCourseStart',{courses:[{url:courseUrl,title:'Econ'}],assignmentTypes:{homework:false,quiz:false},includeStarted:true});
 assert.equal(session.canvasMcGrawCourse.phase,'list','enabled executable routes do not need an earlier confirmation');
 assert.equal(tabs.get(1).url,courseUrl,'first-run routes also bypass the unavailable Canvas assignments page');
 await main('canvasCourseListReady',{},courseUrl);
 assert.equal(session.canvasExperimentalRun.phase,'navigation');assert(session.canvasExperimentalRun.parent);
 tabs.get(1).url=publisher;await step();await send('canvasWorkflowHandoff',{},actor(publisher,1));
 assert.equal(session.canvasExperimentalRun.includeStarted,true,'Canvas combined opt-in is carried to the publisher run');
 assert.equal(session.canvasExperimentalRun.phase,'native','main Start actually hands an unconfirmed enabled route to the publisher');
 assert(local.canvasWorkflowHistory[origin][courseUrl][selected.fingerprint].confirmedAt,'the first main-button run earns confirmation normally');
 await ctx.StudyCanvasWorkflows.stopAll();assert.equal(session.canvasMcGrawCourse.phase,'done');
 // Reset proof so the existing standalone confirmation checks remain independent.
 delete local.canvasWorkflowHistory;injected.length=0;
 let result=await send('canvasWorkflowStart',selected);
 assert.equal(result.run.phase,'navigation');assert.equal(injected.length,0,'loading tabs wait for their real document');events.updated(1,{status:'complete'});await flush();assert.equal(injected.length,1);assert.equal(tabs.get(1).url,courseUrl,'the workflow navigates the originating tab');
 assert.equal((await send('canvasWorkflowStep',{},actor(courseUrl,99))).received,false,'foreign tabs cannot advance the plan');
 await step();assert.equal(session.canvasExperimentalRun.index,1);
 result=await step({links:[]});assert(result.waiting);assert(!result.action,'missing observed controls are not guessed');
 result=await step({links:[{url:links[1].url,kind:'anchor'}]});assert.equal(result.action.url,links[1].url);
 await send('canvasWorkflowNavigating',{url:links[1].url},actor(tabs.get(1).url,1));
 tabs.get(1).url=links[1].url;await step();assert.equal(session.canvasExperimentalRun.index,2);
 await send('canvasWorkflowNavigating',{url:links[2].url},actor(tabs.get(1).url,1));
 tabs.get(1).url=courseUrl+'/pages/launch?module_item_id=2';await step();assert.equal(session.canvasExperimentalRun.index,3,'Canvas module-item redirects reach the next workflow step');
 result=await step({links:[{url:publisher,kind:'iframe'}]});assert.equal(result.action.operation,'follow_embedded_link');
 tabs.get(1).url=publisher;result=await step();assert(result.handoff);
 result=await send('canvasWorkflowHandoff',{},actor(publisher,1));assert.equal(result.run.phase,'native');assert(session.mindtapCourse,'the native publisher course runner actually starts');
 await send('canvasWorkflowStop',{});assert.equal(session.canvasExperimentalRun.phase,'stopped');assert(!session.mindtapCourse,'Stop reaches the active publisher runner');
 const record=local.canvasWorkflowHistory[origin][courseUrl][selected.fingerprint];assert(record.confirmedAt);assert.equal(record.eligibleAssignments,1);assert.equal(record.assignments[0].title,'Homework 7');
 const originalConfirmation=record.confirmedAt;
 ctx.checkedAssignments=[];await send('canvasWorkflowStart',{...selected,checkOnly:true});tabs.get(1).url=publisher;await step();
 const inspection=await send('canvasWorkflowHandoff',{},actor(publisher,1));assert.equal(inspection.run.phase,'done');assert(!session.mindtapCourse,'a check-only run does not start answers');
 const refreshed=local.canvasWorkflowHistory[origin][courseUrl][selected.fingerprint];assert.equal(refreshed.confirmedAt,originalConfirmation);assert.equal(refreshed.totalAssignments,0);assert.equal(refreshed.successfulChecks,2,'a successful empty scan updates the saved check');
 tabs.get(1).url=courseUrl;
 const storedCourse=local.canvasCatalogs[origin].courses[0];storedCourse.discovery.links=structuredClone(links);storedCourse.discovery.suggestion=null;
 const recovered=await ctx.StudyCanvasCatalog.state(origin);const restored=recovered.catalog.courses[0].discovery.suggestion;assert(restored.restored,'a rescan restores the confirmed plan when its observed links are present');assert(restored.routes[0].confirmation.confirmedAt);assert.equal(restored.routes[0].fingerprint,selected.fingerprint);assert.doesNotThrow(()=>JSON.stringify(recovered),'restored proof has no circular references');
 storedCourse.discovery.links=links.slice(0,2);storedCourse.discovery.suggestion=null;assert.equal((await ctx.StudyCanvasCatalog.state(origin)).catalog.courses[0].discovery.suggestion,null,'changed observed links cannot restore a stale confirmed plan');storedCourse.discovery.links=structuredClone(links);
 // Keep the restored plan in the mocked inventory for later run tests.
 storedCourse.discovery.suggestion={routes:[structuredClone(refreshed.route)]};
 assert.equal(Object.hasOwn(session.canvasExperimentalRun,'includeStarted'),false,'standalone workflow does not override publisher options');
 const routes=await ctx.StudyCanvasWorkflows.checkRoutes(origin);assert.equal(routes.length,1,'confirmed selected routes join proactive scans');
 const originalCreate=ctx.chrome.tabs.create;ctx.chrome.tabs.create=async data=>{const tab={id:77,status:'complete',...data};tabs.set(77,tab);return tab;};
 const originalOwnerUrl=tabs.get(1).url;const checkedRoute=await ctx.StudyCanvasWorkflows.startCheck(routes[0],actor());assert.equal(checkedRoute.run.checkOnly,true);assert.equal(checkedRoute.run.owner,1);assert.equal(tabs.get(1).url,originalOwnerUrl,'proactive scan keeps the Canvas owner in place');
 tabs.get(77).url=publisher;await ctx.StudyCanvasWorkflows.handle({type:'canvasWorkflowStep',links:[]},actor(publisher,77));await ctx.StudyCanvasWorkflows.handle({type:'canvasWorkflowHandoff'},actor(publisher,77));await ctx.StudyCanvasWorkflows.closeCheck(checkedRoute.run.id,origin);assert(!tabs.has(77));assert(tabs.has(1));assert(!session.mindtapCourse);ctx.chrome.tabs.create=originalCreate;
 assert(messages.some(message=>message.type==='canvasExperimentalStartNative'));
 await send('canvasWorkflowStart',selected);
 tabs.set(20,{id:20,openerTabId:1,url:publisher});events.created(tabs.get(20));await flush();events.updated(20,{status:'complete'});await flush();
 assert.equal(session.canvasExperimentalRun.tab,20,'an owned new-tab publisher launch is adopted');
 assert.equal((await send('canvasWorkflowStopTask',{runId:'wrong'},actor(publisher,20))).received,false);
 await send('canvasWorkflowStopTask',{runId:session.canvasExperimentalRun.id},actor(publisher,20));
 await send('canvasWorkflowStart',selected);session.canvasExperimentalRun.updated=Date.now()-50000;result=await step();assert.equal(result.run.phase,'attention','a stalled workflow pauses with an actionable issue');assert(local.canvasWorkflowHistory[origin][courseUrl][selected.fingerprint].confirmedAt);assert(local.canvasWorkflowHistory[origin][courseUrl][selected.fingerprint].lastError,'later failures preserve earlier proof and show the latest issue');
 const wrapper={id:'L4',url:courseUrl+'/external_tools/7',title:'MindTap launch',kind:'link'};
 route.links.push(wrapper);route.workflow=[{operation:'open_course',linkId:'L0'},{operation:'open_publisher',linkId:'L4'},{operation:'handoff_course_mode',linkId:'L4'}];
 local.canvasCatalogs[origin].courses[0].discovery.suggestion.routes[0]=structuredClone(route);
 const wrapperSelection={...selected,fingerprint:ctx.StudyCanvasWorkflows.fingerprint(route)};
 await send('canvasWorkflowSelect',{...wrapperSelection,enabled:true});await send('canvasWorkflowStart',wrapperSelection);await step();
 await send('canvasWorkflowNavigating',{url:wrapper.url},actor(courseUrl,1));tabs.get(1).url=wrapper.url;
 result=await step();assert(result.launch,'Canvas LTI wrappers execute their native launch control');
 await send('canvasWorkflowLaunch',{},actor(wrapper.url,1));assert.equal(session.canvasExperimentalRun.phase,'launching');
 tabs.get(1).url='https://lti.cengage.com/lti/launch';events.updated(1,{status:'complete'});await flush();assert.equal(session.canvasExperimentalRun.phase,'launching','publisher gateways are allowed to finish their redirect');
 tabs.get(1).url=publisher;result=await step();assert(result.handoff);await send('canvasWorkflowHandoff',{},actor(publisher,1));session.mindtapCourse.phase='done';events.storage({mindtapCourse:{oldValue:{tab:1,phase:'running'},newValue:session.mindtapCourse}},'session');await flush();assert.equal((await ctx.StudyCanvasWorkflows.snapshot(origin)).phase,'done');
 // The actual Start Course Auto queue must launch the same confirmed route.
 const mainStart=async()=>{
  tabs.get(1).url=origin+'/dashboard';
  await main('canvasCourseStart',{courses:[{url:courseUrl,title:'Econ'}],assignmentTypes:{homework:false,quiz:false}});
  assert.equal(session.canvasMcGrawCourse.phase,'list','confirmed routes bypass the unavailable assignments page');
  assert.equal(tabs.get(1).url,courseUrl);
  assert.equal((await main('canvasCourseScan',{items:[]},list)).received,false,'late list scans cannot duplicate a route');
  assert.equal(session.canvasMcGrawCourse.items.length,1,'empty Canvas list includes the enabled confirmed publisher workflow');
  assert.equal(session.canvasMcGrawCourse.phase,'list');
  assert.equal((await main('canvasCourseListReady',{},origin+'/courses/999')).received,false);
  assert.equal((await ctx.canvasMcGrawCourse({type:'canvasCourseListReady'},{...actor(courseUrl),tab:{id:999}})).received,false);
  await main('canvasCourseListReady',{},courseUrl);
  assert.equal(session.canvasMcGrawCourse.phase,'workflow');assert(session.canvasExperimentalRun.parent);
  assert.equal(tabs.get(1).url,courseUrl,'main Start reuses its owned tab');
 };
 await mainStart();tabs.get(1).url=publisher;await step();await send('canvasWorkflowHandoff',{},actor(publisher,1));
 assert.equal(session.canvasExperimentalRun.phase,'native');assert.equal(session.canvasExperimentalRun.includeStarted,false,'off is passed explicitly for future Canvas workflows');
 session.mindtapCourse.phase='review';events.storage({mindtapCourse:{newValue:session.mindtapCourse}},'session');await flush();
 assert.equal(session.canvasMcGrawCourse.phase,'workflow','manual publisher review never counts as completion');
 tabs.set(80,{id:80,openerTabId:1,url:publisher});events.created(tabs.get(80));await flush();
 tabs.set(81,{id:81,openerTabId:80,url:'https://example.org/personal'});events.created(tabs.get(81));await flush();
 tabs.set(82,{id:82,url:publisher});
 const previousNative={...session.mindtapCourse,index:0,playerTab:80};session.mindtapCourse.index=1;
 events.storage({mindtapCourse:{oldValue:previousNative,newValue:session.mindtapCourse}},'session');await flush();
 assert(removed.includes(80),'a completed assignment closes its owned player before the publisher course ends');assert.equal(session.canvasExperimentalRun.phase,'native');
 session.mindtapCourse.phase='done';events.storage({mindtapCourse:{newValue:session.mindtapCourse}},'session');await flush();
 assert(removed.includes(80),'completion closes this run’s new external assignment descendant');assert(tabs.has(81)&&tabs.has(82)&&tabs.has(1),'unrelated, pre-existing and Canvas owner tabs remain');
 assert.equal(session.canvasMcGrawCourse.phase,'returning');assert.equal(tabs.get(1).url,courseUrl,'publisher completion returns to the course Home, without requiring /assignments');
 await main('canvasCourseListReady',{},courseUrl);assert.equal(session.canvasMcGrawCourse.phase,'done');assert.equal(tabs.get(1).url,origin+'/dashboard');
 await mainStart();session.canvasExperimentalRun.updated=Date.now()-50000;await step();
 assert.equal(session.canvasMcGrawCourse.phase,'returning','workflow navigation failures bank an issue and release the queue');assert.match(session.canvasMcGrawCourse.issues.at(-1).reason,/did not finish/);
 await main('canvasCourseListReady',{},list);
 await mainStart();await send('canvasWorkflowStopTask',{runId:session.canvasExperimentalRun.id});
 assert.equal(session.canvasMcGrawCourse.phase,'done','Stop workflow also stops its main Course Auto parent');
 await mainStart();await ctx.StudyCanvasWorkflows.stopAll();
 local.canvasWorkflowSelections[origin]={};
 tabs.get(1).url=origin+'/dashboard';
 await assert.rejects(main('canvasCourseStart',{courses:[{url:courseUrl,title:'Econ'}],assignmentTypes:{homework:false,quiz:false}}),/at least one/,'disabled workflows are not scheduled');
 // Mixed courses preserve ordinary assignment traversal after the publisher route.
 local.canvasWorkflowSelections[origin]={[courseUrl]:{fingerprint:wrapperSelection.fingerprint,routeIndex:0}};
 local.canvasCoursePolicies={[origin]:{[courseUrl]:{enabled:true,types:{homework:false,quiz:false}},[origin+'/courses/2']:{enabled:true,types:{homework:true,quiz:false}}}};
 await main('canvasCourseStart',{courses:[{url:courseUrl,title:'Econ'},{url:origin+'/courses/2',title:'Accounting'}]});
 assert.equal(tabs.get(1).url,origin+'/courses/2/assignments','only the ordinary course needs a rendered assignment scan');
 await main('canvasCourseScan',{items:[{title:'Chapter 1 Problems',url:origin+'/courses/2/assignments/5'}]},origin+'/courses/2/assignments');
 assert.equal(session.canvasMcGrawCourse.items.length,2);
 await main('canvasCourseListReady',{},courseUrl);
 tabs.get(1).url=publisher;await step();await send('canvasWorkflowHandoff',{},actor(publisher,1));
 session.mindtapCourse.phase='done';events.storage({mindtapCourse:{newValue:session.mindtapCourse}},'session');await flush();
 await main('canvasCourseListReady',{},courseUrl);assert.equal(session.canvasMcGrawCourse.index,1);assert.equal(tabs.get(1).url,origin+'/courses/2/assignments');
 const ordinary=await main('canvasCourseListReady',{},origin+'/courses/2/assignments');assert.equal(ordinary.open,origin+'/courses/2/assignments/5','the main button continues ordinary Canvas assignments after the publisher workflow');
 await main('canvasCourseStop',{},origin+'/courses/2/assignments');
 // A native LTI popup can be adopted without losing the Canvas owner.
 await mainStart();tabs.set(83,{id:83,openerTabId:1,url:publisher});events.created(tabs.get(83));await flush();events.updated(83,{status:'complete'});await flush();
 assert.equal(session.canvasExperimentalRun.tab,83);
 await send('canvasWorkflowStep',{},actor(publisher,83));await send('canvasWorkflowHandoff',{},actor(publisher,83));
 session.mindtapCourse.phase='done';events.storage({mindtapCourse:{newValue:session.mindtapCourse}},'session');await flush();
 assert(removed.includes(83),'the adopted publisher tab closes after completion');assert.equal(tabs.get(1).url,courseUrl);
 await main('canvasCourseListReady',{},courseUrl);assert.equal(session.canvasMcGrawCourse.phase,'done');
 // Re-check a saved plan at execution, not only while building the queue.
 tabs.get(1).url=origin+'/dashboard';await main('canvasCourseStart',{courses:[{url:courseUrl,title:'Econ'}]});
 local.canvasWorkflowSelections[origin]={};await main('canvasCourseListReady',{},courseUrl);
 assert.equal(session.canvasMcGrawCourse.phase,'returning');assert.match(session.canvasMcGrawCourse.issues.at(-1).reason,/changed or was disabled/);
 await main('canvasCourseListReady',{},list);
 // Scan-only never launches a confirmed workflow, and native metadata keeps
 // the ordinary type/date/submission filtering when a publisher route exists.
 local.canvasWorkflowSelections[origin]={[courseUrl]:{fingerprint:wrapperSelection.fingerprint,routeIndex:0}};
 tabs.get(1).url=origin+'/dashboard';await main('canvasCourseStart',{courses:[{url:courseUrl,title:'Econ'}],scanOnly:true});
 assert.equal(session.canvasMcGrawCourse.phase,'scanning');assert.equal(Object.keys(session.canvasMcGrawCourse.workflows).length,0);
 await main('canvasCourseScan',{items:[]},list);assert.equal(session.canvasMcGrawCourse.phase,'done');
 storedCourse.scannedAt=Date.now();storedCourse.items=[
  {title:'Chapter 2 Problems',url:list+'/10',type:'homework',dueAt:Date.now()+60000},
  {title:'Old Problems',url:list+'/11',type:'homework',dueAt:1},
  {title:'Discussion',url:list+'/12',type:'discussion'},
  {title:'Graded Problems',url:list+'/13',type:'homework',scored:true}
 ];
 local.canvasCoursePolicies[origin][courseUrl].types.homework=true;
 tabs.get(1).url=origin+'/dashboard';await main('canvasCourseStart',{courses:[{url:courseUrl,title:'Econ'}],skipPastDue:true});
 assert.equal(session.canvasMcGrawCourse.phase,'list');assert.equal(session.canvasMcGrawCourse.items.length,2);
 assert.equal(session.canvasMcGrawCourse.items[0].kind,'workflow','the confirmed route launches before ordinary metadata items');
 assert.equal(session.canvasMcGrawCourse.items[1].title,'Chapter 2 Problems','native inventory still obeys due/type/submission filters');
 await main('canvasCourseStop',{},courseUrl);
 // Direct Run workflow still checks plan identity.
 local.canvasWorkflowSelections[origin]={[courseUrl]:{fingerprint:wrapperSelection.fingerprint,routeIndex:0}};
 local.canvasCatalogs[origin].courses[0].discovery.suggestion.routes[0].workflow[1].linkId='L0';
 await assert.rejects(send('canvasWorkflowStart',selected),/does not match|changed|publisher destination/,'a changed plan must be reviewed again');
 console.log('PASS enabled workflow navigation, owner checks, missing controls, module redirects, embedded publisher handoff, native startup, Stop, adopted tabs, timeout and changed plans');
})().catch(error=>{console.error(error);process.exitCode=1;});
