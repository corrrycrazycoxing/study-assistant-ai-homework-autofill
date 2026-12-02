'use strict';
const listeners=[],messages=[],results=document.getElementById('results');let graded=0,run=null;
const plan=[{label:'PPF',points:[{x:0,y:40},{x:20,y:30},{x:30,y:20},{x:40,y:0}]},{label:'A',points:[{x:0,y:40}]},{label:'B',points:[{x:40,y:0}]},{label:'C',points:[{x:20,y:20}]},{label:'D',points:[{x:15,y:20}]}];
window.StudyMonitor={setCourse(){},setEditor(){},setRecovery(){},setReplacement(){},notice(){}};
window.chrome={storage:{local:{get:async()=>({studyOnboarding:{version:1,acknowledged:true,completed:true}})},sync:{get:async()=>({platformMode:'auto',platformSettings:{mindtap:{pacingMode:'normal',pauseBeforeSubmit:true,includePictures:false}}})},onChanged:{addListener(){}}},runtime:{onMessage:{addListener:fn=>listeners.push(fn)},sendMessage:async m=>{
 messages.push(m);
 if(m.type==='studyDelay')return {waited:true};
 if(m.type==='mindtapRunStart')return run={running:true,runId:'local-point-tools',phase:'answer',done:[]};
 if(m.type==='mindtapRunState')return run||{running:false};
 if(m.type==='mindtapRunStop'){run=null;return {received:true};}
 if(m.type==='mindtapQuestion'){setTimeout(()=>listeners.forEach(fn=>fn({type:'mindtapAnswer',id:m.id,response:JSON.stringify({requestId:m.id,snapshotHash:m.snapshotHash,answer:{graph:plan},explanation:'Local mixed plot test with canned coordinates.'})},{},()=>{})),30);return {received:true};}
 return {received:false};
}}};
const svg=document.querySelector('svg'),prompt=document.querySelector('.q4-container-root').textContent;let drag=null,scrolled=false;
const scrollTest=new URLSearchParams(location.search).has('scroll');if(scrollTest){document.body.style.paddingTop='900px';document.body.style.paddingBottom='900px';}
const palette=()=>StudyMindTapGraph.inspectTools(svg,prompt);
svg.addEventListener('mousedown',event=>{
 const p=svg.createSVGPoint();p.x=event.clientX;p.y=event.clientY;const at=p.matrixTransform(svg.getScreenCTM().inverse());
 const tool=palette()?.series.find(s=>{const b=s.marker.getBBox();return Math.hypot(b.x+b.width/2-at.x,b.y+b.height/2-at.y)<8;});
 if(!tool)return;const marker=tool.marker.cloneNode(true);marker.removeAttribute('id');marker.dataset.placed='true';marker.style.pointerEvents='none';svg.append(marker);const b=marker.getBBox();drag={tool,marker,x:b.x+b.width/2,y:b.y+b.height/2};event.preventDefault();if(scrollTest&&!scrolled){scrolled=true;window.scrollBy({top:60,behavior:'instant'});}
});
document.addEventListener('mousemove',event=>{if(!drag)return;const p=svg.createSVGPoint();p.x=event.clientX;p.y=event.clientY;const at=p.matrixTransform(svg.getScreenCTM().inverse());drag.marker.setAttribute('transform',`translate(${at.x-drag.x},${at.y-drag.y})`);});
document.addEventListener('mouseup',()=>{if(drag?.tool.kind==='point')drag.tool.marker.setAttribute('fill','#999999');drag=null;});
document.getElementById('grade').onclick=()=>graded++;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(read){const began=Date.now();while(!read()){if(Date.now()-began>25000)throw Error('Timed out: '+document.getElementById('mindtap-assistant-panel')?.shadowRoot?.getElementById('status')?.textContent);await delay(30);}}
function check(value,text){if(!value)throw Error(text);results.textContent+='\nPASS '+text;}
document.getElementById('test').onclick=async()=>{
 try{
  results.textContent='Mixed point checks';const panel=()=>document.getElementById('mindtap-assistant-panel')?.shadowRoot;await until(panel);
  panel().getElementById('start').click();await until(()=>panel().getElementById('status').textContent.includes('Filled and paused'));
  const request=messages.find(m=>m.type==='mindtapQuestion');check(request?.prompt.includes('"label":"D","kind":"point"'),'production reader includes all five tools');
  check(request.prompt.includes('exactly one coordinate pair'),'production AI contract distinguishes standalone markers');
  check(!messages.some(m=>m.type==='studyCapture'),'readable graph needs no screenshot');check(StudyMindTapGraph.toolRetained(palette(),plan),'all four curve points and four individual markers retained');check(graded===0,'paused before grading');if(scrollTest)check(scrolled,'native-style scroll happened after pickup');
  panel().getElementById('stop').click();await until(()=>!run);check(graded===0,'Stop leaves grading untouched');results.textContent+='\nALL CHECKS PASSED';
 }catch(error){results.textContent+='\nFAIL '+error.message;document.getElementById('mindtap-assistant-panel')?.shadowRoot?.getElementById('stop')?.click();}
};
