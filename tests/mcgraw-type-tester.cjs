const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const shared={URL};vm.createContext(shared);vm.runInContext(fs.readFileSync('shared/canvas-mcgraw-course.js','utf8'),shared);
const list='https://canvas.example.edu/courses/1/assignments',item={title:'Chapter 10 Problems',url:list+'/2',scored:true,dueAt:1},session={},updates=[],sent=[];
const ctx={URL,StudyCanvasMcGrawCourse:shared.StudyCanvasMcGrawCourse,StudyConfig:{allowed:()=>true,detect:()=> 'canvas'},config:async()=>({platformMode:'auto'}),chrome:{runtime:{id:'ext'},storage:{session:{get:async keys=>Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(k=>[k,session[k]])),set:async values=>Object.assign(session,values)}},tabs:{update:async(id,values)=>updates.push({id,...values}),sendMessage:async(...args)=>sent.push(args),query:async()=>[]}}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('shared/config.js','utf8'),ctx);ctx.StudyConfig.detect=()=> 'canvas';vm.runInContext(fs.readFileSync('background/canvas-mcgraw-course.js','utf8'),ctx);
const owner={id:'ext',tab:{id:1,windowId:3},frameId:0,url:list},cover={id:'ext',tab:{id:2,openerTabId:1},frameId:0,url:'https://connect.router.integration.prod.mheducation.com/app/'},player={id:'ext',tab:{id:3,openerTabId:2},frameId:0,url:'https://ezto.mheducation.com/ext/map/index.html#/activity/question-group/test'};
const call=(type,extra={},sender=owner)=>ctx.canvasMcGrawCourse({type,...extra},sender);
const uiCode=fs.readFileSync('content-scripts/mcgraw-type-tester.js','utf8');
async function cleanupFixture(){
 const run={tester:true,phase:'returning',tab:1,windowId:3,index:0,items:[item],launchTabs:[1,2,99]};
 const tabs=[
  {id:1,windowId:3,title:item.title,url:list},
  {id:2,windowId:3,title:'McGraw Hill | '+item.title+' |',url:cover.url},
  {id:3,windowId:3,title:'McGraw Hill | '+item.title+' |',url:cover.url},
  {id:4,windowId:3,title:'Question 4 - '+item.title+' - Connect',url:player.url},
  {id:5,windowId:3,title:'Question 1 - Another assignment - Connect',url:player.url},
  {id:6,windowId:4,title:item.title,url:cover.url},
  {id:7,windowId:3,title:item.title,url:'https://example.com/'},
  {id:99,windowId:3,title:'Question 4 - '+item.title+' - Connect',url:player.url}
 ];
 const closed=[];const oldQuery=ctx.chrome.tabs.query,oldRemove=ctx.chrome.tabs.remove;
 ctx.chrome.tabs.query=async()=>tabs;ctx.chrome.tabs.remove=async id=>closed.push(id);
 await ctx.canvasTesterCloseTabs(run);assert.deepEqual(closed,[3,4],'only new same-window tabs still showing this assignment close');
 closed.length=0;await ctx.canvasTesterCloseTabs({...run,phase:'found'});assert.equal(closed.length,0,'a matching question stays open');
 await ctx.canvasTesterCloseTabs({...run,tester:false});assert.equal(closed.length,0,'normal work does not use diagnostic cleanup');
 ctx.chrome.tabs.query=oldQuery;ctx.chrome.tabs.remove=oldRemove;
}
async function playerFixture({media=false,cancel=false,unavailable=false}={}){
 let page=1,tick,enabled=true;const messages=[],clicks=[];
 const slider={getClientRects:()=>[{}],closest:()=>null,matches:selector=>selector.includes('range')};
 const root={textContent:'Existing question',getClientRects:()=>[{}],closest:()=>null,querySelectorAll:()=>page===2?[media?{...slider,closest:selector=>selector.includes('video-player')?{}:null}:slider]:[]};
 const next={getClientRects:()=>[{}],closest:()=>null,getAttribute:()=>null,click:()=>{clicks.push('next');page++;}};
 const doc={body:{append(){}},querySelector:selector=>selector==='#post-submission-content'&&unavailable?{textContent:'You submitted this assignment. Your instructor is not displaying scores right now.',getClientRects:()=>[{}],closest:()=>null}:selector==='.question-wrap'?root:selector==='.footer__progress__heading'?{textContent:'Question '+page+' of 2'}:null,querySelectorAll:selector=>selector==='.footer__link--next'?[next]:[],createElement:()=>({style:{}})};
 const c={window:{},document:doc,location:{hash:'#/question'},setInterval:fn=>tick=fn,chrome:{runtime:{sendMessage:async msg=>{messages.push(msg);if(msg.type==='canvasCourseInspect'){if(cancel&&messages.filter(x=>x.type==='canvasCourseInspect').length>=3)enabled=false;return {inspect:enabled};}return {received:true};}}}};c.window.top=c.window;vm.createContext(c);vm.runInContext(uiCode,c);await new Promise(setImmediate);
 for(let i=0;i<6;i++)await tick();return {messages,clicks};
}
(async()=>{
 await cleanupFixture();
 const content=fs.readFileSync('content-scripts/canvas-mcgraw-course.js','utf8'),listenerCode=content.slice(content.indexOf('  chrome.runtime.onMessage.addListener('),content.indexOf('  setInterval(refresh,1800)'));
 let listener;const routed={run:null,C:{entryUrl:()=>true,hubUrl:()=>false},location:{href:list},startCourse:async()=>({received:false,error:'Stop the active answer run'}),chrome:{storage:{onChanged:{addListener(){}}},runtime:{id:'ext',getURL:path=>'chrome-extension://ext/'+path,onMessage:{addListener:fn=>listener=fn}}}};
 vm.createContext(routed);vm.runInContext(listenerCode,routed);let reply;
 assert.equal(listener({type:'canvasCoursePanelControl',action:'start',options:{tester:true}},{id:'ext'},value=>reply=value),true,'worker sender may omit url and must keep the async reply channel open');
 await new Promise(setImmediate);assert.equal(reply.received,false);assert.equal(reply.error,'Stop the active answer run','the actual start failure reaches the side panel');
 reply=null;listener({type:'canvasCoursePanelControl',action:'start',options:{tester:true}},{id:'ext',tab:{id:8}},value=>reply=value);assert.equal(reply,null,'content-script senders cannot impersonate the background relay');
 await call('canvasCourseStart',{tester:true,items:[item],skipPastDue:true});assert.equal(session.canvasMcGrawCourse.items.length,1,'tester includes scored overdue work');assert.equal(session.canvasMcGrawCourse.skipPastDue,false);assert.equal(session.canvasMcGrawCourse.includeStarted,true);
 await call('canvasCourseListReady');await call('canvasCourseDetail',{title:item.title,canvasStatus:'submitted'},{...owner,url:item.url});assert.equal(session.canvasMcGrawCourse.phase,'launching');
 await call('canvasCourseCover',{title:item.title,action:'Begin',attempts:'0 attempt(s) completed'},cover);assert.equal(session.canvasMcGrawCourse.phase,'returning','never starts a new attempt');
 session.canvasMcGrawCourse.phase='launching';
 await call('canvasCourseCover',{title:item.title,action:'View Results',attempts:'This assignment’s due date has passed. 10 points possible'},cover);assert.equal(session.canvasMcGrawCourse.phase,'player','screenshot-style completed cover requires no attempt count in tester mode');
 await ctx.canvasMcGrawObserve({platform:'mcgraw',controls:{start:true}},player);assert.equal(sent.length,0,'inspection cannot trigger answer Auto');
 assert.equal((await call('canvasCourseInspect',{ready:false},player)).inspect,true);assert.equal(session.canvasMcGrawCourse.phase,'player','information Continue gate retains its phase');
 await call('canvasCourseInspect',{ready:true},player);assert.equal(session.canvasMcGrawCourse.phase,'inspecting');
 assert.equal((await call('canvasCourseInspectResult',{found:true},{...player,tab:{id:99}})).received,false,'foreign tab cannot report');
 await call('canvasCourseInspectResult',{found:true,question:'Question 2 of 3',reason:'Slider'},player);assert.equal(session.canvasMcGrawCourse.phase,'found');assert.equal(session.canvasMcGrawCourse.findings.length,1);assert.equal(session.canvasMcGrawCourse.findings[0].question,'Question 2 of 3');
 assert.equal((await call('canvasCourseInspectResult',{found:false},player)).received,false,'a late report cannot advance after a finding');
 session.canvasMcGrawCourse.phase='inspecting';await call('canvasCourseInspectResult',{found:false,reason:'No matching control'},player);assert.equal(session.canvasMcGrawCourse.phase,'returning');assert.equal(updates.at(-1).url,list);await call('canvasCourseListReady');assert.equal(session.canvasMcGrawCourse.phase,'done','no-match return advances the queue exactly once');
 const run=await playerFixture();assert.deepEqual(run.clicks,['next']);assert(run.messages.some(m=>m.type==='canvasCourseInspectResult'&&m.found===true));assert(run.messages.every(m=>['canvasCourseInspect','canvasCourseInspectResult'].includes(m.type)),'no AI/answer/grade requests');
 const media=await playerFixture({media:true});assert(media.messages.some(m=>m.type==='canvasCourseInspectResult'&&m.found===false&&m.reason.startsWith('No match found')),'video progress slider is excluded');
 const hiddenReview=await playerFixture({unavailable:true});assert.equal(hiddenReview.clicks.length,0);assert(hiddenReview.messages.some(m=>m.type==='canvasCourseInspectResult'&&!m.found&&m.reason.startsWith('Review unavailable:')),'hidden results are banked immediately, not called a successful no-match scan');
 const stopped=await playerFixture({cancel:true});assert.equal(stopped.clicks.length,0,'Stop before navigation prevents Next');
 session.canvasMcGrawCourse.phase='done';
 const smart={...item,title:'SmartBook CH08 Current Liabilities',url:list+'/4'};
 await call('canvasCourseStart',{tester:true,items:[smart,item]});await call('canvasCourseListReady');
 await call('canvasCourseDetail',{title:smart.title,canvasStatus:'submitted'},{...owner,url:smart.url});assert.equal(session.canvasMcGrawCourse.phase,'launching','completed SmartBook remains eligible for Recharge inspection');
 const tabGet=ctx.chrome.tabs.get;ctx.chrome.tabs.get=async()=>({url:cover.url});
 const recharge=await call('canvasCourseCover',{title:smart.title,smartbook:true,action:'Begin',attempts:'SmartBook 2.0'}, {...cover,url:'https://connect.router.integration.prod.mheducation.com/v1/ltiv1p3/jwt/heclrReturn'});
 assert(recharge.start);assert(session.canvasMcGrawCourse.recharge,'submitted SmartBook Begin authorizes Recharge, not a new graded attempt');ctx.chrome.tabs.get=tabGet;
 const practice={...player,url:'https://learning.mheducation.com/static/awd/index.html#/'};
 const welcome={rechargeWelcome:true,title:'',action:'recharge'};
 assert.equal((await call('canvasCourseSmartbookWelcome',welcome,{...practice,tab:{id:99}})).received,false);
 assert((await call('canvasCourseSmartbookWelcome',welcome,practice)).start);
 assert((await call('canvasCourseSmartbookReady',{rechargeWelcome:true},practice)).received);
 session.canvasMcGrawCourse.smartbookReady=false;

 assert.equal((await call('canvasCourseRechargeReady',{recharge:true},{...practice,tab:{id:99,openerTabId:98}})).received,false,'foreign Recharge cannot bind');
 assert.equal((await call('canvasCourseRechargeReady',{recharge:true},{...practice,frameId:1})).received,false);
 assert((await call('canvasCourseRechargeReady',{recharge:true},practice)).received);assert(session.canvasMcGrawCourse.smartbookReady,'direct Question Mode is ready without a welcome click');
 session.canvasMcGrawCourse.smartbookReady=false;
 assert((await call('canvasCourseSmartbookWelcome',{title:smart.title,action:'recharge'},practice)).start);session.canvasMcGrawCourse.phase='running';
 let step=await call('canvasCourseRechargeStep',{key:'12345678',unsupported:''},practice);assert(step.proceed);await call('canvasCourseRechargeStep',{key:'12345678',unsupported:''},practice);assert.equal(session.canvasMcGrawCourse.practiceCount,1,'repeat observation is not another question');
 step=await call('canvasCourseRechargeStep',{key:'22345678',unsupported:'matching'},practice);assert(step.found);assert.equal(session.canvasMcGrawCourse.phase,'found');assert.equal(session.canvasMcGrawCourse.findings.at(-1).question,'Recharge question 2');
 assert.equal((await call('canvasCourseRechargeStep',{key:'33333333',unsupported:''},practice)).proceed,false,'found state prevents another answer');
 session.canvasMcGrawCourse.phase='returning';
 const before=updates.length;await call('canvasCourseListReady');assert.equal(session.canvasMcGrawCourse.index,1);assert.equal(session.canvasMcGrawCourse.phase,'list');assert.equal(updates.length,before,'return cleanup does not reopen the skipped detail');
 const next=await call('canvasCourseListReady');assert.equal(next.open,item.url,'next queue item opens only after cleanup');
 session.canvasMcGrawCourse.phase='returning';
 const oldQuery=ctx.chrome.tabs.query;ctx.chrome.tabs.query=async()=>{session.canvasMcGrawCourse={...session.canvasMcGrawCourse,phase:'done'};return [];};
 await call('canvasCourseListReady');assert.equal(session.canvasMcGrawCourse.phase,'done','Stop during cleanup is preserved');assert.equal(session.canvasMcGrawCourse.index,1,'cleanup cannot advance a stopped run');ctx.chrome.tabs.query=oldQuery;
 for(const [allowNewAttempt,remaining,expected] of [[false,2,false],[true,0,false],[true,2,true]]){
  session.canvasMcGrawCourse.phase='done';
  await call('canvasCourseStart',{tester:true,allowNewAttempt,items:[item]});await call('canvasCourseListReady');
  await call('canvasCourseDetail',{title:item.title,canvasStatus:'submitted'},{...owner,url:item.url});
  const launch=await call('canvasCourseCover',{title:item.title,action:'Begin',attempts:'1 attempt(s) completed, '+remaining+' attempt(s) remaining'},cover);
  assert.equal(launch.start===true,expected,'new Connect attempt requires opt-in and remaining attempts');
  if(expected){
   assert.equal((await call('canvasCourseCover',{title:item.title,action:'Begin'},cover)).received,false,'Begin cannot replay');
   assert((await call('canvasCourseInspect',{ready:true},player)).inspect,'direct post-Begin question starts inspection');
   const before=sent.length;await ctx.canvasMcGrawObserve({platform:'mcgraw',controls:{start:true}},player);assert.equal(sent.length,before,'new attempt never starts answer Auto');
   await call('canvasCourseInspectResult',{found:true,question:'1 of 10',reason:'Slider'},player);
   assert.equal(session.canvasMcGrawCourse.phase,'found');
  }
 }
 console.log('PASS one-time type tester: scored/overdue inspection, Connect review and opt-in new attempts, owned SmartBook Recharge answers, frame ownership, first-match report, read-only question navigation, media exclusion and Stop');
})().catch(error=>{console.error(error);process.exitCode=1;});
