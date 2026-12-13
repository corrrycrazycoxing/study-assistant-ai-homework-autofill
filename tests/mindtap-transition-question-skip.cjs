const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('content-scripts/mindtap.js','utf8'),shell=fs.readFileSync('content-scripts/mindtap-course.js','utf8');
const code=source.slice(source.indexOf('  async function recoverTransitionError('),source.indexOf('  async function waitForResumeTarget('));
async function recover({enabled=true,course=true,reason='The next question loaded, but its graph control is not supported by Auto.',saved=true,fail=false}={}){
 const calls=[],c={courseRun:course,settings:{skipQuestionErrors:enabled},canSkipQuestionError:error=>!/disconnected|Stopped/.test(error.message),skipCourseQuestion:async message=>{calls.push(['skip',message]);if(fail)throw Error('Could not save this question issue');return saved;},stop:async message=>calls.push(['stop',message]),StudyMonitor:{notice:message=>calls.push(['notice',message])},chrome:{runtime:{sendMessage:async message=>{calls.push([message.type,message.reason]);return {received:true};}}}};
 vm.createContext(c);vm.runInContext(code,c);await c.recoverTransitionError(Error(reason),{runId:'owned'});return calls;
}
function review(message){
 const nodes=new Map(),node=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,textContent:''});return nodes.get(id);},c={state:null,assignmentPresentation:null,chrome:{runtime:{id:'extension',onMessage:{addListener:fn=>c.listener=fn}}},setExpanded(){},render(){},mount:()=>({getElementById:node}),ui:{getElementById:node},renderSkipped(){},showProgressReview(){if(c.state.canAllowProgress)node('veil').hidden=false;}};
 vm.createContext(c);vm.runInContext(shell.slice(shell.indexOf('  chrome.runtime.onMessage.addListener('),shell.indexOf('  const preferenceReady=')),c);
 let replied=false;c.listener({type:'mindtapCourseReview',index:0,total:4,...message},{id:'extension'},()=>replied=true);assert(replied);return {nodes,node,c};
}
(async()=>{
 const ok=await recover();assert.deepEqual(ok.map(c=>c[0]),['mindtapRunStop','skip'],'transition errors use the durable question skip path before opening assignment review');
 for(const options of [{enabled:false},{course:false},{reason:'AI tab disconnected'},{saved:false},{fail:true}]){
  const calls=await recover(options);assert(calls.some(c=>c[0]==='stop'));assert(calls.some(c=>c[0]==='notice'));
  assert.equal(calls.some(c=>c[0]==='mindtapCourseBlocked'),options.course!==false,'unskipped course errors remain paused for review');
  if(options.enabled===false||options.course===false||options.reason)assert(!calls.some(c=>c[0]==='skip'),'skip policy and connection/Stop guards remain in force');
 }
 const blocked=review({blocked:true,reason:'Unsupported graph'});assert(blocked.node('veil').hidden,'a question error must not cover Resume and Skip question with an assignment modal');assert.equal(blocked.node('reason').textContent,'Unsupported graph');assert.equal(blocked.c.state.phase,'review');
 assert.equal(review({done:true}).node('veil').hidden,false,'end-of-course review remains visible');
 assert.equal(review({canAllowProgress:true}).node('veil').hidden,false,'saved-work consent stays visible');
 assert.equal(review({blocked:false}).node('veil').hidden,true,'ordinary assignment review stays inline');
 assert(source.includes('catch(error){await recoverTransitionError(error,resumed);return;}'),'startup navigation recovery calls the tested handler');
 console.log('PASS next-page graph error skip policy, failed-save/connection guards and nonblocking question review with preserved completion/consent dialogs');
})().catch(error=>{console.error(error);process.exitCode=1;});
