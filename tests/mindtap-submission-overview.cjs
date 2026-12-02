const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('content-scripts/mindtap.js','utf8');
const helpers=source.slice(source.indexOf('  function courseCompletionEvidence(){'),source.indexOf('  let courseReview='));
let overview=true,items=2,receipt='',buttons=[],receiptVisible=false,confirmVisible=false,incomplete=false;
const confirmButton={textContent:'Yes, submit assignment'},dialog={visible:true,querySelectorAll:()=>[confirmButton]},confirmContent={visible:true,closest:()=>dialog};
const rows=[{innerText:'1: Q1 Attempt 1 scored 6 out of 6 Attempt 2 not started Attempt 3 not started',querySelectorAll:()=>[]},{innerText:'2: Q2 1 / 1',querySelectorAll:()=>[]}];
const ctx={assignmentOverview:()=>overview,assignmentItems:()=>Array(items),visible:node=>!!node&&node.visible!==false,usable:b=>!b.disabled,clean:s=>String(s||'').replace(/\s+/g,' ').trim(),document:{getElementById:id=>id==='dialogIncompleteAssignment'?(incomplete?{visible:true}:null):id==='dialogSubmitGrading'&&confirmVisible?confirmContent:null,querySelectorAll:selector=>selector==='#asstSubmittedLbl,#sfgSubmissionLbl'?[{textContent:receipt,visible:receiptVisible}]:selector.startsWith('#tblQuestions')?rows.map(row=>({getAttribute:name=>name==='onclick'?'onClickProblemSetItem()':'',closest:()=>row})):buttons,body:{cloneNode:()=>({textContent:receipt,querySelectorAll:()=>[]})}}};
vm.createContext(ctx);vm.runInContext(helpers,ctx);
assert.equal(ctx.courseCompletionEvidence().completed,2,'unused attempts do not block scored questions');
rows[1].innerText='2: Q2 No score out of 1';assert.equal(ctx.courseCompletionEvidence().completed,1,'unanswered questions block submission');
rows[1].innerText='2: Q2 0 / 1';assert.equal(ctx.courseCompletionEvidence().completed,1,'partial and incorrect scores need review');
rows[1].innerText='2: Q2 1 / 1';items=3;assert.equal(ctx.courseCompletionEvidence(),null,'ambiguous question inventory is rejected');items=2;overview=false;assert.equal(ctx.courseCompletionEvidence(),null);overview=true;
for(const text of ['Review and submit the assignment yourself.','This assignment will be submitted.','Submit assignment?','Submitted answers may be reviewed.'])assert.equal(ctx.courseSubmissionReceipt(text),false);
for(const text of ['This problem set has been submitted.','Assignment successfully submitted.','Assignment status: Submitted'])assert.equal(ctx.courseSubmissionReceipt(text),true);
buttons=[{textContent:"I'm Done, Submit Assignment Now"}];assert.equal(ctx.nativeAssignmentSubmit(),buttons[0]);buttons.push({...buttons[0]});assert.equal(ctx.nativeAssignmentSubmit(),null,'multiple matching controls are ambiguous');buttons=[{textContent:'Continue'}];assert.equal(ctx.nativeAssignmentSubmit(),null,'Continue is never mistaken for final submission');
console.log('PASS MindTap native submission overview: scored rows, unused attempts, missing/partial scores, exact submit button and explicit receipt text');

receipt='Your assignment has been submitted.';assert.equal(ctx.nativeSubmissionReceipt(),false,'preloaded hidden success labels cannot confirm submission');receiptVisible=true;assert.equal(ctx.nativeSubmissionReceipt(),true);assert.equal(ctx.nativeSubmissionConfirmation(),null);confirmVisible=true;assert.equal(ctx.nativeSubmissionConfirmation(),confirmButton);incomplete=true;assert.equal(ctx.nativeSubmissionConfirmation(),null,'never confirm the incomplete-assignment dialog');
