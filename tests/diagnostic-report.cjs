'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const helper=fs.readFileSync('shared/diagnostics.js','utf8');
const popup=fs.readFileSync('popup/diagnostics.js','utf8');
function node(tag, attrs={}, children=[], options={}){
  return {
    nodeType:1,tagName:tag,id:attrs.id,childNodes:children,classList:(attrs.class||'').split(' '),
    namespaceURI:options.svg?'http://www.w3.org/2000/svg':'http://www.w3.org/1999/xhtml',
    getAttribute:key=>attrs[key]??null,getClientRects:()=>options.invisible?[]:[{}],
    matches:selector=>selector.includes('input[type="hidden"]')&&tag==='input'&&attrs.type==='hidden'||
      selector.includes('input[type="password"]')&&tag==='input'&&attrs.type==='password',
    contains:other=>children.some(child=>child===other||child.contains?.(other)),
    value:'private-input-value',disabled:false
  };
}
const text=textContent=>({nodeType:3,textContent});
const line=node('path',{d:'M50,130L370,290',stroke:'#83acd3',onload:'executable-content'},[],{svg:true});
const graph=node('svg',{viewBox:'0 0 500 400'},[node('g',{transform:'matrix(1,0,0,1,0,1)'},[line],{svg:true}),node('text',{x:'30',y:'80'},[text('Money supply')],{svg:true})],{svg:true});
const inner=node('div',{},[node('select',{},[node('option',{value:'underlying-option-id'},[text('Visible option')])])]);
const root=node('div',{id:'private-identity',class:'q4-problem'},[
  graph,inner,node('p',{},[text('Sample question jane@example.com token=fake-auth-value https://example.com/?s=private-url')]),
  node('script',{},[text('script-content')]),
  node('input',{type:'hidden',value:'hidden-token'}),node('input',{type:'password',value:'password-value'}),
  node('p',{},[text('hidden-node-value')],{invisible:true}),
  node('div',{contenteditable:'true'},[text('private-editable-value')]),
  node('input',{type:'range',min:'0',max:'12',step:'0.5'})
]);
const ctx={
  URL,location:{href:'https://aplia.apps.ng.cengage.com/af/servlet/quiz?secret=bad'},
  document:{querySelectorAll:()=>[root,inner]},
  getComputedStyle:()=>({display:'block',visibility:'visible',opacity:'1'})
};
vm.runInNewContext(helper,ctx);
const D=ctx.StudyDiagnostics;
const convert=value=>JSON.parse(JSON.stringify(value));
const report=D.capture();
assert.equal(report.rootFound,true);
assert.equal(report.questionStructure.length,1,'nested roots are not duplicated');
assert.deepEqual(convert(report.controlTypes),{select:1,contenteditable:1,range:1});
assert.equal(report.graphs[0].shapes.path,1);
assert.match(JSON.stringify(report),/M50,130L370,290/);
assert.match(JSON.stringify(report),/matrix\(1,0,0,1,0,1\)/);
assert.doesNotMatch(JSON.stringify(report),/Money supply|Sample question|Visible option|private-|executable-content|password-value|hidden-token/);
const detailed=JSON.stringify(D.capture({includeContent:true}));
assert.match(detailed,/Sample question \[email\] \[credential\] \[link\]/);
assert.match(detailed,/Visible option/);
assert.doesNotMatch(detailed,/password-value|hidden-token|script-content|hidden-node-value|private-editable-value|underlying-option-id|onload|private-url/);
assert.equal(D.platform('https://canvas.example.edu/private',['https://canvas.example.edu']),'canvas');
assert.equal(D.platform('https://chatgpt.com/c/private'),null);
const status=D.state({platform:'mindtap',status:'Placement was not retained for Jane',preview:'Private preview',diagnosticStages:[{event:'viewport'},{event:'private-free-text'}]});
assert.deepEqual(convert(status.stages),[{event:'viewport'},{event:'other'}]);
assert.equal(status.issue,'placement-not-retained');
assert.doesNotMatch(JSON.stringify(status),/Jane|Private preview/);

async function verifyExport(){
  const ids=['source','review','preview','reviewed','download','prepare','status','refresh','content'];
  const elements=Object.fromEntries(ids.map(id=>[id,{
    value:'',textContent:'',checked:false,disabled:false,hidden:true,replaceChildren(){},append(){}
  }]));
  const calls=[],downloads=[];
  const tab={id:3,url:'https://canvas.csuchico.edu/courses/1',title:'Private course title'};
  const reportUrl={createObjectURL:blob=>{downloads.push(blob);return 'blob:example';},revokeObjectURL(){}};
  const chrome={
    runtime:{getManifest:()=>({version:'3.0.1'})},
    tabs:{get:async()=>tab,query:async()=>[tab]},
    storage:{
      sync:{get:async()=>({canvasOrigins:[],platformSettings:{mindtap:{includePictures:false,notebookUrl:'private-notebook'}}})},
      session:{get:async key=>key==='pageStates'?{pageStates:{
        one:{tab:3,documentId:'frame-a',updated:Date.now(),platform:'mindtap',status:'Incorrect answer',preview:'Attempt with secret=abc'},
        two:{tab:4,updated:Date.now(),status:'Unrelated tab'}
      }}:{}}
    },
    scripting:{executeScript:async request=>{
      calls.push(request);
      if(request.target.allFrames)throw Error('Missing permission on third-party frame');
      if(request.files)return [{documentId:request.target.documentIds?.[0]||'top'}];
      return request.target.documentIds[0]==='frame-a'?[{documentId:'frame-a',result:D.capture(request.args[0])}]:[];
    }}
  };
  const sandbox={chrome,StudyDiagnostics:D,URL:reportUrl,Blob,setTimeout:()=>{},location:{hash:''},navigator:{userAgent:'Chrome/133.0'},
    document:{getElementById:id=>elements[id],createElement:()=>({click(){}})}};
  await vm.runInNewContext(popup,sandbox);
  elements.source.value='3';
  await elements.prepare.onclick();
  let exported=JSON.parse(elements.preview.value);
  assert.equal(exported.frames[0].platform,'mindtap','publisher iframe stays in Canvas-owned report');
  assert.equal(exported.states.length,1);
  assert.equal(exported.states[0].preparedAnswerPreview,undefined);
  assert.doesNotMatch(elements.preview.value,/Private course title|private-notebook|Unrelated tab|frame-a/);
  elements.download.onclick();
  assert.equal(downloads.length,0);
  elements.content.checked=true;
  elements.content.onchange();
  assert.equal(elements.preview.value,'','switching options invalidates previous review');
  await elements.prepare.onclick();
  exported=JSON.parse(elements.preview.value);
  assert.equal(exported.states[0].preparedAnswerPreview,'Attempt with [credential]');
  elements.reviewed.checked=true;
  elements.reviewed.onchange();
  elements.preview.value=elements.preview.value.replace('Sample question','Edited sample');
  elements.preview.oninput();
  elements.download.onclick();
  assert.equal(downloads.length,0,'edits require another explicit review');
  elements.reviewed.checked=true;
  elements.reviewed.onchange();
  elements.download.onclick();
  assert.equal(await downloads[0].text(),elements.preview.value);
  assert.ok(calls.every(call=>call.target.tabId===3));
}
verifyExport().then(()=>console.log('PASS diagnostic report scope, credential exclusions, optional content, frame fallback and exact reviewed download'),error=>{console.error(error);process.exitCode=1;});
