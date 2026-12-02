const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const list='https://canvas.csuchico.edu/courses/1/assignments',tabs=new Map(),removed=[],session={};
const ctx={URL,Date,config:async()=>({platformMode:'auto'}),chrome:{runtime:{id:'ext'},storage:{session:{get:async()=>structuredClone(session),set:async values=>Object.assign(session,structuredClone(values))}},tabs:{get:async id=>{if(!tabs.has(id))throw Error('Closed');return tabs.get(id);},remove:async id=>{removed.push(id);tabs.delete(id);},update:async()=>({})}}};
vm.createContext(ctx);for(const file of ['shared/config.js','shared/canvas-mcgraw-course.js','background/canvas-mcgraw-course.js'])vm.runInContext(fs.readFileSync(file,'utf8'),ctx);
(async()=>{
 const run={phase:'returning',tab:1,index:0,items:[{title:'Homework',url:list+'/2'}],origin:new URL(list).origin,listUrl:list,issues:[],updated:Date.now(),coverTab:3,playerTab:4,launchTabs:[1,2]};
 tabs.set(1,{id:1,url:list});tabs.set(2,{id:2,url:'https://connect.router.integration.prod.mheducation.com/app/'});tabs.set(3,{id:3,url:'https://connect.router.integration.prod.mheducation.com/app/'});tabs.set(4,{id:4,url:'https://ezto.mheducation.com/ext/map/index.html'});
 session.canvasMcGrawCourse=run;
 const result=await ctx.canvasMcGrawCourse({type:'canvasCourseListReady'},{id:'ext',frameId:0,url:list,tab:{id:1}});
 assert.equal(result.run.phase,'done');assert.deepEqual(removed,[3,4],'verified return closes the new bound cover and player before advancing');assert(tabs.has(1)&&tabs.has(2),'Canvas and a pre-existing publisher tab remain');
 removed.length=0;
 await ctx.canvasCourseCloseTabs({...run,phase:'cleaning',coverTab:2,playerTab:1});assert.equal(removed.length,0,'reused and same-tab pages stay open');
 tabs.set(5,{id:5,url:'https://example.org/personal'});await ctx.canvasCourseCloseTabs({...run,phase:'cleaning',coverTab:5,playerTab:null});assert(tabs.has(5),'an owned tab navigated to another site stays open');
 tabs.set(6,{id:6,url:'https://learning.mheducation.com/static/awd/index.html'});await ctx.canvasCourseCloseTabs({...run,phase:'review',coverTab:6,playerTab:null});assert(tabs.has(6),'unsubmitted review work is never closed');
 await ctx.canvasCourseCloseTabs({...run,phase:'cleaning',coverTab:6,playerTab:6});assert.deepEqual(removed,[6],'SmartBook closes once even when cover and player share an ID');
 console.log('PASS Canvas-owned provider tab cleanup after return, with pre-existing, same-tab, unrelated-site and review protection');
})().catch(error=>{console.error(error);process.exitCode=1;});
