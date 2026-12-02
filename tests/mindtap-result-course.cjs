const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('content-scripts/mindtap.js','utf8');
const questionReady=source.slice(source.indexOf('  function questionReady(){'),source.indexOf('  function textOf('));
let result='',editable=false,nativeContinue=false,roots=[];
const ready={questionRoots:()=>roots,editable:()=>editable,gradingResult:()=>({kind:result}),action:()=>nativeContinue};vm.createContext(ready);vm.runInContext(questionReady,ready);
assert(!ready.questionReady());roots=[{}];assert(!ready.questionReady());editable=true;assert(ready.questionReady());editable=false;nativeContinue=true;assert(!ready.questionReady(),'a button alone does not prove loaded grading');result='correct';assert(ready.questionReady(),'correct native result with Continue is ready');result='incorrect';assert(ready.questionReady(),'incorrect results reach normal review handling instead of loading forever');
const start=source.slice(source.indexOf('  async function start(resumed=null){'),source.indexOf('  async function beginCourse(){'));
async function gradedStart(kind,courseRun=true){
 const calls=[];const root={};const c={nextStepControl:()=>null,Set,Error,running:false,starting:false,ready:Promise.resolve(),settings:{pacingMode:'normal'},pending:null,answer:null,generation:0,courseRun,questionRoots:()=>[root],editable:()=>false,gradingResult:()=>({kind}),action:()=>({}),snapshot:()=>({key:'graded-key',title:'Question 1'}),choose:()=>null,ui:{getElementById:()=>({})},say:()=>{},advance:async(snap,mine,options)=>{calls.push({snap,mine,options});c.running=false;return true;},stop:async message=>{calls.push({stop:message});c.running=false;},chrome:{runtime:{sendMessage:async message=>{calls.push(message);return message.type==='mindtapRunStart'?{running:true,runId:'owned',done:[]}:{};}}}};
 vm.createContext(c);vm.runInContext(start,c);await c.start();return {calls,c};
}
function view(state,outline=false,presentation=null){
 const nodes=Object.fromEntries(['setup','course-progress','go','stop','continue'].map(id=>[id,{}])),card={hidden:true},host={hidden:true,style:{}};
 const c={state,host,courseRetired:false,courseContextAlive:()=>true,retireCourseUI(){},assignmentPresentation:presentation,Date,ui:{querySelector:()=>card},document:{body:{}},paceControls:{attachControls(){},hideControls(){}},StudyMindTapCourse:{hasActiveAssignment:()=>!outline,hasOutline:()=>outline},mount:()=>({getElementById:id=>nodes[id]}),status:()=>{}};
 const uiSource=fs.readFileSync('content-scripts/mindtap-course.js','utf8');vm.createContext(c);vm.runInContext(uiSource.slice(uiSource.indexOf('  function syncVisibility(){'),uiSource.indexOf('  const wait=')),c);c.render();return {c,nodes,card};
}
(async()=>{
 const correct=await gradedStart('correct');const advance=correct.calls.find(call=>call.options);assert.equal(advance.options.alreadyGraded,true);assert.equal(advance.snap.key,'graded-key');assert(!correct.calls.some(call=>call.type==='mindtapQuestion'),'a completed correct result never requests another answer');
 const soloResult=await gradedStart('correct',false);assert(soloResult.calls.some(call=>call.options?.alreadyGraded),'standalone practice Start also resumes an already-correct native result');
 const unknown=await gradedStart('');assert(!unknown.calls.some(call=>call.options),'unconfirmed results cannot auto-continue');assert(unknown.calls.some(call=>call.type==='mindtapCourseBlocked'),'blocked current work remains a course review instead of silently ending the queue');
 for(const phase of ['opening','running','review','submitting']){const active=view({phase,index:1,total:3});assert.equal(active.c.host.hidden,false);assert.equal(active.card.hidden,false);assert.equal(active.nodes.setup.hidden,true);assert.equal(active.nodes.stop.hidden,false);assert.equal(active.nodes['course-progress'].max,3);assert.equal(active.nodes['course-progress'].value,1);assert.equal(active.c.host.style.right,'18px');}
 const owned=view({phase:'running',index:0,total:2},false,{until:Date.now()+6000,done:0,total:2});assert.equal(owned.card.hidden,true,'a confirmed unified assignment panel replaces the outer course card');
 const stale=view({phase:'running',index:1,total:2},false,{until:Date.now()+6000,done:0,total:2});assert.equal(stale.card.hidden,false,'an old assignment presentation cannot hide the loading/Stop fallback for the next assignment');
 const expired=view({phase:'running',index:0,total:2},false,{until:Date.now()-1,done:0,total:2});assert.equal(expired.card.hidden,false,'lost iframe heartbeat restores course Stop');
 const solo=view(null);assert.equal(solo.c.host.hidden,true,'a solo assignment does not show a false Course Mode indicator');const outline=view(null,true);assert.equal(outline.card.hidden,false);assert.equal(outline.nodes.setup.hidden,false);
 const html=fs.readFileSync('content-scripts/mindtap-course.js','utf8');assert(html.indexOf('id="stop"')<html.indexOf('id="body"'),'Stop remains visible when options collapse');assert(html.indexOf('id="course-progress"')<html.indexOf('id="body"'),'progress remains visible when options collapse');
 console.log('PASS MindTap graded-result readiness, correct-only native continuation, blocked review, active course card, progress and collapsed Stop');
})().catch(error=>{console.error(error);process.exitCode=1;});
