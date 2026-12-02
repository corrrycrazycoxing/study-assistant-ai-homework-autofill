'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('content-scripts/mindtap.js','utf8');
let buttons=[];
const scope={document:{querySelectorAll:()=>buttons},usable:e=>!e.disabled&&!e.hidden,clean:v=>String(v).trim()};vm.createContext(scope);
vm.runInContext(source.slice(source.indexOf('  function stepControl('),source.indexOf('  function calculatorSources(')),scope);
const step={textContent:'Grade Step 1'},nextButton={textContent:'Next Step >'};buttons=[step,nextButton];assert.equal(scope.stepControl(),step);assert.equal(scope.nextStepControl(),nextButton);
buttons=[{textContent:'Submit Assignment'},{textContent:'Next Question'},{textContent:'Next Step >',disabled:true}];assert.equal(scope.nextStepControl(),null);
buttons=[step,{textContent:'Grade Step 2'}];assert.throws(()=>scope.stepControl(),/Multiple step/);
buttons=[nextButton,{textContent:'Next Step ›'}];assert.throws(()=>scope.nextStepControl(),/Multiple Next Step/);
function setup({stopAt=0,staleAt=0,transition=true,direct=false,score='1 / 1',negative=false,recover=false}={}){
 const clicks=[],updates=[];
 const make=(key,blanks=[])=>({key,title:'Practice problem',unansweredFields:blanks,querySelectorAll:()=>[{textContent:score}]});
 const first=make('step1'),graded=make('step1-result'),next=make('step2',[{}]);for(const item of [first,graded,next])item.root=item;
 let phase=recover?'result':'blank',current=recover?graded:first;
 const grade={click:()=>{clicks.push('grade-step');phase=direct?'next':'result';current=direct?next:graded;}};
 const nextControl={click:()=>{clicks.push('next-step');if(transition){phase='next';current=next;}}};
 const context={running:true,generation:1,visible:()=>true,clean:v=>String(v).trim(),stepControl:()=>phase==='blank'?grade:null,nextStepControl:()=>phase==='result'?nextControl:null,snapshot:()=>current,questionRoots:()=>[current],editable:()=>true,pending:{},answer:{f0:'1'},correction:null,retryCount:0,count:0,done:new Set(),say:()=>{},gradingResult:()=>({kind:negative?'incorrect':'correct'}),
 update:async phase=>{updates.push(phase);if(updates.length===stopAt)context.running=false;if(updates.length===staleAt)current=next;},waitFor:async fn=>{const result=fn();if(!result)throw Error('Step did not advance');return result;},action:()=>{throw Error('Must not final-grade or leave the problem');},finishGrading:()=>{throw Error('Must not final-grade');}};
 vm.createContext(context);vm.runInContext(source.slice(source.indexOf('  function stepCorrect('),source.indexOf('  async function waitForResumeTarget(')),context);
 return {context,first,graded,clicks,updates};
}
(async()=>{
 let run=setup();assert.equal(await run.context.advance(run.first,1),true);assert.deepEqual(run.clicks,['grade-step','next-step']);assert.deepEqual(run.updates,['advance','advance','answer']);assert.equal(run.context.count,0,'steps are not counted as completed problems');assert.equal(run.context.pending,null);
 run=setup({direct:true});assert(await run.context.advance(run.first,1));assert.deepEqual(run.clicks,['grade-step'],'players that open the next step directly remain supported');
 run=setup({recover:true});assert(await run.context.continueStep(run.graded,1));assert.deepEqual(run.clicks,['next-step'],'already graded steps resume without regrading or asking AI again');
 for(const stopAt of [1,2]){run=setup({stopAt});await assert.rejects(run.context.advance(run.first,1),/Stopped/);assert.deepEqual(run.clicks,stopAt===1?[]:['grade-step']);}
 for(const staleAt of [1,2]){run=setup({staleAt});await assert.rejects(run.context.advance(run.first,1),/step changed/);assert.deepEqual(run.clicks,staleAt===1?[]:['grade-step']);}
 for(const options of [{score:'0 / 1'},{score:'1 / 1',negative:true},{score:'no score'}]){run=setup(options);await assert.rejects(run.context.advance(run.first,1),/not confirmed/);assert.deepEqual(run.clicks,['grade-step'],'unknown/incorrect step results cannot be bypassed');}
 run=setup({transition:false});await assert.rejects(run.context.advance(run.first,1),/did not advance/);assert.deepEqual(run.clicks,['grade-step','next-step'],'a stuck Next Step is clicked once, never repeatedly');
 console.log('PASS MindTap Grade Step -> confirmed result -> Next Step, interrupted recovery, ambiguity, Stop/stale/incorrect guards and no final grading');
})().catch(e=>{console.error(e);process.exitCode=1;});
