const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto').webcrypto;
(async()=>{
 let listener,clicked=0;const sent=[],editor={textContent:'',getClientRects:()=>[{}],getAttribute:()=>null,focus(){},dispatchEvent(){},replaceChildren(){this.textContent='';}};
 const button={getClientRects:()=>[{}],getAttribute:()=>null,click(){clicked++;editor.textContent='';}};
 const document={documentElement:{},querySelectorAll:s=>s==='#prompt-textarea'?[editor]:s==='button[data-testid="send-button"]'?[button]:[],createRange:()=>({selectNodeContents(){}}),execCommand(cmd,_,value){editor.textContent=value.replace(/\n/g,'');return true;}};
 const context={document,location:{hostname:'chatgpt.com'},crypto,TextEncoder,Event:class{},window:{getSelection:()=>({removeAllRanges(){},addRange(){}})},queueMicrotask,MutationObserver:class{observe(){}disconnect(){}},setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,clearInterval(){},StudyImageUpload:{hasDraft:()=>false},chrome:{runtime:{onMessage:{addListener:fn=>listener=fn},sendMessage:async m=>{sent.push(m);return {received:true};}}}};
 vm.runInNewContext(fs.readFileSync('content-scripts/assistant.js','utf8'),context);
 const reply=await new Promise(resolve=>listener({type:'receiveQuestion',id:'rich-draft',prompt:'Question\n\nMultiple lines'},{},resolve));
 assert.equal(reply.received,true);assert.equal(clicked,1,'rich editor block normalization must not stop a valid send');assert.equal(sent[0].type,'assistantDraft');assert.match(sent[0].digest,/^[a-f0-9]{64}$/);assert(!JSON.stringify(sent[0]).includes('Question'));
 console.log('PASS rich-text chatbot composer normalization, exact fingerprint registration and one send');
})().catch(e=>{console.error(e);process.exitCode=1;});
