'use strict';
const output=document.getElementById('results'),listeners=[],messages=[];let run=null,graded=0,saved=0,active=null,line=null,point=null,shift=0;
const fixtureMode=new URLSearchParams(location.search).get('mode')||'complete';
window.StudyMonitor={setCourse(){},setEditor(){},setRecovery(){},setReplacement(){},notice(){}};
const graphPlan=[{graph:1,answer:[{label:'New MS Curve',points:[{x:.2,y:1.5},{x:.2,y:5.5}]},{label:'New Equilibrium',points:[{x:.2,y:4}]}]},{graph:2,answer:[{scenario:1,label:'Aggregate Demand',direction:'left'}]}];
window.chrome={storage:{local:{get:async()=>({studyOnboarding:{version:1,acknowledged:true,completed:true}})},sync:{get:async()=>({platformMode:'auto',platformSettings:{mindtap:{pacingMode:'instant',pauseBeforeSubmit:true,includePictures:false}}})},onChanged:{addListener(){}}},runtime:{onMessage:{addListener:fn=>listeners.push(fn)},sendMessage:async message=>{
 messages.push(message);
 if(message.type==='studyDelay')return {waited:true};
 if(message.type==='mindtapRunStart')return run={running:true,runId:'local-mixed',phase:'answer',done:[]};
 if(message.type==='mindtapRunState')return run||{running:false};
 if(message.type==='mindtapRunStop'){run=null;return {received:true};}
 if(message.type==='mindtapQuestion'){setTimeout(()=>listeners.forEach(fn=>fn({type:'mindtapAnswer',id:message.id,response:JSON.stringify({requestId:message.id,snapshotHash:message.snapshotHash,answer:{f0:'decrease',f1:'supply of',f2:'selling bonds to',f3:'increase',f4:'decrease',f5:'decrease',graph:fixtureMode==='omit'?graphPlan.slice(0,1):graphPlan},explanation:'Local saved-question replay; no external AI request.'})},{},()=>{})),30);return {received:true};}
 return {received:false};
}}};
const money=document.getElementById('money-graph'),ad=document.getElementById('ad-graph');
const shape=(svg,tag,attrs)=>{const node=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [name,value] of Object.entries(attrs))node.setAttribute(name,value);svg.append(node);return node;};
const local=(svg,event)=>{const p=svg.createSVGPoint();p.x=event.clientX;p.y=event.clientY;return p.matrixTransform(svg.getScreenCTM().inverse());};
const triangle=(x,y)=>`M${x},${y-4}L${x+6},${y+4}L${x-6},${y+4}Z`;
const plus=(x,y)=>`M${x-6},${y-2}L${x-2},${y-2}L${x-2},${y-6}L${x+2},${y-6}L${x+2},${y-2}L${x+6},${y-2}L${x+6},${y+2}L${x+2},${y+2}L${x+2},${y+6}L${x-2},${y+6}L${x-2},${y+2}L${x-6},${y+2}Z`;
const middle=node=>{const r=node.getBBox();return {x:r.x+r.width/2,y:r.y+r.height/2};};
const bindHandle=node=>node.addEventListener('mousedown',event=>{event.preventDefault();active={kind:'endpoint',node};});
const drawLine=()=>{const [a,b]=line.ends.map(middle);line.path.setAttribute('d',`M${a.x},${a.y}L${b.x},${b.y}`);};
money.addEventListener('mousedown',event=>{const at=local(money,event);if(at.x<455.5||at.x>495.5)return;const kind=at.y>=55&&at.y<=85?'line':at.y>=125&&at.y<=155?'point':null;if(kind){event.preventDefault();active={kind};}});
ad.querySelector('[data-curve]').addEventListener('mousedown',event=>{event.preventDefault();active={kind:'curve',start:local(ad,event).y,shift};});
document.addEventListener('mousemove',event=>{if(active?.kind!=='curve')return;shift=active.shift+local(ad,event).y-active.start;ad.querySelector('[data-curve]').setAttribute('d',`M50,${50+shift}L370,${370+shift}`);ad.querySelector('[data-curve-label]').setAttribute('y',289+shift);});
document.addEventListener('mouseup',event=>{
 if(!active)return;const at=local(money,event);
 if(active.kind==='line'){
  const ends=[-40,40].map(dx=>shape(money,'path',{d:triangle(at.x+dx,at.y),fill:'#ffffff',stroke:'#000000'}));ends.forEach(bindHandle);line={ends,path:shape(money,'path',{d:'M0,0L0,0',stroke:'#8bd865','stroke-width':4,fill:'none','pointer-events':'none'})};drawLine();money.querySelector('[data-palette-line]').setAttribute('stroke','#999999');
 }else if(active.kind==='endpoint'){active.node.setAttribute('d',triangle(at.x,at.y));drawLine();}
 else if(active.kind==='point')point=shape(money,'path',{d:plus(at.x,at.y),fill:'#333333',stroke:'#000000'});
 else if(active.kind==='curve'&&fixtureMode==='revert'){for(const node of [...line.ends,line.path,point])node.remove();}
 active=null;
});
document.getElementById('grade').onclick=()=>graded++;
document.getElementById('save').onclick=()=>saved++;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(predicate){const start=Date.now();while(!predicate()){if(Date.now()-start>35000)throw Error('Timed out: '+document.getElementById('mindtap-assistant-panel')?.shadowRoot?.getElementById('status')?.textContent);await wait(25);}}
const check=(value,text)=>{if(!value)throw Error(text);output.textContent+='\nPASS '+text;};
document.getElementById('test').onclick=async()=>{
 try{
  output.textContent='Running saved mixed-graph question';const panel=()=>document.getElementById('mindtap-assistant-panel')?.shadowRoot;await until(panel);panel().getElementById('start').click();
  if(fixtureMode==='omit'){await until(()=>panel().getElementById('status').textContent.includes('every graph'));check(!line&&!point&&shift===0,'incomplete AI graph plan rejected before touching either graph');}
  else if(fixtureMode==='revert'){await until(()=>panel().getElementById('status').textContent.includes('Not every graph placement'));check([...document.querySelectorAll('select')].every(n=>n.value===''),'a reverted graph blocks all choice entry');}
  else{
   await until(()=>panel().getElementById('status').textContent.includes('Filled and paused'));
   const chart=StudyMindTapGraph.inspectMixed(document.getElementById('quiz-cip'),[money,ad],document.getElementById('quiz-cip').textContent);
   check(chart?.mode==='graph-set','full production reader represents BOTH graph control types');
   check(StudyMindTapGraph.toolRetained(chart.charts[0],StudyMindTapGraph.validateTools(graphPlan[0].answer,chart.charts[0],{allowPopulated:true})),'money-supply line and equilibrium point retain exact target coordinates');
   check(shift>0,'AD curve shifted left while the first graph stays placed');
   check([...document.querySelectorAll('select')].map(n=>n.value).join('|')==='decrease|supply of|selling bonds to|increase|decrease|decrease','all six ordinary choices are entered too');
   check(messages.find(m=>m.type==='mindtapQuestion')?.prompt.includes('Money Demand'),'request contains fixed background data for equilibrium calculation');
  }
  check(!messages.some(m=>m.type==='studyCapture'),'no picture capture needed');check(graded===0&&saved===0,'no grading, saving or submission');
  panel().getElementById('stop').click();await until(()=>!run);check(graded===0&&saved===0,'Stop leaves submission untouched');output.textContent+='\nALL CHECKS PASSED';
 }catch(error){output.textContent+='\nFAIL '+error.message;document.getElementById('mindtap-assistant-panel')?.shadowRoot?.getElementById('stop')?.click();}
};
