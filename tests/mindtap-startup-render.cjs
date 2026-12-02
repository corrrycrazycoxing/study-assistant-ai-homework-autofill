const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('content-scripts/mindtap.js','utf8');
const code=source.slice(source.indexOf('  async function beginCourse(){'),source.indexOf('  function mount(){'));
async function scenario(action,{never=false,graded=false,returning=false,cancel=false}={}){
 let ticks=0,started=0,opened=0;const messages=[],statuses=[];
 const context={URLSearchParams,Date,generation:0,courseReadyRequested:false,ui:{},stop:async()=>{},ready:Promise.resolve(),location:{search:'?quiz_action='+action},settings:{pacingMode:'instant'},courseRun:false,courseSkipPause:false,courseOriginalPause:null,
 nativeSubmissionReceipt:()=>false,finishCourseQuestions:async()=>{messages.push({type:'mindtapCourseFinished'});},assignmentItems:()=>action==='showContents'&&ticks>=3&&!never?[{id:'Q123456789',title:'First question'}]:[],questionRoots:()=>action==='takeQuiz'&&ticks>=1&&!never?[{}]:[],editable:()=>ticks>=3&&!never&&!graded,questionReady:()=>ticks>=3&&!never,assignmentOverview:()=>action==='showContents',courseStartEvidence:()=>({overviewReadable:true,untouched:true}),
 delay:async()=>{ticks++;if(cancel)context.generation++;},say:text=>statuses.push(text),start:async()=>{started++;},openAssignmentItem:()=>{opened++;},
 chrome:{runtime:{sendMessage:async message=>{messages.push(message);if(message.type==='mindtapCourseReady'){assert(ticks>=3,'authorization waits for controls');return {start:true,title:'Homework',index:0,total:1};}if(message.type==='mindtapCourseQuestionLaunch')return {received:true};if(message.type==='mindtapRunState'&&returning)return {running:true,phase:'advance'};return {running:false};}}}};
 vm.createContext(context);vm.runInContext(code,context);await context.beginCourse();return {context,ticks,started,opened,messages,statuses};
}
(async()=>{
 const canceled=await scenario('takeQuiz',{cancel:true});assert.equal(canceled.started,0);assert.equal(canceled.messages.length,0,'Stop while controls load cancels late startup authorization');
 const question=await scenario('takeQuiz');assert.equal(question.started,1);assert.equal(question.opened,0);assert.equal(question.messages.some(x=>x.type==='mindtapCourseBlocked'),false);
 const overview=await scenario('showContents');assert.equal(overview.opened,1);assert.equal(overview.started,0);
 const timeout=await scenario('takeQuiz',{never:true});assert.equal(timeout.started,0);assert.equal(timeout.messages.length,0,'an empty shell cannot authorize Auto or bank a false failure');assert.equal(timeout.context.courseReadyRequested,false,'late controls can trigger another readiness check');
 const resultPage=await scenario('takeQuiz',{graded:true});assert.equal(resultPage.started,1,'graded native results reach course authorization without editable fields');
 const returned=await scenario('showContents',{returning:true});assert(returned.messages.some(message=>message.type==='mindtapCourseFinished'));assert.equal(returned.opened,0,'return to overview completes question flow without reopening the first question');
 assert(source.includes('questionReady()||assignmentItems().length'),'status mutations cannot restart another empty-shell wait until controls are ready');
 console.log('PASS MindTap delayed overview/question rendering, no premature authorization and retry after empty-shell timeout');
})().catch(error=>{console.error(error);process.exitCode=1;});
