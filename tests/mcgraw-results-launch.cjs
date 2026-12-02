const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const code=fs.readFileSync('content-scripts/mcgraw-results-tester.js','utf8');
async function fixture({worker=true,permit=true,rerender=false}={}){
 let tick,expanded=false,clicks=0,targetReads=0;const messages=[],els={};
 const element=()=>({style:{},append(){},replaceChildren(){},getClientRects:()=>[{}]});
 const root={set innerHTML(v){},getElementById:id=>els[id]||(els[id]=element())};
 const host={...element(),attachShadow:()=>root};
 const target={toggle:{getAttribute:()=>expanded?'true':'false',click(){expanded=true;}},link:{...element(),click(){clicks++;}}};
 const run={phase:'launching',index:0,items:[{title:'Chapter 1',attempt:1}],issues:[]};
 const ctx={window:{},StudyMcGrawResults:{listUrl:()=>true,target:()=>{targetReads++;return rerender&&targetReads>2?{...target,link:element()}:target;},discover:()=>run.items},StudyCourseUI:{titleLink:()=>element()},document:{createElement:()=>host,body:{append(){}}},location:{href:'https://newconnect.mheducation.com/student/results/1'},setInterval:fn=>tick=fn,chrome:{runtime:{sendMessage:async m=>{messages.push(m);if(m.type==='mcgrawResultsState')return {received:true,worker,launch:true,item:run.items[0],run};if(m.type==='mcgrawResultsLaunch')return {received:permit,launch:permit};return {received:true,run};}}}};
 ctx.window.top=ctx.window;vm.createContext(ctx);vm.runInContext(code,ctx);const flush=async()=>{for(let i=0;i<5;i++)await new Promise(setImmediate);};await flush();for(let i=0;i<3;i++){await tick();await flush();}return {clicks,messages,expanded,els};
}
(async()=>{
 const launched=await fixture();assert.equal(launched.clicks,1);assert(launched.expanded);assert.equal(launched.messages.filter(m=>m.type==='mcgrawResultsLaunch').length,1);
 const denied=await fixture({permit:false});assert.equal(denied.clicks,0);
 const owner=await fixture({worker:false});assert.equal(owner.clicks,0);assert(!owner.expanded,'preserved owner list never launches native controls');
 const stale=await fixture({rerender:true});assert.equal(stale.clicks,0);assert(stale.messages.some(m=>m.type==='mcgrawResultsIssue'),'changed native control gets banked');
 console.log('PASS Results launcher: owner stays untouched, worker expands exact assignment and clicks once after authorization, denial and rerender guards');
})().catch(error=>{console.error(error);process.exitCode=1;});
