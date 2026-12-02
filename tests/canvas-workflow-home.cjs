const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('content-scripts/canvas-mcgraw-course.js','utf8');
const refresh=source.slice(source.indexOf('  async function refresh(){'),source.indexOf("  el('pace').onchange="));
const origin='https://canvas.csuchico.edu',course=origin+'/courses/1';
async function poll({url=course,phase='list',kind='workflow'}={}){
 const calls=[],run={phase,index:0,updated:Date.now(),items:[{kind,url:course}],listUrl:course+'/assignments'};
 const scope={URL,Date,location:{href:url},document:{hidden:false},busy:false,run:null,inventoryData:null,inventory:{refresh:async()=>null},discover:async()=>{},render:()=>{},send:async type=>{calls.push(type);return type==='canvasCourseState'?{received:true,run}:{received:true};},el:()=>({}),StudyCourseUI:{showCourseFinale:()=>{}}};
 vm.createContext(scope);vm.runInContext(fs.readFileSync('shared/canvas-mcgraw-course.js','utf8'),scope);scope.C=scope.StudyCanvasMcGrawCourse;vm.runInContext(refresh,scope);await scope.refresh();return calls;
}
(async()=>{
 assert((await poll()).includes('canvasCourseListReady'),'the real page refresh launches the queued route from Home');
 assert((await poll({phase:'returning'})).includes('canvasCourseListReady'),'the real page refresh resumes the parent from Home after publisher completion');
 assert(!(await poll({url:origin+'/courses/2'})).includes('canvasCourseListReady'),'another course Home cannot advance the workflow');
 assert(!(await poll({kind:'homework'})).includes('canvasCourseListReady'),'ordinary homework still requires its assignment list');
 assert(!(await poll({phase:'workflow'})).includes('canvasCourseListReady'),'polling never duplicates a running workflow');
 console.log('PASS course-home workflow launch and return through the production page refresh, with foreign-course and duplicate guards');
})().catch(error=>{console.error(error);process.exitCode=1;});
