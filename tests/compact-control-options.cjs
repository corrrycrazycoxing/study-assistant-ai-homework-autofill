const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('shared/pacing.js','utf8'),code=source.slice(source.indexOf('  function bindControlOptions('),source.indexOf('  function create('));
function fixture(platform='mcgraw'){
 let inputs=[],fail=false;const data={platformSettings:{mcgraw:{randomConfidence:false,showExplanation:true},pearson:{preferNotebook:true}},pacingSettings:{pacingMode:'human'}},settings={randomConfidence:false,showExplanation:true,pacingMode:'human'},note={};
 const box={set innerHTML(html){inputs=[...html.matchAll(/data-run-option="(\w+)"/g)].map(m=>({dataset:{runOption:m[1]},checked:false}));},querySelectorAll:()=>inputs};
 const root={getElementById:id=>id==='control-options'?box:id==='controls-menu'?{append(){}}:note};
 const ctx={document:{createElement:()=>({})},chrome:{storage:{sync:{get:async()=>structuredClone(data),set:async values=>{if(fail)throw Error('Failed');Object.assign(data,structuredClone(values));}}}}};vm.createContext(ctx);vm.runInContext(code,ctx);const binding=ctx.bindControlOptions(root,platform,()=>settings);
 return {data,settings,note,binding,input:key=>inputs.find(input=>input.dataset.runOption===key),fail:()=>{fail=true;}};
}
(async()=>{
 const f=fixture();assert(f.input('randomConfidence'));assert.equal(f.input('showExplanation').checked,true);f.input('randomConfidence').checked=true;await f.input('randomConfidence').onchange();assert.equal(f.data.platformSettings.mcgraw.randomConfidence,true);assert.equal(f.data.platformSettings.pearson.preferNotebook,true);assert.equal(f.settings.pacingMode,'human');assert.equal(f.data.pacingSettings.pacingMode,'human');assert.match(f.note.textContent,/Saved/);
 f.input('pauseBeforeSubmit').checked=true;f.input('includePictures').checked=true;await Promise.all([f.input('pauseBeforeSubmit').onchange(),f.input('includePictures').onchange()]);assert.equal(f.data.platformSettings.mcgraw.pauseBeforeSubmit,true);assert.equal(f.data.platformSettings.mcgraw.includePictures,true);
 f.data.platformSettings.mcgraw.randomConfidence=false;f.settings.randomConfidence=false;f.binding.render();assert.equal(f.input('randomConfidence').checked,false);
 f.fail();f.input('randomConfidence').checked=true;await f.input('randomConfidence').onchange();assert.equal(f.input('randomConfidence').checked,false);assert.equal(f.input('randomConfidence').disabled,false);assert.match(f.note.textContent,/Could not save/);assert.equal(fixture('pearson').input('randomConfidence'),undefined);
 const mt=fixture('mindtap');assert.equal(mt.input('autoSubmitAssignments').checked,false);mt.input('autoSubmitAssignments').checked=true;await mt.input('autoSubmitAssignments').onchange();assert.equal(mt.data.platformSettings.mindtap.autoSubmitAssignments,true);assert.equal(mt.input('skipQuestionErrors').checked,false);mt.input('skipQuestionErrors').checked=true;await mt.input('skipQuestionErrors').onchange();assert.equal(mt.data.platformSettings.mindtap.skipQuestionErrors,true);assert.equal(fixture('pearson').input('autoSubmitAssignments'),undefined);
 assert(source.includes('aria-controls="controls-menu"'));assert(source.includes("controlsMenu.hidden=!controlsMenu.hidden"));
 console.log('PASS compact Controls options: platform-specific saved toggles, shared settings parity, concurrent updates, errors and pace preservation');
})().catch(error=>{console.error(error);process.exitCode=1;});

assert(source.includes(".control-menu{color:#e5eaff;background:#171b27;opacity:1;"),"Controls has an opaque background and explicit foreground");assert(source.includes(".control-menu label{color:#e5eaff;"),"labels must not inherit MindTap dark-on-dark text");
