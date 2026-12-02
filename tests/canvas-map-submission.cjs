const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('content-scripts/canvas-map-submit.js','utf8');
function fixture(options={}){
 const sent=[],clicked=[],notes=[],timers=[];let listener,mapOpen=false,reviewOpen=false,submitted=false,clock=0,location={origin:'https://ezto.mheducation.com',pathname:'/ext/map/index.html',href:'https://ezto.mheducation.com/ext/map/index.html#/activity/question-group/19'};
 const node=(text,click)=>({isConnected:true,textContent:text,getClientRects:()=>[{}],closest:()=>null,getAttribute:()=>null,click});
 const progress=node(options.progress||'19 of 19');
 const mapClose=node('Ⓧclose dialog',()=>{clicked.push('close');mapOpen=false;});
 const confirmation=node('Submit',()=>{clicked.push('confirm');submitted=true;reviewOpen=false;location.hash='#/activity/activity-completed';});
 const map={...node('Question map'),querySelector:s=>s==='h1,h2'?node('▦ Question map'):s==='.intro__progress__heading'?node(options.percent||'100% complete'):s==='.intro__progress__desc'?node(options.answered||'19 out of / 19 questions answered'):null,querySelectorAll:s=>s==='button'?[mapClose]:[]};
 const review={...node(options.warning||'Ready to submit? Submit now for scoring; otherwise cancel to return to your assignment.'),querySelector:s=>s==='h1,h2'?node('Ready to submit?'):null,querySelectorAll:s=>s==='button'?[confirmation]:[]};
 const visit=node('Visit question map',()=>{clicked.push('map');mapOpen=true;});
 const submit=node('Submit',()=>{clicked.push('submit');reviewOpen=true;});
 const document={querySelector:s=>s==='.footer__progress__heading'?progress:s==='#post-submission-content.successful-submission'&&submitted&&options.receipt!==false?node(options.receiptText||'You submitted this assignment. Your instructor is not displaying scores right now.'):s==='#submisison-heading'&&submitted&&options.receipt!==false?node('You’re done!'):null,querySelectorAll:s=>s==='button'?[visit,submit,...(options.ambiguous?[node('Submit')]:[]),...(reviewOpen?[confirmation]:[])]:s==='[role="dialog"]'?[...(mapOpen?[map]:[]),...(reviewOpen?[review]:[])]:s==='h1,h2,[role="heading"]'&&submitted&&options.receipt!==false?[node('Assignment submitted.')]:[]};
 const c={window:null,location,document,Date:{now:()=>clock},setTimeout:fn=>{clock+=10000;queueMicrotask(fn);},setInterval:fn=>timers.push(fn),chrome:{runtime:{id:'ext',onMessage:{addListener:fn=>listener=fn},sendMessage:async message=>{sent.push(message);if(message.action==='authorize'){
   if(options.stopOnAuthorize)listener({type:'studyStop'},{id:'ext'},()=>{});
   if(options.changeOnAuthorize)location.href+='/changed';
   return {authorized:!options.deny};
  }return {verified:true};}}},StudyMonitor:{notice:text=>notes.push(text)}};
 c.window={};c.window.top=c.window;vm.createContext(c);vm.runInContext(source,c);
 return {sent,clicked,notes,progress,run:async(sender={id:'ext'})=>{listener({type:'canvasMapCourseFinish',submissionId:'token'},sender,()=>{});for(let i=0;i<55;i++)await Promise.resolve();},stop:()=>listener({type:'studyStop'},{id:'ext'},()=>{}),c};
}
(async()=>{
 const good=fixture();await good.run();assert.deepEqual(good.clicked,['map','close','submit','confirm']);assert.deepEqual(good.sent.filter(m=>m.action==='authorize').map(m=>m.stage),['open','confirm']);assert(good.sent.some(m=>m.action==='confirmed'));assert(!good.sent.some(m=>m.action==='failed'));
 const legacy=fixture({progress:'Question 19 of 19 Total'});await legacy.run();assert(legacy.sent.some(m=>m.action==='confirmed'));
 for(const options of [{progress:'18 of 19'},{progress:'0 of 0'},{answered:'18 out of / 19 questions answered'},{percent:'95% complete'},{answered:'0 / 0 questions answered'},{deny:true},{ambiguous:true},{stopOnAuthorize:true},{changeOnAuthorize:true}]){
  const f=fixture(options);await f.run();assert(!f.clicked.includes('confirm'),JSON.stringify(options));assert(!f.sent.some(m=>m.action==='confirmed'),JSON.stringify(options));
 }
 const incomplete=fixture({warning:'Ready to submit? One question is unanswered.'});await incomplete.run();assert(incomplete.clicked.includes('submit'));assert(!incomplete.clicked.includes('confirm'));
 const noReceipt=fixture({receipt:false});await noReceipt.run();assert(noReceipt.clicked.includes('confirm'));assert(!noReceipt.sent.some(m=>m.action==='confirmed'));assert(noReceipt.sent.some(m=>m.action==='failed'));const wrongReceipt=fixture({receiptText:'Your assignment is almost done.'});await wrongReceipt.run();assert(!wrongReceipt.sent.some(m=>m.action==='confirmed'));
 for(const sender of [{id:'other'},{id:'ext',tab:{id:3}}]){const f=fixture();await f.run(sender);assert.equal(f.clicked.length,0);}
 const replay=fixture();await replay.run();await replay.run();assert.equal(replay.clicked.filter(x=>x==='confirm').length,1,'backend must deny a consumed token on a second operation');
 const repairSource=source.slice(source.indexOf('  async function repairSkipped('),source.indexOf('  function receipt('));
 async function repairScenario({skip=true,stop=false,deny=false}={}){
  const actions=[],notices=[];let clock=0,moved=false;const location={href:'https://ezto.mheducation.com/ext/map/index.html#/q14'},map={textContent:'Question map'};
  const target={isConnected:true,textContent:'Question 11 Skipped',getAttribute:()=>null,click:()=>{actions.push('navigate');moved=true;location.href='https://ezto.mheducation.com/ext/map/index.html#/q11';}};
  const c={location,generation:1,Date:{now:()=>clock},clean:s=>String(s||'').trim(),usable:e=>e.isConnected,label:e=>e.textContent,note:t=>notices.push(t),button:()=>null,
   all:(selector,root)=>root===map&&skip?[target]:[],dialog:()=>!moved?map:null,
   document:{querySelector:s=>s==='.footer__progress__heading'?{textContent:'11 of 14'}:s==='#question-info-holder'?{textContent:'Item 11'}:s==='.question-wrap'?{textContent:'Worksheet question 11'}:null},
   send:async(action,data)=>{actions.push(action);if(stop)c.generation++;return {authorized:!deny,received:true};},
   wait:async(fn,token,error)=>{for(let i=0;i<10;i++){clock+=100;if(token!==c.generation)throw Error('Stopped');if(fn())return;}throw Error(error);}};
  vm.createContext(c);vm.runInContext(repairSource,c);let result,error;try{result=await c.repairSkipped(map,1,14,'token');}catch(e){error=e;}return {actions,result,error};
 }
 const repaired=await repairScenario();assert.ifError(repaired.error);assert.equal(repaired.result,true);assert.deepEqual(repaired.actions,['repair','navigate','repairReady']);
 for(const options of [{stop:true},{deny:true}]){const f=await repairScenario(options);assert(f.error);assert(!f.actions.includes('navigate'));}
 const onlyInformation=await repairScenario({skip:false});assert.equal(onlyInformation.result,false);assert.equal(onlyInformation.actions.length,0,'Unanswered media must not be blindly retried');
 const state={},updates=[],messages=[],scope={URL,Date,crypto:require('node:crypto').webcrypto,StudyBuild:{id:'build'},config:async()=>({platformMode:'auto'}),chrome:{runtime:{id:'ext'},storage:{session:{get:async key=>({[key]:structuredClone(state[key])}),set:async data=>Object.assign(state,structuredClone(data))}},tabs:{get:async()=>null,update:async(id,data)=>updates.push({id,...data}),sendMessage:async(id,data)=>{messages.push({id,...data});return {received:true};}}}};
 vm.createContext(scope);for(const path of ['shared/config.js','shared/canvas-mcgraw-course.js','background/canvas-mcgraw-course.js'])vm.runInContext(fs.readFileSync(path,'utf8'),scope);
 const run={buildId:'build',tab:1,origin:'https://canvas.example.edu',listUrl:'https://canvas.example.edu/courses/1/assignments',phase:'review',index:0,items:[{title:'CH11 Concept Overview Videos',url:'https://canvas.example.edu/courses/1/assignments/2'}],issues:[],playerTab:3,coverTab:2,updated:Date.now()};
 const sender={id:'ext',frameId:0,tab:{id:3},url:'https://ezto.mheducation.com/ext/map/index.html'};
 const call=(action,extra={},actor=sender)=>scope.canvasMcGrawCourse({type:'canvasCourseMapSubmission',action,...extra},actor);
 for(const patch of [{playerTab:9},{smartbook:true},{tester:true},{phase:'done'}]){state.canvasMcGrawCourse={...run,...patch};assert.equal((await call('resume',{lastQuestion:true})).received,false);}
 for(const actor of [{...sender,frameId:1},{...sender,tab:{id:9}},{...sender,url:'https://ezto.mheducation.com/other'},{...sender,url:'https://other.example/ext/map/index.html'}]){state.canvasMcGrawCourse={...run};assert.equal((await call('resume',{lastQuestion:true},actor)).received,false);}
 state.canvasMcGrawCourse={...run};assert.equal((await call('resume',{lastQuestion:true})).received,true);const id=state.canvasMcGrawCourse.mapSubmission.id;assert.equal(state.canvasMcGrawCourse.phase,'submitting');assert.equal(messages.at(-1).type,'canvasMapCourseFinish');assert.equal((await call('resume',{lastQuestion:true})).received,false);assert.equal(updates.length,0);
 assert.equal((await call('confirmed',{submissionId:id,confirmed:true})).received,false,'receipt cannot skip native intent authorization');
 assert.equal((await call('authorize',{submissionId:'foreign',stage:'open',total:19,answered:19})).received,false);
 for(const counts of [{total:0,answered:0},{total:19,answered:18},{total:1.5,answered:1.5}])assert.equal((await call('authorize',{submissionId:id,stage:'open',...counts})).authorized,false);
 assert.equal((await call('authorize',{submissionId:id,stage:'confirm',total:19,answered:19})).authorized,false);
 assert.equal((await call('authorize',{submissionId:id,stage:'open',total:19,answered:19})).authorized,true);
 assert.equal((await call('authorize',{submissionId:id,stage:'confirm',total:20,answered:20})).authorized,false,'question total must remain stable');
 assert.equal((await call('authorize',{submissionId:id,stage:'confirm',total:19,answered:19})).authorized,true);
 assert.equal((await call('confirmed',{submissionId:id,confirmed:true})).verified,true);assert.equal(updates[0].url,run.listUrl);assert.equal(state.canvasMcGrawCourse.phase,'returning');assert.equal(state.canvasMcGrawCourse.index,0);assert.equal((await call('confirmed',{submissionId:id,confirmed:true})).received,false);
 state.canvasMcGrawCourse={...run};await call('resume',{lastQuestion:true});const stopped=state.canvasMcGrawCourse.mapSubmission.id;await scope.canvasMcGrawCourse({type:'canvasCoursePlayerStop'},sender);assert.equal(messages.at(-1).type,'studyStop');assert.equal((await call('confirmed',{submissionId:stopped,confirmed:true})).received,false);
 state.canvasMcGrawCourse={...run};await call('resume',{lastQuestion:true});state.canvasMcGrawCourse.mapSubmission.time=Date.now()-120001;assert.equal((await call('authorize',{submissionId:state.canvasMcGrawCourse.mapSubmission.id,stage:'open',total:19,answered:19})).received,false);
 state.canvasMcGrawCourse={...run,phase:'attention',mapSubmission:{index:0,playerTab:3,stage:'confirm',total:19,time:Date.now()}};
 assert.equal((await call('receipt',{confirmed:true})).received,false,'receipt requires the native completed route');
 assert.equal((await call('receipt',{confirmed:true},{...sender,url:sender.url+'#/activity/activity-completed'})).verified,true);
 assert.equal((await call('receipt',{confirmed:true},{...sender,url:sender.url+'#/activity/activity-completed'})).received,false);
 state.canvasMcGrawCourse={...run,phase:'attention',mapSubmission:{index:0,playerTab:3,stage:'open',total:19,time:Date.now()}};
 assert.equal((await call('receipt',{confirmed:true},{...sender,url:sender.url+'#/activity/activity-completed'})).received,false,'the initial Submit button alone is not final intent');
 state.canvasMcGrawCourse={...run};await call('resume',{lastQuestion:true});const repairId=state.canvasMcGrawCourse.mapSubmission.id;
 for(const question of [0,14,1.5])assert.equal((await call('repair',{submissionId:repairId,total:14,question})).authorized,false);
 assert.equal((await call('repair',{submissionId:repairId,total:14,question:11})).authorized,true);assert.equal(state.canvasMcGrawCourse.phase,'submitting','do not restart answering until navigation has settled');
 assert.equal((await call('repairReady',{submissionId:repairId,question:12})).received,false);assert.equal((await call('repairReady',{submissionId:repairId,question:11})).received,true);assert.equal(state.canvasMcGrawCourse.phase,'player');assert.equal(state.canvasMcGrawCourse.index,0);
 state.canvasMcGrawCourse.phase='running';await scope.canvasMcGrawObserve({platform:'mcgraw',status:'Finished supported questions.',controls:{stop:false}},{...sender,tab:{id:3,openerTabId:2}});const nextRepair=state.canvasMcGrawCourse.mapSubmission.id;assert.notEqual(nextRepair,repairId);
 assert.equal((await call('repair',{submissionId:nextRepair,total:14,question:11})).authorized,false,'the same skipped item cannot loop forever');assert.equal((await call('repair',{submissionId:nextRepair,total:14,question:12})).authorized,true);
 const recovery={...run,windowId:1,attempts:0,launchTabs:[1,8],phase:'attention',mapSubmission:{stage:'confirm',index:0,playerTab:3,time:Date.now()}};
 const cover={id:'ext',frameId:0,tab:{id:5,windowId:1},url:'https://connect.router.integration.prod.mheducation.com/app/#/connect/coversheet'};
 for(const patch of [{attempts:1},{phase:'done'},{tester:true},{mapSubmission:{...recovery.mapSubmission,stage:'open'}},{mapSubmission:{...recovery.mapSubmission,index:1}}]){state.canvasMcGrawCourse=structuredClone({...recovery,...patch});assert.equal((await scope.canvasMcGrawCourse({type:'canvasCourseCover',title:run.items[0].title,attempts:'1 attempt(s) completed',action:'Begin'},cover)).received,false);}
 state.canvasMcGrawCourse=structuredClone(recovery);assert.equal((await scope.canvasMcGrawCourse({type:'canvasCourseCover',title:'Wrong assignment',attempts:'1 attempt(s) completed',action:'Begin'},cover)).received,false);
 state.canvasMcGrawCourse=structuredClone(recovery);assert.equal((await scope.canvasMcGrawCourse({type:'canvasCourseCover',title:run.items[0].title,attempts:'1 attempt(s) completed',action:'Begin'},cover)).verified,true);assert.equal(state.canvasMcGrawCourse.index,0);assert.equal(state.canvasMcGrawCourse.phase,'returning');
 console.log('PASS Canvas-owned MAP final submission: native full map, confirmation/receipt, stable counts, Stop, missing proof, ambiguous controls, stale/foreign ownership and verified queue return');
})().catch(error=>{console.error(error);process.exitCode=1;});
