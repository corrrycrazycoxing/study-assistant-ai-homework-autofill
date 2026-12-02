const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const selectors={tasks:'.q4-task',extra:'input[type="range"],[role="slider"],[draggable="true"],canvas,iframe,[contenteditable="true"],input[type="file"],video,audio'};
function element(tag,{text='',matches=[],children=[],queries={}}={}){
 return {nodeType:1,tagName:tag,isConnected:true,textContent:text,childNodes:children.length?children:[{nodeType:3,textContent:text}],getClientRects:()=>[{}],closest:()=>null,matches:s=>matches.some(m=>s.split(',').includes(m)),querySelectorAll:s=>queries[s]||[],querySelector:s=>(queries[s]||[])[0]||null,contains(node){return this===node||children.some(child=>child===node||child.contains?.(node));}};
}
const answer=element('INPUT',{text:'SECRET ANSWER',matches:['input']});
const prompt=element('DIV',{children:[{nodeType:3,textContent:'Plot the graph'},answer]});
const canvas=element('CANVAS',{matches:['canvas']}),svg=element('SVG');
const part=element('DIV',{children:[canvas,svg],queries:{'.q4-prompt':[prompt],[selectors.extra]:[canvas],svg:[svg]}});
const field=element('INPUT'),supported=element('DIV',{children:[field]});
const source=element('DIV',{children:[prompt]});
const root=element('SECTION',{queries:{[selectors.tasks]:[part,supported],'.q4-container-root':[source],'.msp-step-title,.msp-progress,[class*="step-label"]':[element('DIV',{text:'STEP 1 of 2'})]}});
const c={URL,location:{href:'https://aplia.apps.ng.cengage.com/af/servlet/quiz?quiz_action=takeQuiz&quiz_probGuid=Q123456789'},StudyMedia:{drawn:()=>true}};vm.createContext(c);vm.runInContext(fs.readFileSync('shared/mindtap-inspector.js','utf8'),c);
const read=()=>({fields:[{kind:'number',el:field}],manualGraph:true,graph:null,incomplete:false});
const receipt=c.StudyMindTapInspector.capture(root,read);
assert.equal(receipt.guid,'Q123456789');assert.equal(receipt.parts.length,2);assert(receipt.parts[0].issues.includes('Canvas / hotspot integration needed'));assert(receipt.parts[0].issues.includes('Unrecognized editable graph integration needed'));assert.equal(receipt.parts[1].types[0],'number');assert.equal(receipt.parts[1].issues.length,0);assert.match(receipt.limitations[0],/Later steps/);assert(!JSON.stringify(receipt).includes('SECRET ANSWER'),'prompt excerpts strip answer controls');
const failure=c.StudyMindTapInspector.capture(root,()=>{throw Error('Unsupported answer control');});assert.match(failure.parts[0].issues.join(' '),/Reader could not inspect/);
assert(!/\.click\(|\.value\s*=|mindtapQuestion|Grade It Now|Save & Continue/.test(fs.readFileSync('shared/mindtap-inspector.js','utf8')),'scanner has no AI, fill, save or grade actions');
console.log('PASS MindTap capture: exact part ownership, recognized fields, missing graphs/canvas, reader exceptions, gated-step limits and answer-free prompt excerpts');
