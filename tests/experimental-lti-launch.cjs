const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
async function fixture(ambiguous=false,signedForm=false){
 const calls=[],form={target:'_blank'},launch={innerText:'Load MindTap in a new window',getClientRects:()=>[{}],disabled:false,form,click:()=>calls.push('native-launch')};
 const gateway='https://gateway.cengage.com/rest/launchBasicLTI/test/course/context';
 form.method='POST';form.action=gateway+'?nonce=sensitive';form.requestSubmit=()=>calls.push('signed-post');
 const payloads=[];
 const stop={},status={},root={querySelector:selector=>selector==='p'?status:stop};
 const host={style:{},attachShadow:()=>root,remove:()=>calls.push('removed')};
 const ctx={URL,document:{createElement:()=>host,body:{append(){}},querySelectorAll:selector=>selector==='form[action]'?(signedForm?[form]:[]):selector==='a[href],iframe[src]'?[]:ambiguous?[launch,launch]:[launch]},setInterval:()=>1,clearInterval:()=>{},chrome:{runtime:{sendMessage:async message=>{calls.push(message.type);payloads.push(message);return message.type==='canvasWorkflowStep'?{received:true,run:{id:'run',title:'Econ',index:1,phase:'navigation',steps:[{},{}],platform:'mindtap'},...(signedForm?{action:{url:gateway,kind:'form',operation:'open_publisher'}}:{launch:true})}:{received:true};}}}};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync('content-scripts/canvas-workflow-navigation.js','utf8'),ctx);
 for(let i=0;i<5;i++)await new Promise(setImmediate);
 return {calls,form,payloads};
}
(async()=>{const run=await fixture();assert(run.calls.includes('canvasWorkflowLaunch'));assert(run.calls.includes('native-launch'));assert.equal(run.form.target,'_self','Canvas keeps its native LTI submission in the owned tab');const signed=await fixture(false,true);assert(signed.calls.includes('signed-post'));assert.equal(signed.form.target,'_self');assert(!JSON.stringify(signed.payloads).includes('sensitive'),'signed form parameters stay in Canvas');const ambiguous=await fixture(true);assert(!ambiguous.calls.includes('native-launch'),'ambiguous launch buttons are left for review');console.log('PASS native Canvas LTI launch and ambiguous-control protection');})().catch(error=>{console.error(error);process.exitCode=1;});
