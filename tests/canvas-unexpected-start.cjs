const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('content-scripts/canvas-mcgraw-course.js','utf8');
async function canceledPreparation(){
 let release;const gate=new Promise(resolve=>release=resolve),messages=[],els=new Map();
 const c={AbortController,location:{href:'https://canvas.example.edu/'},run:null,startingCourse:false,startError:'',launchController:null,confirmCourseIntro:async()=>true,el:id=>{if(!els.has(id))els.set(id,{checked:false,value:id==='pace'?'human':'typical'});return els.get(id);},StudyCourseUI:{launchCountdown:async()=>true},updateLaunchStep(){},chrome:{storage:{sync:{get:async()=>({platformMode:'auto',pacingSettings:{}})}}},C:{hubUrl:()=>true},inventory:{refresh:()=>gate},inventoryData:null,discover:async()=>{},dueSelection:()=>({}),renderCourses(){},send:async m=>{messages.push(m);return {received:true};}};
 vm.createContext(c);vm.runInContext(source.slice(source.indexOf('  async function startCourse('),source.indexOf("  el('all-courses').onchange")),c);
 const task=c.startCourse();for(let i=0;i<10&&!c.launchController;i++)await new Promise(resolve=>setImmediate(resolve));if(!c.launchController)throw Error(JSON.stringify(await task));
 await new Promise(resolve=>setImmediate(resolve));assert.equal(c.launchController.signal.aborted,false);assert.equal(c.el('stop').hidden,false,'Cancel stays available after countdown during inventory preparation');c.launchController.abort();release({});const result=await task;
 assert.match(result.error,/canceled/);assert.equal(messages.length,0,'canceled preparation cannot eventually send canvasCourseStart');
}
async function stateRaces(){
 const storage={},updates=[];let hold=null;
 const clone=value=>value===undefined?undefined:structuredClone(value);
 const c={URL,Date,console,crypto:require('node:crypto').webcrypto,StudyBuild:{id:'test'},config:async()=>{if(hold){const promise=hold;hold=null;await promise;}return {platformMode:'auto'};},chrome:{runtime:{id:'ext'},storage:{session:{get:async key=>({[key]:clone(storage[key])}),set:async data=>{Object.assign(storage,clone(data));}}},tabs:{query:async()=>[],update:async(id,values)=>{updates.push({id,...values});},sendMessage:async()=>({received:true})}}};
 vm.createContext(c);vm.runInContext(fs.readFileSync('shared/config.js','utf8'),c);c.StudyConfig.detect=()=> 'canvas';for(const file of ['shared/canvas-mcgraw-course.js','background/canvas-mcgraw-course.js'])vm.runInContext(fs.readFileSync(file,'utf8'),c);
 const list='https://canvas.example.edu/courses/2/assignments',sender={id:'ext',frameId:0,documentId:'doc-1',url:list,tab:{id:11,windowId:1}};
 const begin=()=>c.canvasMcGrawCourse({type:'canvasCourseStart',items:[{title:'Chapter 10 Problems',url:list+'/3'}]},sender);
 await begin();let result=await c.canvasMcGrawCourse({type:'canvasCourseState'},sender);const time=result.run.updated;
 result=await c.canvasMcGrawCourse({type:'canvasCourseState'},sender);assert.equal(result.run.updated,time,'passive polling does not extend launch/timeout freshness');
 result=await c.canvasMcGrawCourse({type:'canvasCourseState'},{...sender,documentId:'manual-reload'});assert.equal(result.run.phase,'attention');assert.match(result.run.issues.at(-1).reason,/unexpected restart/);assert.equal((await c.canvasMcGrawCourse({type:'canvasCourseListReady'},{...sender,documentId:'manual-reload'})).open,undefined);
 await c.canvasMcGrawCourse({type:'canvasCourseStop'},sender);await begin();
 let release;hold=new Promise(resolve=>release=resolve);const stale=c.canvasMcGrawCourse({type:'canvasCourseListReady'},sender);await new Promise(resolve=>setImmediate(resolve));
 await c.canvasMcGrawCourse({type:'canvasCourseStop'},sender);release();await assert.rejects(stale,/stopped/);assert.equal(storage.canvasMcGrawCourse.phase,'done','a late queue callback cannot resurrect a stopped course');assert.equal(updates.length,0);
}
(async()=>{await canceledPreparation();await stateRaces();console.log('PASS Canvas no unexpected restart: preparation cancellation, stale callback after Stop, same-page reload pause and unchanged polling deadlines');})().catch(error=>{console.error(error);process.exitCode=1;});
