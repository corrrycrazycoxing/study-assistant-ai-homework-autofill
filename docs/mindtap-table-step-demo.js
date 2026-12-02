'use strict';
window.StudyMonitor={setCourse:()=>{},setEditor:()=>{},setRecovery:()=>{},setReplacement:()=>{},notice:()=>{}};
const listeners=[],listener=(...args)=>listeners.forEach(fn=>fn(...args));
let run=null,step=1,stepGrades=0,nextSteps=0,finalGrades=0,prompts=[];
const host=document.getElementById('quiz'),results=document.getElementById('results');
const config={pauseBeforeSubmit:true,showExplanation:true,pacingMode:'normal'};
window.chrome={storage:{local:{get:async()=>({studyOnboarding:{version:1,acknowledged:true,completed:true}})},sync:{get:async()=>({platformMode:'auto',platformSettings:{mindtap:config}})},onChanged:{addListener:()=>{}}},runtime:{onMessage:{addListener:f=>listeners.push(f)},sendMessage:async m=>{
 if(m.type==='studyDelay'){if(m.ms>0)await new Promise(resolve=>setTimeout(resolve,m.ms));return {waited:true};}
 if(m.type==='mindtapRunStart')return run={running:true,runId:'table-step-test',count:0,done:[],phase:'answer'};
 if(m.type==='mindtapRunState')return run||{running:false};
 if(m.type==='mindtapRunUpdate'){Object.assign(run,m);return {received:true};}
 if(m.type==='mindtapRunStop'){run=null;return {received:true};}
 if(m.type==='mindtapCancel')return {received:true};
 if(m.type!=='mindtapQuestion')return {received:false};
 prompts.push(m.prompt);
 const values=step===1?['400','400','100','800','800','100','1600','800','200']:['100'];
 const response=JSON.stringify({requestId:m.id,snapshotHash:m.snapshotHash,answer:Object.fromEntries(values.map((v,i)=>['f'+i,v])),explanation:'Local numeric table check.'});
 setTimeout(()=>listener({type:'mindtapAnswer',id:m.id,response},{},()=>{}),50);return {received:true};
}}};
function render(){
 const data='<div class="q4-setup"><p>Using 2023 as the base year, compute the requested values.</p><table class="q4-dataGridTable"><thead><tr><th rowspan="3">Year</th><th colspan="2">Milk</th><th colspan="2">Honey</th></tr><tr><th>Price</th><th>Quantity</th><th>Price</th><th>Quantity</th></tr><tr><th>Dollars</th><th>Quarts</th><th>Dollars</th><th>Quarts</th></tr></thead><tbody>'+[[2023,1,200,2,100],[2024,1,400,2,200],[2025,2,400,4,200]].map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 const table='<table class="q4-dataGridTable"><thead><tr><th rowspan="2">Year</th><th>Nominal GDP</th><th>Real GDP</th><th rowspan="2">GDP Deflator</th></tr><tr><th>Dollars</th><th>Dollars</th></tr></thead><tbody>'+[2023,2024,2025].map(year=>'<tr><td>'+year+'</td>'+Array(3).fill('<td><input class="q4-numericEntry" aria-label="enter numbers only"></td>').join('')+'</tr>').join('')+'</tbody></table>';
 host.innerHTML='<section class="q4-problem" id="quiz-cip"><h2 class="q4-problem-title">Practice table</h2><div class="q4-container-root"><p>STEP: '+step+' of 2</p>'+data+'<div class="q4-part"><div class="q4-task">'+(step===1?table:'<p>Compute the percentage change in nominal GDP from 2023 to 2024.</p><input class="q4-numericEntry" aria-label="Percentage change">')+'</div></div></div>'+(step===1?'<button class="msp-navigation-button">Grade Step 1</button>':'')+'<button class="final-grade">Grade It Now</button><button>Save &amp; Continue</button></section>';
 host.querySelectorAll('input.q4-numericEntry').forEach(input=>input.addEventListener('blur',()=>{if(input.value)input.value=Number(input.value.replace(/,/g,'')).toLocaleString('en-US');}));
 host.querySelector('.msp-navigation-button')?.addEventListener('click',event=>{
  stepGrades++;host.querySelectorAll('input').forEach(input=>input.readOnly=true);
  const score=document.createElement('div');score.className='q4-task-scoring';score.textContent='Points: 1 / 1';host.querySelector('.q4-task').append(score);
  const next=document.createElement('button');next.className='msp-navigation-button';next.textContent='Next Step >';event.currentTarget.replaceWith(next);
  next.onclick=()=>{nextSteps++;step=2;render();};
 });
 host.querySelector('.final-grade').onclick=()=>finalGrades++;
}
const panel=()=>document.getElementById('mindtap-assistant-panel')?.shadowRoot;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(read){const start=Date.now();while(!read()){if(Date.now()-start>120000)throw Error('Timeout: '+panel()?.getElementById('status').textContent);await delay(40);}}
function check(ok,label){if(!ok)throw Error(label);results.textContent+='\nPASS '+label;}
document.getElementById('test').onclick=async()=>{
 try{
 results.textContent='Table and step checks';step=1;stepGrades=nextSteps=finalGrades=0;prompts=[];render();await until(()=>panel());panel().getElementById('start').click();
 await until(()=>panel().getElementById('status').textContent.includes('Filled and paused'));
 check(prompts[0].includes('"text":"200"')&&prompts[0].includes('"text":"2025"'),'table numeric data reaches the chatbot without privacy-redaction loss');
 check(prompts[0].includes('2023 · Nominal GDP')&&prompts[0].includes('2025 · GDP Deflator'),'each answer cell has its row and column labels');
 check([...host.querySelectorAll('input')].map(e=>e.value).join(',')==='400,400,100,800,800,100,1,600,800,200','all nine numeric cells retain their own answers');
 panel().getElementById('resume').click();await until(()=>prompts.length===2&&panel().getElementById('status').textContent.includes('Filled and paused'));
 check(stepGrades===1&&nextSteps===1&&finalGrades===0,'native Grade Step result is confirmed before clicking Next Step once');
 check(host.querySelector('input').value==='100','next step is independently requested and filled');
 panel().getElementById('stop').click();await until(()=>!run);check(finalGrades===0,'Stop before final grading is honored');results.textContent+='\nALL CHECKS PASSED';
 }catch(e){results.textContent+='\nFAIL '+e.message;panel()?.getElementById('stop').click();}
};
render();
