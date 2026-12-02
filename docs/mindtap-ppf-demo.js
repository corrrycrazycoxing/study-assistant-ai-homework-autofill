'use strict';
const listeners=[],messages=[],results=document.getElementById('results');let graded=0,run=null;
window.StudyMonitor={setCourse(){},setEditor(){},setRecovery(){},setReplacement(){},notice(){}};
window.chrome={storage:{local:{get:async()=>({studyOnboarding:{version:1,acknowledged:true,completed:true}})},sync:{get:async()=>({platformMode:'auto',platformSettings:{mindtap:{pacingMode:'normal',pauseBeforeSubmit:true,includePictures:false}}})},onChanged:{addListener(){}}},runtime:{onMessage:{addListener:fn=>listeners.push(fn)},sendMessage:async m=>{
 messages.push(m);
 if(m.type==='studyDelay')return {waited:true};
 if(m.type==='mindtapRunStart')return run={running:true,runId:'local-ppf',phase:'answer',done:[]};
 if(m.type==='mindtapRunState')return run||{running:false};
 if(m.type==='mindtapRunStop'){run=null;return {received:true};}
 if(m.type==='mindtapQuestion'){setTimeout(()=>listeners.forEach(fn=>fn({type:'mindtapAnswer',id:m.id,response:JSON.stringify({requestId:m.id,snapshotHash:m.snapshotHash,answer:{graph:[{label:'PPF',x:'unchanged',y:'increase'}]},explanation:'Local PPF pivot test.'})},{},()=>{})),30);return {received:true};}
 return {received:false};
}}};
const svg=document.querySelector('svg'),curve=document.getElementById('curve'),xh=document.getElementById('x-handle'),yh=document.getElementById('y-handle');let x=210,y=210,drag=null;
const redraw=()=>{curve.setAttribute('d',`M50,${y}C${50+(x-50)*.65},${y},${x},${370-(370-y)*.65},${x},370`);xh.setAttribute('cx',x);yh.setAttribute('cy',y);};
for(const [axis,handle]of [['x',xh],['y',yh]])handle.addEventListener('mousedown',event=>{const p=svg.createSVGPoint();p.x=event.clientX;p.y=event.clientY;const local=p.matrixTransform(svg.getScreenCTM().inverse());drag={axis,from:axis==='x'?local.x:local.y,start:axis==='x'?x:y};event.preventDefault();});
document.addEventListener('mousemove',event=>{if(!drag)return;const p=svg.createSVGPoint();p.x=event.clientX;p.y=event.clientY;const local=p.matrixTransform(svg.getScreenCTM().inverse()),next=Math.max(82,Math.min(338,drag.start+(drag.axis==='x'?local.x:local.y)-drag.from));if(drag.axis==='x')x=next;else y=next;redraw();});document.addEventListener('mouseup',()=>drag=null);
document.getElementById('grade').onclick=()=>graded++;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(read){const began=Date.now();while(!read()){if(Date.now()-began>20000)throw Error('Timed out: '+document.getElementById('mindtap-assistant-panel')?.shadowRoot?.getElementById('status')?.textContent);await delay(30);}}
function check(value,text){if(!value)throw Error(text);results.textContent+='\nPASS '+text;}
document.getElementById('test').onclick=async()=>{
 try{
  results.textContent='PPF checks';x=210;y=210;redraw();const panel=()=>document.getElementById('mindtap-assistant-panel')?.shadowRoot;await until(panel);
  panel().getElementById('start').click();await until(()=>panel().getElementById('status').textContent.includes('Filled and paused'));
  check(messages.some(m=>m.type==='mindtapQuestion'&&m.prompt.includes('independently draggable x and y axis intercepts')),'production question request contains the PPF plan contract');
  check(!messages.some(m=>m.type==='studyCapture'),'no screenshot requested');check(x===210&&y<210,'the y intercept changes while the x intercept stays fixed');
  const state=StudyMindTapGraph.inspectPpf(svg,document.querySelector('.q4-container-root').textContent);check(state?.populated,'production inspector reads the changed curve');check(graded===0,'paused before all grading');
  panel().getElementById('stop').click();await until(()=>!run);check(graded===0,'Stop leaves grading untouched');results.textContent+='\nALL CHECKS PASSED';
 }catch(error){results.textContent+='\nFAIL '+error.message;document.getElementById('mindtap-assistant-panel')?.shadowRoot?.getElementById('stop')?.click();}
};
