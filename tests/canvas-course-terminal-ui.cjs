const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('shared/monitor.js','utf8'),code=source.slice(source.indexOf('  function compactOverlay(){'),source.indexOf('  function presence('));
for(const phase of ['review','attention','submitting']){
 const raw={controls:{start:true,stop:false},course:{label:'Assignment 2 of 3',done:1,total:3}},observation={owner:true,course:raw.course,phase};let rendered;
 const c={view:()=>({modern:true,host:{style:{}},root:{querySelector:()=>null}}),presentation:{host:{isConnected:true},render:state=>rendered=state,visibility:()=>{}},StudyAssignmentUI:{},document:{querySelector:()=>null,querySelectorAll:()=>[]},read:()=>raw,observation,acknowledged:true,leases:new Set(),lastPresence:0,retired:false};vm.createContext(c);vm.runInContext(code,c);c.compactOverlay();
 assert.equal(rendered.controls.stop,true);assert.equal(rendered.course.label,'Assignment 2 of 3');assert.equal(raw.controls.stop,false,'presentation must not turn stopped-adapter reports into running feedback');
}
const panel=fs.readFileSync('background/panel.js','utf8');assert(panel.includes("['player','starting','running','review','attention','submitting'].includes(courseRun.phase)"));assert(panel.includes("['review','attention','submitting'].includes(canvasMcGrawCourse.phase)?{stop:true}:{}"));
const manifest=JSON.parse(fs.readFileSync('manifest.json','utf8'));assert(manifest.content_scripts.some(entry=>entry.js.includes('content-scripts/canvas-map-submit.js')));
console.log('PASS terminal Course Auto presentation retains course progress/Stop without hiding adapter completion, plus MAP controller loading');
