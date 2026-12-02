const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function worker(){
 const data={},sync={platformSettings:{mindtap:{autoSubmitAssignments:false}}},sent=[];
 const session={get:async key=>({[key]:structuredClone(data[key])}),set:async values=>Object.assign(data,structuredClone(values)),remove:async key=>{delete data[key];}};
 const ctx={URL,Date,chrome:{storage:{session,sync:{get:async()=>structuredClone(sync)}},tabs:{sendMessage:async(...args)=>{sent.push(args);}}}};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync('shared/mindtap-course.js','utf8'),ctx);vm.runInContext(fs.readFileSync('background/mindtap-course.js','utf8'),ctx);
 const course={url:'https://ng.cengage.com/static/nb/ui/evo/index.html?deploymentId=123',tab:{id:7},frameId:0};
 const player={url:'https://aplia.apps.ng.cengage.com/af/servlet/quiz?quiz_action=showContents&ctx=course',tab:{id:7,url:course.url+'&id=1001'},frameId:4,documentId:'overview'};
 const assignments=['1001','1002'].map(id=>({id,title:'Chapter '+id+' Homework',status:'Not started',gradeable:true,category:'apply',assessment:true,visible:true}));
 const call=(message,sender=player)=>ctx.mindtapCourseMessage(message,sender);
 return {data,sync,sent,course,player,call,async review(){await call({type:'mindtapCourseStart',assignments},course);await call({type:'mindtapCourseReady'});await call({type:'mindtapCourseFinished'});}};
}
(async()=>{
 const w=worker();await w.review();const claim={type:'mindtapCourseSubmitClaim',questions:11,completed:11};
 assert.equal((await w.call(claim)).received,false,'new feature never submits without persisted opt-in');
 w.sync.platformSettings.mindtap.autoSubmitAssignments=true;
 for(const [sender,msg] of [[{...w.player,frameId:99},claim],[{...w.player,tab:{...w.player.tab,url:w.course.url+'&id=1002'}},claim],[w.player,{...claim,completed:10}],[w.player,{...claim,questions:0,completed:0}]])assert.equal((await w.call(msg,sender)).received,false,'foreign/stale/incomplete overviews cannot claim final submission');
 const lease=await w.call(claim);assert.equal(lease.phase,'submitting');assert.equal((await w.call(claim)).received,false,'one claim only');
 assert.equal((await w.call({type:'mindtapCourseSubmitted',token:lease.token,confirmed:true})).received,false,'a receipt without a submit click cannot advance');
 w.sync.platformSettings.mindtap.autoSubmitAssignments=false;
 assert.equal((await w.call({type:'mindtapCourseSubmitClick',token:lease.token})).received,false,'turning off during preparation cancels permission to click');
 await w.call({type:'mindtapCourseSubmitCancel',token:lease.token});assert.equal(w.data.mindtapCourse.autoSubmitAttempted,undefined);
 w.sync.platformSettings.mindtap.autoSubmitAssignments=true;const next=await w.call(claim);
 assert.equal((await w.call({type:'mindtapCourseSubmitClick',token:next.token},{...w.player,documentId:'new-doc'})).received,false,'an old lease cannot click from a replacement document');
 assert.equal((await w.call({type:'mindtapCourseSubmitClick',token:next.token})).received,true);
 assert.equal((await w.call({type:'mindtapCourseSubmitClick',token:next.token})).received,false,'no repeated native submit clicks');
 assert.equal((await w.call({type:'mindtapCourseSubmitted',token:next.token,confirmed:false})).received,false,'navigation alone is not a native receipt');
 assert.equal((await w.call({type:'mindtapCourseSubmitted',token:next.token,confirmed:true})).received,false,'opening the confirmation dialog is not final submission');
 assert.equal((await w.call({type:'mindtapCourseSubmitConfirm',token:next.token})).received,true);
 assert.equal((await w.call({type:'mindtapCourseSubmitConfirm',token:next.token})).received,false,'the final confirmation is clicked once');
 const moved=await w.call({type:'mindtapCourseSubmitted',token:next.token,confirmed:true});assert.equal(moved.index,1);assert.deepEqual(w.data.mindtapCourse.submitted,['1001']);assert.equal(w.sent.at(-1)[1].item.id,'1002');
 assert.equal((await w.call({type:'mindtapCourseSubmitted',token:next.token,confirmed:true})).received,false,'stale receipts cannot skip the next assignment');
 const blocked=worker();await blocked.review();blocked.sync.platformSettings.mindtap.autoSubmitAssignments=true;blocked.data.mindtapCourse.skipped.push({id:'1001'});assert.equal((await blocked.call(claim)).received,false,'a blocked assignment cannot be submitted');
 const uncertain=worker();await uncertain.review();uncertain.sync.platformSettings.mindtap.autoSubmitAssignments=true;const u=await uncertain.call(claim);await uncertain.call({type:'mindtapCourseSubmitClick',token:u.token});await uncertain.call({type:'mindtapCourseSubmitCancel',token:u.token});assert.equal((await uncertain.call(claim)).received,false,'an unknown post-click outcome is never retried');
 await w.call({type:'mindtapCourseStop'},w.course);assert.equal((await w.call(claim)).received,false,'Stop cannot revive a submission');
 console.log('PASS MindTap course submission: opt-in, completeness, current activity/frame/document, live toggle-off, single click, explicit receipt, advance, blocked/unknown outcomes and Stop');
})().catch(error=>{console.error(error);process.exitCode=1;});
