const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const description='The graph shows a bowed-outward production possibilities frontier (P P F). Butter on the horizontal axis and guns on the vertical axis. Point B lies inside the P P F. Points C and D lie on the P P F. Point A lies outside the P P F.';
let text=description,interactive=false,drawn=true,foreign=false,ref='q4-graph-desc-graph8759',inExplanation=false;
const node={get textContent(){return text;},closest:()=>null};
const container={getAttribute:name=>name==='aria-labelledby'?ref:null,contains:n=>n===node&&!foreign,closest:()=>inExplanation?{}:null,querySelectorAll:()=>interactive?[{}]:[]};
const svg={closest:()=>container,ownerDocument:{getElementById:id=>id==='q4-graph-desc-graph8759'?node:null}};
const ctx={StudyMedia:{drawn:()=>drawn}};vm.createContext(ctx);vm.runInContext(fs.readFileSync('shared/mindtap-graph.js','utf8'),ctx);
const read=()=>ctx.StudyMindTapGraph.readDescription(svg,{allowQualitative:true});
assert.equal(ctx.StudyMindTapGraph.readDescription(svg),null,'description fallback must be explicitly allowed for qualitative reference questions');
const result=read();assert.equal(result.mode,'described-reference');assert.equal(result.description,description);assert(!('points' in result),'authored descriptions never manufacture coordinates or line endpoints');
text='Production possibilities frontier';assert.equal(read(),null,'an image title alone is not readable chart data');
text='The following graph shows a production possibilities frontier. Refer to the chart to answer the question.';assert.equal(read(),null,'generic descriptions lacking chart relationships stay on the picture path');text=description;
interactive=true;assert.equal(read(),null,'a native plotting/dragging control cannot be treated as reference-only');interactive=false;
drawn=false;assert.equal(read(),null,'a hidden chart cannot authorize a reference answer');drawn=true;
foreign=true;assert.equal(read(),null,'cross-question/external description nodes are rejected');foreign=false;
ref='missing';assert.equal(read(),null,'broken accessibility references require picture fallback');ref='q4-graph-desc-graph8759';
inExplanation=true;assert.equal(read(),null,'review explanations cannot become question reference data');inExplanation=false;
const source=fs.readFileSync('content-scripts/mindtap.js','utf8');
const graphBlock=source.slice(source.indexOf('    const graphics=StudyMedia.graphics('),source.indexOf('    StudyConfig.assignLabels(',source.indexOf('    const graphics=StudyMedia.graphics(')));
const choiceFields=[{kind:'dropdown',options:['increases','decreases']},{kind:'checkbox',options:['A','B','C','D']},{kind:'checkbox',options:['A','B','C','D']}];
function pipeline(fields,{plot=false,hasDescription=true}={}){
 const c={root:{querySelectorAll:()=>[]},fields,text:'The following graph shows a production possibilities frontier. Check all that apply.',StudyMedia:{graphics:()=>[svg],drawn:()=>true},StudyMindTapFields:{requiresManualGraph:()=>plot},StudyMindTapGraph:{readReference:()=>null,readDescription:(g,options)=>hasDescription?ctx.StudyMindTapGraph.readDescription(g,options):null}};
 vm.createContext(c);vm.runInContext(graphBlock+'globalThis.data={referenceData,needsPicture,isPlot};',c);return c.data;
}
assert.equal(pipeline(choiceFields).needsPicture,false,'actual adapter graph branch reads this curved PPF without picture mode');
assert.equal(pipeline([...choiceFields,{kind:'number'}]).needsPicture,true,'description alone never authorizes numeric graph answers');
assert.equal(pipeline([{kind:'dropdown',options:['20%','40%']}]).needsPicture,true,'numeric dropdown choices still require measured chart data or pictures');
assert.equal(pipeline(choiceFields,{plot:true}).needsPicture,true,'plotting prompts do not become read-only because a description exists');
assert.equal(pipeline(choiceFields,{hasDescription:false}).needsPicture,true,'unreadable geometry without a useful description retains the original guard');
(async()=>{
 const sent=[],nodes=new Map(),fields=choiceFields.map((field,i)=>({...field,key:'f'+i,label:'Question row '+i}));
 const c={settings:{pacingMode:'normal',includePictures:false},pending:null,answer:null,correction:null,running:false,entryStarted:false,timer:null,editable:()=>true,crypto:{randomUUID:()=> 'described-ref'},StudyConfig:{clearPreview(){}},StudySecurity:{redact:v=>v},ui:{getElementById:id=>{if(!nodes.has(id))nodes.set(id,{});return nodes.get(id);}},say(){},setTimeout:()=>1,StudyMedia:{capture:()=>{throw Error('This qualitative chart must not request a screenshot.');}},chrome:{runtime:{sendMessage:async message=>{sent.push(message);return {received:true};}}}};
 vm.createContext(c);vm.runInContext(source.slice(source.indexOf('  async function request('),source.indexOf('  const pacer=')),c);
 await c.request({text:'The following graph shows the frontier. Check all that apply.',fields,unansweredFields:fields,answeredFields:[],hasDiagram:true,needsPicture:false,referenceData:[result],needsGraphReference:true,securitySnapshot:{snapshotHash:'description'}});
 assert.equal(sent.length,1);const message=sent[0];assert.equal(message.type,'mindtapQuestion');assert.equal(message.imageToken,undefined);assert(message.prompt.includes(description));assert(message.prompt.includes('"type":"checkbox"'));assert(message.prompt.includes('no calibrated numeric geometry'));assert(!message.prompt.includes('endpoints describe straight line segments'),'a bowed reference curve never receives the straight-line interpolation instruction');assert(message.prompt.includes('do not return graph points'));assert(message.prompt.includes('return null for that field'),'missing facts are explicitly left unanswered');
 console.log('PASS MindTap described reference charts: live PPF accessibility structure, checkbox/choice request, no screenshot, no invented geometry, numeric/editable/hidden/missing/foreign references rejected');
})().catch(error=>{console.error(error);process.exitCode=1;});
