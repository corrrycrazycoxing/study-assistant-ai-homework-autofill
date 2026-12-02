const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('content-scripts/mindtap-course.js','utf8');
const start=source.slice(source.indexOf('  async function start(experimentalRunId'),source.indexOf('  async function openItem('));
async function check({eligible=false,checkOnly=true}={}){
 const calls=[],controls={go:{},notice:{},'include-in-progress':{checked:false},'skip-pause':{checked:false}};
 const root={getElementById:id=>controls[id],querySelectorAll:()=>[{dataset:{category:'apply'}}]};
 const all=[{id:'7',title:'Homework 7',status:eligible?'Not started':'Submitted',assessment:true,excluded:false,gradeable:true,category:'apply',visible:true}];
 const ctx={preferenceReady:Promise.resolve(),busy:false,mount:()=>root,ui:root,sessionStorage:{setItem(){}},noticeKey:'notice',prepareOutline:async()=>calls.push('prepared'),document:{},StudyMindTapCourse:{scan:()=>all,hasOutline:()=>true,eligible:item=>item.status==='Not started'},render:()=>{},emptyScanSummary:()=>'',setExpanded:()=>{},refresh:async()=>{},send:async type=>{calls.push(type);return {received:true};}};
 vm.createContext(ctx);vm.runInContext(start,ctx);const result=await ctx.start('run',checkOnly);
 return {result,calls};
}
(async()=>{
 const empty=await check();assert(empty.result.checked);assert.equal(empty.result.totalAssignments,1);assert.equal(empty.result.assignments[0].eligible,false);assert.equal(empty.result.started,false);assert(!empty.calls.includes('mindtapCourseStart'),'a valid empty scan still proves the route without starting work');
 const inspection=await check({eligible:true});assert.equal(inspection.result.assignments[0].eligible,true);assert(!inspection.calls.includes('mindtapCourseStart'),'Check assignments skips starting eligible work');
 const normal=await check({eligible:true,checkOnly:false});assert(normal.result.checked&&normal.result.started);assert(normal.calls.includes('mindtapCourseStart'),'normal Run still starts the existing runner');
 console.log('PASS production MindTap assignment checks: eligible metadata, empty filtered lists, check-only and normal startup');
})().catch(error=>{console.error(error);process.exitCode=1;});
