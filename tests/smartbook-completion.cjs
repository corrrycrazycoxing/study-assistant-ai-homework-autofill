const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('content-scripts/mheducation.js','utf8');
const code=source.slice(source.indexOf('function smartbookCompletionProof(){'),source.indexOf('async function advanceMcGrawGradedResult('));
const visible={isConnected:true,getClientRects:()=>[{}],closest:()=>null},heading={...visible,textContent:"Great work, Jacob! You've completed this assignment."},back={...visible,textContent:'Back to Assignments',disabled:false},marker={...visible},next={...visible,textContent:'Complete Assignment',disabled:false,getAttribute:()=>null};
let probe={querySelector:selector=>selector==='.forced-learning'?null:marker},progress={...visible,textContent:'21 of 21 Concepts completed Progress information Time Check'};
const calls=[],notices=[];
const c={isAutomating:true,legacyEpoch:7,document:{querySelectorAll:selector=>selector==='main h1,[role="main"] h1'?[heading]:selector==='button'?[back]:[next],querySelector:selector=>selector==='.probe-container'?probe:progress},getQuestionSignature:()=> 'current',chrome:{runtime:{sendMessage:async m=>{calls.push(m);return {verified:true};}}},updateUnifiedStopped:()=>{},StudyMonitor:{notice:text=>notices.push(text)}};
vm.createContext(c);vm.runInContext(code,c);
assert.equal(c.readMcGrawGradedResult().complete,true);progress.textContent='20 of 21 Concepts completed';assert.equal(c.readMcGrawGradedResult(),null);progress.textContent='0 of 0 Concepts completed';assert.equal(c.readMcGrawGradedResult(),null);progress.textContent='21 of 21 Concepts completed';
assert.equal(c.smartbookCompletionProof(),false,'a final scored question is not proof the assignment was completed');probe=null;assert.equal(c.smartbookCompletionProof(),true);heading.textContent='Complete the assignment';assert.equal(c.smartbookCompletionProof(),false);heading.textContent="Great work! You've completed this assignment.";back.disabled=true;assert.equal(c.smartbookCompletionProof(),false);back.disabled=false;
(async()=>{
 assert.equal(await c.finishSmartbookAssignment(6),false);assert.equal(calls.length,0);assert.equal(await c.finishSmartbookAssignment(7),true);assert.equal(calls[0].type,'canvasCourseSmartbookFinished');assert.equal(c.isAutomating,false);assert.match(notices[0],/confirmed/);
 const state={},updates=[];const scope={URL,Date,StudyBuild:{id:'build'},config:async()=>({platformMode:'auto'}),chrome:{runtime:{id:'ext'},storage:{session:{get:async key=>({[key]:state[key]}),set:async data=>Object.assign(state,structuredClone(data))}},tabs:{update:async(id,data)=>updates.push({id,...data})}}};
 vm.createContext(scope);for(const path of ['shared/config.js','shared/canvas-mcgraw-course.js','background/canvas-mcgraw-course.js'])vm.runInContext(fs.readFileSync(path,'utf8'),scope);
 const run={buildId:'build',tab:1,origin:'https://canvas.csuchico.edu',listUrl:'https://canvas.csuchico.edu/courses/1/assignments',phase:'running',index:0,items:[{title:'SmartBook CH11',url:'https://canvas.csuchico.edu/courses/1/assignments/2'}],issues:[],smartbook:true,smartbookReady:true,playerTab:3,coverTab:2,updated:Date.now()};
 const sender={id:'ext',frameId:0,tab:{id:3},url:'https://learning.mheducation.com/static/awd/index.html#/'};
 const call=(extra={},actor=sender)=>scope.canvasMcGrawCourse({type:'canvasCourseSmartbookFinished',confirmed:true,...extra},actor);
 for(const patch of [{playerTab:9},{smartbook:false},{smartbookReady:false},{phase:'done'},{tester:true}]){state.canvasMcGrawCourse={...run,...patch};assert.equal((await call()).received,false);}
 for(const actor of [{...sender,frameId:1},{...sender,tab:{id:8}},{...sender,url:'https://ezto.mheducation.com/ext/map/index.html'}]){state.canvasMcGrawCourse={...run};assert.equal((await call({},actor)).received,false);}
 state.canvasMcGrawCourse={...run};assert.equal((await call({confirmed:false})).received,false);assert.equal(updates.length,0);
 assert.equal((await call()).verified,true);assert.equal(state.canvasMcGrawCourse.phase,'returning');assert.equal(state.canvasMcGrawCourse.index,0,'list return and existing cleanup advance the queue, not the completion message');assert.equal(updates[0].id,1);assert.equal(updates[0].url,run.listUrl);assert.equal((await call()).received,false,'duplicate confirmation cannot advance twice');
 console.log('PASS SmartBook Complete Assignment: full progress, native completion proof, verified owned queue return and duplicate/foreign guards');
})().catch(error=>{console.error(error);process.exitCode=1;});
