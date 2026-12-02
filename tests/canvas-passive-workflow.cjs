const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(process.env.WORKFLOW_SOURCE||'background/canvas-workflows.js','utf8');
function fixture({phase='native',native='missing',owner='/dashboard',age=0}={}){
 const origin='https://canvas.csuchico.edu',course=origin+'/courses/51403',updates=[],writes=[],removed=[],events={};
 const run={id:'old-workflow',origin,phase,platform:'mindtap',tab:2,title:'Econ',courseUrl:course,fingerprint:'fp',index:0,steps:[{operation:'open_course',link:{url:course}}],updated:Date.now()-age,started:Date.now()-age,parent:{tab:1,index:0,token:'owned'},ownedTabs:[2],nativeStarted:true};
 const session={canvasExperimentalRun:run,canvasMcGrawCourse:{tab:1,origin,phase:'workflow',index:0,workflowToken:'owned',workflowFingerprint:'fp',items:[{title:'Econ'}],issues:[]}};
 if(native!=='missing')session.mindtapCourse={tab:2,phase:native,index:1,time:Date.now(),assignments:[{title:'Homework'}]};
 const tabs=new Map([[1,{id:1,url:origin+owner}],[2,{id:2,url:'https://ng.cengage.com/static/nb/ui/evo/index.html'}]]);
 const c={URL,Date,config:async()=>({}),StudyConfig:{detect:url=>url.includes('ng.cengage.com')?'mindtap':'canvas',courseAllowed:()=>true},chrome:{storage:{session:{get:async()=>structuredClone(session),set:async values=>{writes.push(values);Object.assign(session,structuredClone(values));}},local:{get:async()=>({}),set:async()=>{}},onChanged:{addListener:fn=>events.storage=fn}},tabs:{get:async id=>{if(!tabs.has(id))throw Error('Closed tab');return tabs.get(id);},update:async(id,data)=>{updates.push({id,...data});Object.assign(tabs.get(id),data);},remove:async id=>removed.push(id),sendMessage:async()=>({received:true}),onUpdated:{addListener:fn=>events.updated=fn},onCreated:{addListener(){}},onRemoved:{addListener(){}}},scripting:{executeScript:async()=>{throw Error('Must not attach navigation outside the workflow course');}}}};
 vm.createContext(c);vm.runInContext(source,c);
 return {c,origin,course,session,updates,writes,removed,tabs,events,flush:async()=>{for(let i=0;i<15;i++)await new Promise(setImmediate);}};
}
(async()=>{
 for(const native of ['missing','done','attention']){
  const f=fixture({native});const result=await f.c.StudyCanvasWorkflows.snapshot(f.origin);
  assert.equal(f.updates.length,0,'inventory reads must not redirect Dashboard to Econ when a saved publisher run is '+native);
  assert.equal(f.writes.length,0,'status reads must not finish parent queues');assert.equal(f.removed.length,0);assert.equal(result.phase,native==='missing'?'stopped':native);
 }
 const expired=fixture({phase:'navigation',age:60000});assert.equal((await expired.c.StudyCanvasWorkflows.snapshot(expired.origin)).phase,'attention');assert.equal(expired.updates.length,0);assert.equal(expired.writes.length,0,'viewing an expired route must not trigger pause/save/return navigation');
 const changed=fixture({native:'done'});changed.events.storage({mindtapCourse:{oldValue:{tab:2,phase:'running'},newValue:changed.session.mindtapCourse}},'session');await changed.flush();assert.equal(changed.session.canvasMcGrawCourse.phase,'attention');assert.equal(changed.updates.length,0,'genuine late completion must preserve a Dashboard the user opened');assert(changed.session.canvasMcGrawCourse.publisherReports.length);
 const finished=fixture({native:'done',owner:'/courses/51403/modules'});finished.events.storage({mindtapCourse:{oldValue:{tab:2,phase:'running'},newValue:finished.session.mindtapCourse}},'session');await finished.flush();assert.equal(finished.session.canvasMcGrawCourse.phase,'returning');assert.equal(finished.updates[0].url,finished.course,'real completion may return from the still-owned course');assert(finished.removed.includes(2));
 const stopped=fixture();await stopped.c.StudyCanvasWorkflows.stopAll();assert.equal(stopped.session.canvasMcGrawCourse.phase,'done');assert.equal(stopped.updates.length,0,'Stop cannot navigate the user to Econ');
 const left=fixture({phase:'navigation'});left.session.canvasExperimentalRun.tab=1;left.events.updated(1,{status:'complete'});await left.flush();assert.equal(left.session.canvasExperimentalRun.phase,'attention');assert.equal(left.updates.length,0,'reopening Dashboard cannot reinject an old course navigation plan');
 console.log('PASS passive workflow snapshots, expired/missing publisher state, Dashboard ownership, Stop, late completion and legitimate course return');
})().catch(error=>{console.error(error);process.exitCode=1;});
