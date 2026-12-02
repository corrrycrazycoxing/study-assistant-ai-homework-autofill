const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('content-scripts/mheducation.js','utf8'),check=source.slice(source.indexOf('async function checkForNextStep()'),source.indexOf('function detectQuestionType('));
async function fixture({type='matching',proceed=false,readable=true}={}){
 let asks=0,stops=0;const messages=[];const control={getClientRects:()=>[{}],closest:()=>null},container={querySelector:()=>null,querySelectorAll:()=>type==='matching'?[control]:[]};
 const context={smartbookCompletionProof:()=>false,isAutomating:true,resultTransitionActive:null,legacyEpoch:1,unifiedRequestId:null,readMcGrawGradedResult:()=>null,handleTopicOverview:()=>false,handleForcedLearning:()=>false,document:{querySelector:()=>container},getQuestionSignature:()=> 'stable',detectQuestionType:()=>type,StudySecurity:{hash:()=> '12345678'},parseQuestion:()=>readable?({question:'data'}):null,askUnified:()=>asks++,updateUnifiedStopped:()=>stops++,chrome:{runtime:{sendMessage:async msg=>{messages.push(msg);return {tester:true,proceed,found:!proceed};}}}};
 vm.createContext(context);vm.runInContext(check,context);await context.checkForNextStep();return {context,asks,stops,messages};
}
(async()=>{
 const matching=await fixture();assert.equal(matching.asks,0);assert.equal(matching.stops,1);assert.equal(matching.messages[0].unsupported,'matching');assert.equal(matching.context.isAutomating,false,'target control stops before parse/AI request');
 const supported=await fixture({type:'multiple_choice',proceed:true});assert.equal(supported.asks,1);assert.equal(supported.messages[0].unsupported,'');
 const unreadable=await fixture({type:'fill_in_the_blank',proceed:true,readable:false});assert.equal(unreadable.asks,0);assert.equal(unreadable.stops,1);assert.match(unreadable.messages.at(-1).unsupported,/could not be read/);
 const unsupported=await fixture({type:''});assert.equal(unsupported.asks,0);assert.equal(unsupported.messages[0].unsupported,'unrecognized question controls');
 console.log('PASS Recharge tester intercepts matching/unknown fields before AI and permits supported practice questions');
})().catch(error=>{console.error(error);process.exitCode=1;});
