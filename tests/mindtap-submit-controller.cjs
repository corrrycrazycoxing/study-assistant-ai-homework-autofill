const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('content-scripts/mindtap.js','utf8');
const code=source.slice(source.indexOf('  function courseCompletionEvidence(){'),source.indexOf('  async function beginCourse(){'));
function fixture(){
 let enabled=false,open=false,submitted=false,initialClicks=0,finalClicks=0,view=null;
 let state={received:true,phase:'review',title:'Practice',index:0,total:2,attempted:false};
 const messages=[],statuses=[],score={innerText:'Q1 Attempt 1 score is 1 Attempt 2 not started 1 / 1',querySelectorAll:()=>[]};
 const receipt={visible:false,textContent:'Your assignment has been submitted.'};
 const confirmButton={textContent:'Yes, submit assignment',click(){finalClicks++;receipt.visible=true;}};
 const dialog={visible:true,querySelectorAll:()=>[confirmButton]},content={visible:true,closest:()=>dialog};
 const submitButton={textContent:"I'm Done, Submit Assignment Now",click(){initialClicks++;open=true;}};
 const context={Date,Set,clean:s=>String(s||'').replace(/\s+/g,' ').trim(),assignmentOverview:()=>true,assignmentItems:()=>[{}],visible:e=>!!e&&e.visible!==false,usable:()=>true,settings:{autoSubmitAssignments:false},setInterval:()=>1,clearInterval:()=>{},say:s=>statuses.push(s),stop:async()=>{},StudyMonitor:{setCourse(value,onStop,onContinue){view={value,onStop,onContinue};}},
 document:{getElementById:id=>id==='dialogSubmitGrading'&&open?content:null,querySelectorAll:selector=>selector.startsWith('#tblQuestions')?[{getAttribute:n=>n==='onclick'?'onClickProblemSetItem()':'',closest:()=>score}]:selector==='#asstSubmittedLbl,#sfgSubmissionLbl'?[receipt]:[submitButton]},
 chrome:{storage:{sync:{get:async()=>({autoSubmitAssignments:enabled})}},runtime:{sendMessage:async m=>{messages.push(m);switch(m.type){
 case 'mindtapCourseReviewState':return structuredClone(state);
 case 'mindtapCourseSubmitClaim':state={...state,phase:'submitting',token:'lease',attempted:true,clicked:false,confirmedClick:false};return structuredClone(state);
 case 'mindtapCourseSubmitClick':state.clicked=true;return {received:true};
 case 'mindtapCourseSubmitConfirm':state.confirmedClick=true;return {received:true};
 case 'mindtapCourseSubmitCancel':state.phase='review';return {received:true};
 case 'mindtapCourseSubmitted':submitted=true;state.phase='opening';return {received:true};
 default:return {received:true};
 }}}}};
 vm.createContext(context);vm.runInContext(code,context);
 return {context,messages,statuses,score,receipt,get view(){return view;},get initialClicks(){return initialClicks;},get finalClicks(){return finalClicks;},get submitted(){return submitted;},toggle(value){enabled=value;context.settings.autoSubmitAssignments=value;},async start(){context.showCourseReview(structuredClone(state));await new Promise(resolve=>setImmediate(resolve));},tick:()=>context.checkCourseSubmission()};
}
(async()=>{
 const f=fixture();await f.start();assert.equal(f.initialClicks,0);assert.equal(f.view.value.review,true);assert.equal(typeof f.view.onContinue,'function');
 f.toggle(true);await f.tick();assert.equal(f.initialClicks,1,'enabling in Controls during review starts the guarded submission');assert.equal(f.finalClicks,0);assert.equal(f.submitted,false,'hidden preloaded receipt does not advance the queue');assert.equal(f.view.value.review,false,'Continue is not offered during submission');
 await f.tick();assert.equal(f.finalClicks,1,'the exact native confirmation is followed');assert.equal(f.submitted,false);await f.tick();assert.equal(f.submitted,true,'a visible native receipt advances');assert.equal(f.view.value,null,'the old unified panel releases its course ownership');await f.tick();assert.equal(f.initialClicks,1);assert.equal(f.finalClicks,1);
 const off=fixture();await off.start();off.toggle(true);await off.tick();off.toggle(false);await off.tick();assert.equal(off.finalClicks,0,'turning off after opening the dialog prevents final confirmation');assert.equal(off.submitted,false);
 const changed=fixture();await changed.start();changed.toggle(true);await changed.tick();changed.context.assignmentOverview=()=>false;await changed.tick();assert.equal(changed.finalClicks,0,'a disappearing overview cannot be confirmed based on a dialog alone');
 const incomplete=fixture();incomplete.score.innerText='Q1 no score out of 1';incomplete.toggle(true);await incomplete.start();assert.equal(incomplete.initialClicks,0,'missing scores stay in review');
 console.log('PASS MindTap actual submit controller: live opt-in, native dialog, hidden receipt rejection, visible receipt handoff, no replay, toggle-off before confirmation and incomplete work');
})().catch(error=>{console.error(error);process.exitCode=1;});
