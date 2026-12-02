const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const origin='https://canvas.csuchico.edu',courseUrl=origin+'/courses/1',gateway='https://gateway.cengage.com/rest/launchBasicLTI/test/course/context',native='https://ng.cengage.com/static/nb/ui/evo/index.html?deploymentId=econ';
const links=[{id:'L0',url:courseUrl,kind:'course'},{id:'L1',url:courseUrl+'/modules',kind:'modules'},{id:'L41',url:courseUrl+'/modules/items/42',kind:'link'},{id:'L42',url:gateway,kind:'link'}].map(link=>({...link,title:link.id,source:courseUrl}));
const route={platform:'mindtap',confidence:'high',links,steps:[],workflow:['open_course','open_modules','open_module_item','open_publisher','handoff_course_mode'].map((operation,i)=>({operation,linkId:links[Math.min(i,3)].id}))};
const course={id:'1',url:courseUrl,title:'Econ',discovery:{suggestion:{routes:[route]}}};
const local={canvasDiscoveryAI:false,canvasCatalogs:{[origin]:{id:'catalog',phase:'ready',courses:[course]}}},session={},tabs=new Map([[1,{id:1,url:courseUrl}]]),events={},messages=[],injections=[];
const area=data=>({get:async()=>structuredClone(data),set:async value=>Object.assign(data,structuredClone(value))});
const ctx={URL,Date,crypto:require('node:crypto').webcrypto,config:async()=>({platformMode:'auto'}),requireSetup:async()=>{},chrome:{runtime:{id:'ext'},permissions:{contains:async()=>true},storage:{local:area(local),session:area(session)},scripting:{executeScript:async value=>injections.push(value)},tabs:{get:async id=>tabs.get(id),create:async()=>{throw Error('Workflow must reuse its originating tab');},update:async(id,data)=>{const tab={...tabs.get(id),...data,status:'loading'};tabs.set(id,tab);return tab;},sendMessage:async(id,message)=>{messages.push(message);return {started:true};},onUpdated:{addListener:fn=>events.updated=fn},onCreated:{addListener(){}},onRemoved:{addListener(){}}}}};
vm.createContext(ctx);for(const file of ['shared/security.js','shared/config.js','background/canvas-catalog.js','background/canvas-workflows.js'])vm.runInContext(fs.readFileSync(file,'utf8'),ctx);
const actor=(id=1)=>({id:'ext',frameId:0,tab:{id},url:tabs.get(id).url});
const send=(type,values={},id=1)=>ctx.StudyCanvasWorkflows.handle({type,...values},actor(id));
(async()=>{
 assert(ctx.StudyCanvasWorkflows.assess(course,0).ready,'the saved Canvas → Modules → module item → Cengage gateway route is executable');
 const data=await ctx.StudyCanvasCatalog.handle({type:'canvasCatalogGet'},actor());
 assert(data.catalog.courses[0].discovery.suggestion.routes[0].execution.ready,'the UI receives exactly the backend execution assessment');
 for(const url of ['https://startstrong.cengage.com/','https://support.cengage.com/','https://gateway.cengage.com/account/password','https://gateway.cengage.com.evil.test/rest/launchBasicLTI/course','https://ng.cengage.com/static/browsercheck/index.html']){
  const bad=structuredClone(course);bad.discovery.suggestion.routes[0].links[3].url=url;assert.equal(ctx.StudyCanvasWorkflows.assess(bad,0).ready,false,'unsupported destinations stay disabled');
 }
 const selection={courseId:'1',routeIndex:0,fingerprint:ctx.StudyCanvasWorkflows.fingerprint(route)};
 await send('canvasWorkflowSelect',{...selection,enabled:true});await send('canvasWorkflowStart',selection);
 await send('canvasWorkflowStep',{},1);
 await send('canvasWorkflowNavigating',{url:links[1].url},1);tabs.get(1).url=links[1].url;await send('canvasWorkflowStep',{},1);
 await send('canvasWorkflowNavigating',{url:links[2].url},1);tabs.get(1).url=courseUrl+'/external_tools/retrieve?url='+encodeURIComponent(gateway);await send('canvasWorkflowStep',{},1);
 assert.equal(session.canvasExperimentalRun.index,3,'module-item redirects into Canvas external-tool wrappers advance the route');
 let result=await send('canvasWorkflowStep',{links:[{url:gateway,kind:'form'}]},1);assert.equal(result.action.kind,'form');
 await send('canvasWorkflowNavigating',{url:gateway},1);tabs.get(1).url=native;result=await send('canvasWorkflowStep',{},1);assert(result.handoff);
 await send('canvasWorkflowHandoff',{},1);assert.equal(session.canvasExperimentalRun.phase,'native');assert(messages.some(message=>message.type==='canvasExperimentalStartNative'));
 console.log('PASS Cengage gateway plan readiness, cached UI assessment, unsupported destinations, Canvas module/LTI redirects, signed-form action and native handoff');
})().catch(error=>{console.error(error);process.exitCode=1;});
