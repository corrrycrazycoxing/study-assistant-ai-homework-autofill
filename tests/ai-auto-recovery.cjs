const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('background/background.js','utf8');
function slice(a,b){const start=source.indexOf(a),end=source.indexOf(b,start);assert(start>=0&&end>start);return source.slice(start,end);}
const recovery=fs.readFileSync('background/ai-recovery.js','utf8');
async function scenario({reason='Disconnected',safe=true,pending,discarded=false,cancel=false,neverReady=false,notebook=false,fallback=false,noFormatter=false,sendFailure=false,alwaysFail=false}={}){
  const values={...(pending?{pending}:{} )},events=[],sender={tab:{id:1},frameId:0,documentId:'assignment-doc',id:'extension'};
  let reloads=0,sends=0;
  const ai={id:2,url:'https://gemini.google.com/app/example',status:'complete',discarded};
  const book={id:3,url:'https://notebooklm.google.com/notebook/example',status:'complete'};
  const storage={get:async keys=>Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(k=>[k,values[k]])),set:async data=>{Object.assign(values,data);if(data.aiTabRecovery)events.push({...data.aiTabRecovery});},remove:async keys=>{for(const key of Array.isArray(keys)?keys:[keys])delete values[key];}};
  const context={URL,Date,Error,setTimeout,clearTimeout,Promise,
    origins:{gemini:'https://gemini.google.com',chatgpt:'https://chatgpt.com',deepseek:'https://chat.deepseek.com'},hosts:{gemini:'gemini',chatgpt:'chatgpt',deepseek:'deepseek'},notebookHosts:['notebook'],expiry:600000,
    config:async()=>({}),activeRun:async()=>null,StudyConfig:{preferences:()=>({aiModel:'gemini',preferNotebook:notebook})},StudyPacing:{options:()=>({mode:'normal'})},
    focusTab:async()=>{},panelSender:s=>!s.tab,cancel:async()=>{delete values.pending;},releaseTabs:async()=>{},
    chrome:{runtime:{id:'extension'},storage:{session:storage},scripting:{executeScript:async injection=>{assert(injection.args.every(v=>v!==undefined),'Chrome script arguments cannot contain undefined');return [{result:{safe,reason:reason==='Disconnected'?'Unsent draft':reason}}];}},tabs:{
      query:async({url})=>url==='gemini'&&!noFormatter?[ai]:url==='chatgpt'&&fallback?[{id:4,url:'https://chatgpt.com/',status:'complete'}]:Array.isArray(url)&&notebook?[book]:[],
      get:async id=>id===3?book:ai,
      reload:async id=>{reloads++;ai.discarded=false;assert(values.aiTabRecovery,'progress is set before reload');assert(!values.pending,'questions are not dispatched before reconnection');if(cancel)context.cancelAiPreparation({type:'mcgrawMapCancel'},sender);},
      sendMessage:async(id,m)=>{
        if(m.type==='assistantReady'||m.type==='notebookReady'){
          if(reason==='Ready'||id===4||id===2&&notebook||reloads&&!neverReady)return {ready:true,reason:'Ready'};
          if(reason==='Disconnected')throw Error('Receiving end does not exist');return {ready:false,reason};
        }
        if(m.type==='receiveQuestion'||m.type==='receiveSourceQuestion'){sends++;events.push({send:m.type});return sendFailure&&(alwaysFail||sends===1)?{received:false,retryable:true,error:'Send unavailable'}:{received:true};}
      },
    }},
  };
  vm.createContext(context);vm.runInContext(fs.readFileSync('background/notebooks.js','utf8')+recovery+slice('async function regularTab(','async function deliver(')+slice('async function request(','async function handle('),context);
  if(neverReady)vm.runInContext("probeAiTab=async()=>({ready:false,reason:'Unsent draft'})",context);
  let result,error;
  try{result=await context.request({id:'req-1',type:'mcgrawMapQuestion',prompt:'Synthetic question',snapshotHash:'1234abcd'},sender,'mcgraw');}catch(e){error=e;}
  return {context,values,events,reloads,sends,result,error,sender,ai};
}
(async()=>{
  const ok=await scenario();assert.equal(ok.result.received,true);assert.equal(ok.reloads,1);assert.equal(ok.sends,1,'the question is sent exactly once after recovery');assert.equal(ok.values.aiTabRecovery,undefined);assert.equal(ok.values.pending.id,'req-1');assert.equal(ok.events[0].tab,1,'reload progress belongs to the assignment');
  const directBook=await scenario({notebook:true,noFormatter:true});assert.equal(directBook.result.received,true,'a ready NotebookLM does not require a regular chatbot');assert.equal(directBook.values.pending.formatter,undefined);
 const book=await scenario({notebook:true});assert.equal(book.reloads,1);assert.equal(book.sends,1);assert.equal(book.events[0].model,'notebook');assert.equal(book.events[1].send,'receiveSourceQuestion');
  const alternate=await scenario({fallback:true});assert.equal(alternate.reloads,0,'a ready alternate avoids a needless reload');assert.equal(alternate.sends,1);
  for(const reason of ['Generating answer','Sending prompt','Uploading picture','Sign in or reload']){const blocked=await scenario({reason});assert.equal(blocked.reloads,0,reason+' is never automatically reloaded');assert.equal(blocked.sends,0);}
  const userDraft=await scenario({reason:'Unsent draft',safe:false});assert.equal(userDraft.reloads,0);assert.equal(userDraft.sends,0);
  const ownDraft=await scenario({reason:'Unsent draft'});assert.equal(ownDraft.reloads,1);assert.equal(ownDraft.sends,1);
  const retry=await scenario({reason:'Ready',sendFailure:true});assert.equal(retry.reloads,1);assert.equal(retry.sends,2);assert.equal(retry.result.received,true);
  const twice=await scenario({reason:'Ready',sendFailure:true,alwaysFail:true});assert.equal(twice.reloads,1);assert.equal(twice.sends,2);assert.match(twice.error.message,/Send unavailable/);
  const draft=await scenario({safe:false});assert.equal(draft.reloads,0,'a disconnected tab with a draft is left untouched');
  const cancelled=await scenario({cancel:true});assert.equal(cancelled.sends,0);assert.match(cancelled.error.message,/stopped/);assert.equal(cancelled.values.aiTabRecovery,undefined);
  const discarded=await scenario({discarded:true});assert.equal(discarded.reloads,1);assert.equal(discarded.sends,1);
  delete ok.values.pending;
  const again=await ok.context.recoverAiTab(ok.ai,'gemini',ok.context.beginAiPreparation(ok.sender,'req-2'));assert.equal(again.ready,false);assert.match(again.reason,/automatic reload/);assert.equal(ok.reloads,1,'repeated retries do not create reload loops');
  const pending=await scenario({pending:{id:'other-request',time:Date.now(),ai:2}});assert.equal(pending.reloads,0);assert.equal(pending.sends,0);
  // Safety inspection never returns or copies draft contents.
  let draftText='',generating=false,attachment=false;
  const button={disabled:false,getClientRects:()=>[{}],getAttribute:()=>null,closest:()=>null};
  const editor={...button,textContent:'',get value(){return draftText;},closest:selector=>selector.includes('form')?{querySelectorAll:()=>attachment?[button]:[]}:null};
  ok.context.document={querySelectorAll:selector=>selector.includes('Stop response')?(generating?[button]:[]):[editor]};
  assert.equal((await ok.context.inspectAiReloadSafety('gemini')).safe,true);
  draftText='private unsent text';assert.equal((await ok.context.inspectAiReloadSafety('gemini')).reason,'Unsent draft');
  draftText='';generating=true;assert.equal((await ok.context.inspectAiReloadSafety('gemini')).reason,'Generating answer');
  generating=false;attachment=true;assert.equal((await ok.context.inspectAiReloadSafety('gemini')).reason,'Unsent draft');
  // Execute real injected inspection: only a registered exact draft may clear.
  const crypto=require('node:crypto').webcrypto;Object.assign(ok.context,{crypto,TextEncoder,location:{href:ok.ai.url},Event:class{},HTMLTextAreaElement:class{}});
  Object.defineProperty(ok.context.HTMLTextAreaElement.prototype,'value',{set:v=>draftText=v});
  Object.assign(editor,{tagName:'TEXTAREA',focus(){},dispatchEvent(){}});
  attachment=false;draftText='extension prompt';
  const digest=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(draftText))).toString('hex');
  const owned={url:ok.ai.url,digest,time:Date.now()};
  assert.equal((await ok.context.inspectAiReloadSafety('gemini',{...owned,digest:'0'.repeat(64)})).safe,false);assert.equal(draftText,'extension prompt');
  assert.equal((await ok.context.inspectAiReloadSafety('gemini',{...owned,url:'https://other.example/'})).safe,false);
  assert.equal((await ok.context.inspectAiReloadSafety('gemini',{...owned,time:Date.now()-3600001})).safe,false);
  assert.equal((await ok.context.inspectAiReloadSafety('gemini',owned)).cleared,true);assert.equal(draftText,'');
  draftText='extension prompt';attachment=true;assert.equal((await ok.context.inspectAiReloadSafety('gemini',owned)).safe,false);assert.equal(draftText,'extension prompt');
  attachment=false;generating=true;assert.equal((await ok.context.inspectAiReloadSafety('gemini',owned)).safe,false);assert.equal(draftText,'extension prompt');generating=false;
  ok.context.fromAssistant=(sender,pending)=>sender.tab?.id===pending.ai&&sender.frameId===0;
  ok.values.pending={id:'owned-id',ai:2};
  const assistant={id:'extension',tab:{id:2},frameId:0,url:ok.ai.url,documentId:'ai-doc'};
  assert.equal((await ok.context.recordAiDraft({id:'foreign',digest},assistant)).received,false);
  assert.equal((await ok.context.recordAiDraft({id:'owned-id',digest},{...assistant,frameId:1})).received,false);
  assert.equal((await ok.context.recordAiDraft({id:'owned-id',digest},assistant)).received,true);
  assert.equal(ok.values.aiOwnedDrafts[2].digest,digest);assert(!JSON.stringify(ok.values.aiOwnedDrafts).includes('extension prompt'));
  // Registration cannot queue behind the send that is waiting for it.
  let listener;ok.context.chrome.runtime.onMessage={addListener:fn=>listener=fn};
  ok.context.queue=new Promise(()=>{});
  vm.runInContext(slice('chrome.runtime.onMessage.addListener((message,sender,reply)=>{','async function settingsIntent'),ok.context);
  let registered;assert.equal(listener({type:'assistantDraft',id:'owned-id',digest},assistant,r=>registered=r),true);
  for(let i=0;i<4;i++)await new Promise(setImmediate);assert.equal(registered.received,true);
  const review={};vm.runInNewContext(fs.readFileSync('shared/review.js','utf8'),review);
  const state={page:{tab:1,status:'Waiting for AI…'},phase:'reloading'};
  assert.equal(review.StudyReview.activity(state).stage,1);assert.equal(review.StudyReview.activity(state).label,'Tab reloading…');assert.equal(review.StudyReview.recovery(state),null);
  state.phase='answer';assert.equal(review.StudyReview.activity(state).label,'Waiting for the chatbot');
  console.log('PASS automatic AI/Notebook reload before one send, draft/busy protection, cancellation, cooldown and progress');
})().catch(error=>{console.error(error);process.exitCode=1;});
