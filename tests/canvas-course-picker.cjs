const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class Element{constructor(tag='div'){this.tagName=tag;this.children=[];this.checked=false;this.disabled=false;this.value='';}append(...nodes){this.children.push(...nodes);}replaceChildren(...nodes){this.children=nodes;}querySelectorAll(){return this.children.flatMap(row=>row.children.filter(e=>e.tagName==='input'));}}
const elements=new Map(),el=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
const courses=[{title:'ACCT 201',url:'https://canvas.test/courses/1'},{title:'MATH 108 - 01',url:'https://canvas.test/courses/2'}];
const source=fs.readFileSync('sidepanel/panel.js','utf8'),picker=source.slice(source.indexOf("let coursePickerKey="),source.indexOf('let courseLease=')),allHandler=source.slice(source.indexOf("$('canvas-course-all').onchange="),source.indexOf("$('canvas-course-load').onclick="));
const context={$:el,document:{createElement:tag=>new Element(tag),createTextNode:text=>text},snapshot:{canvasCourse:{tab:5,hub:true,courses,selected:[]}},busy:false};vm.createContext(context);vm.runInContext(fs.readFileSync('shared/course-ui.js','utf8'),context);vm.runInContext(picker+source.slice(source.indexOf('function renderSavedIssueRetry('),source.indexOf('function render(s)'))+allHandler,context);
vm.runInContext("inventoryCourseData={issueBank:{saved:{title:'Reading'}}}",context);
context.renderCoursePicker(context.snapshot.canvasCourse);assert.equal(el('canvas-course-retry-saved').hidden,false);assert.equal(el('canvas-course-retry-saved').disabled,true);assert.equal(el('canvas-course-start').disabled,true);assert.equal(el('canvas-course-list').children.length,2);
const boxes=el('canvas-course-list').querySelectorAll('input');boxes[0].checked=true;boxes[0].onchange();assert.equal(el('canvas-course-start').disabled,false);assert.equal(el('canvas-course-retry-saved').disabled,false);assert(el('canvas-course-all').indeterminate);
context.renderCoursePicker(context.snapshot.canvasCourse);assert(boxes[0].checked,'snapshot polling preserves unsent checkbox changes');assert.equal(vm.runInContext('coursePicks.size',context),1);
el('canvas-course-all').checked=true;el('canvas-course-all').onchange();assert(boxes.every(b=>b.checked));assert.equal(vm.runInContext('coursePicks.size',context),2);assert.equal(el('canvas-course-all').indeterminate,false);
el('canvas-course-all').checked=false;el('canvas-course-all').onchange();assert.equal(el('canvas-course-start').disabled,true);assert(boxes.every(b=>!b.checked));
context.snapshot.canvasCourse={tab:6,hub:true,courses,selected:[courses[1].url]};context.renderCoursePicker(context.snapshot.canvasCourse);assert.equal(el('canvas-course-list').children[1].children[0].checked,true,'a new tab restores its own saved selection');
context.inventoryFixture={catalog:{courses},policies:{[courses[0].url]:{enabled:true},[courses[1].url]:{enabled:false}},selected:[courses[1].url],issueBank:{saved:{title:'Reading'}}};
vm.runInContext("inventoryCourseData=inventoryFixture; coursePicks.clear()",context);
context.renderCoursePicker(context.snapshot.canvasCourse);
assert.equal(el('canvas-course-picker').hidden,true);
assert.equal(el('canvas-course-start').disabled,false,'inventory selections enable Start even when fallback picker has no picks');
assert.equal(el('canvas-course-retry-saved').disabled,false);
assert.deepEqual(Array.from(context.selectedCanvasCourses(context.snapshot.canvasCourse),item=>item.url),[courses[0].url],'explicit inventory enable and disable override stale selection storage');
context.inventoryFixture.policies[courses[0].url].enabled=false;
context.renderCoursePicker(context.snapshot.canvasCourse);
assert.equal(el('canvas-course-start').disabled,true,'disabling all courses in inventory disables Start');
context.renderCoursePicker({hub:false});assert.equal(el('canvas-course-picker').hidden,true);
console.log('PASS side-panel individual/select-all checkboxes, disabled empty selection, partial state, polling stability and saved tab selection');
const page=fs.readFileSync('content-scripts/canvas-mcgraw-course.js','utf8');
const startCode=page.slice(page.indexOf("  let startError=''"),page.indexOf("  el('all-courses').onchange="));
(async()=>{
 const sent=[];let finishCountdown;
 const origin='https://canvas.test';
 const enabled={title:'Enabled',url:origin+'/courses/1'},disabled={title:'Disabled',url:origin+'/courses/2'};
 const inventoryData={catalog:{courses:[enabled,disabled]},policies:{[enabled.url]:{enabled:true},[disabled.url]:{enabled:false}},selected:[disabled.url]};
 const target={run:null,
  URL,AbortController,location:{href:origin+'/dashboard'},el,inventoryData,inventory:{refresh:async()=>inventoryData},
  discovered:[enabled,disabled],selected:new Set(),leases:new Set(),startingCourse:false,
  confirmCourseIntro:async()=>true,discover:async()=>{},render:()=>{},renderCourses:()=>{},refresh:async()=>{},
  saveSelection:async()=>{throw Error('The legacy picker must not overwrite inventory selections');},
  chrome:{storage:{sync:{get:async()=>({}),set:async()=>{}}}},
  send:async (type,options)=>{sent.push({type,options});return {received:true,run:{phase:'scanning'}};}
 };
 vm.createContext(target);
 for(const file of ['shared/course-ui.js','shared/canvas-mcgraw-course.js'])vm.runInContext(fs.readFileSync(file,'utf8'),target);
 target.C=target.StudyCanvasMcGrawCourse;target.dueSelection=()=>target.C.datePolicy({skipPastDue:el('skip-past-due').checked,onlyPastDue:el('only-past-due').checked});
 vm.runInContext(startCode,target);
 target.StudyCourseUI.launchCountdown=signal=>new Promise(resolve=>{
  finishCountdown=resolve;
  signal.addEventListener('abort',()=>resolve(false),{once:true});
 });
 const waitForCountdown=async()=>{
  for(let i=0;i<20&&!finishCountdown;i++)await Promise.resolve();
  assert(finishCountdown,'the actual page Start handler reached the countdown');
 };
 const cancelled=target.startCourse();
 await waitForCountdown();
 assert.equal(sent.length,0,'no launch is sent before the countdown finishes');
 assert.equal((await target.startCourse()).received,false,'a second start cannot reset the countdown');
 vm.runInContext('launchController.abort()',target);
 assert.equal((await cancelled).canceled,true);
 assert.equal(sent.length,0,'a canceled countdown sends no launch');
 finishCountdown=null;
 const starting=target.startCourse();
 await waitForCountdown();
 assert.equal(sent.length,0);
 finishCountdown(true);
 const started=await starting;
 assert.equal(started.received,true,started.error);
 assert.equal(target.startingCourse,false);
 assert.deepEqual(Array.from(sent[0].options.courses,course=>course.url),[enabled.url]);
 console.log('PASS actual Canvas dashboard Start handler uses enabled inventory courses when legacy selection is empty');
})().catch(error=>{console.error(error);process.exitCode=1;});
