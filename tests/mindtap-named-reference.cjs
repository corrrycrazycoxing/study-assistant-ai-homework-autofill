const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
// Reduced rendered geometry captured from Chapter 20 Q3, activity
// 2940186093 / Q4PLC0A801010000009ab8a040060000. No player internals.
const matrix={inverse(){return this;},multiply(){return this;}};
const doc={defaultView:{getComputedStyle:n=>({display:'block',visibility:'visible',opacity:'1',strokeWidth:'3',strokeOpacity:'1',stroke:n.attrs.stroke||'none',fill:n.attrs.fill||'none',...n.style})}};
function node(tag,attrs={},text='',box){return {tagName:tag,nodeType:1,isConnected:true,namespaceURI:'http://www.w3.org/2000/svg',ownerDocument:doc,parentElement:null,textContent:text,attrs,style:{},getAttribute:k=>attrs[k]??null,getClientRects:()=>[{}],closest:()=>null,getScreenCTM:()=>matrix,getBBox:()=>box||{x:+attrs.x||0,y:(+attrs.y||0)-5,width:text.length*5,height:10}};}
const svg=node('svg',{width:'520',height:'440'});svg.createSVGPoint=()=>({x:0,y:0,matrixTransform(){return {x:this.x,y:this.y};}});
const texts=[...Array.from({length:9},(_,i)=>node('text',{x:String(50+40*i),y:'386'},String(100*i))),...Array.from({length:9},(_,i)=>node('text',{x:'28',y:String(50+40*i)},String(170-10*i))),node('text',{x:'296',y:'289'},'AD'),node('text',{x:'180',y:'160'},'X'),node('text',{x:'260',y:'240'},'Y'),node('text',{x:'-33.5',y:'213'},'PRICE LEVEL'),node('text',{x:'135',y:'403'},'OUTPUT (Billions of dollars)')];
const curve=node('path',{stroke:'#83acd3',fill:'none',d:'M370.00007999999997,370.00008L49.99992,49.999919999999975'});
const points=[node('path',{stroke:'#ffffff',fill:'#333333'},'',{x:162,y:162,width:16,height:16}),node('path',{stroke:'#ffffff',fill:'#333333'},'',{x:242,y:242,width:16,height:16})];
let elements=[...texts,curve,...points];elements.forEach(n=>n.parentElement=svg);
svg.querySelectorAll=s=>s==='text'?elements.filter(n=>n.tagName==='text'):s==='path,line,polyline'||s==='circle,rect,path,polygon'?elements.filter(n=>n.tagName==='path'):[];
const c={};vm.createContext(c);vm.runInContext(fs.readFileSync('shared/media.js','utf8'),c);vm.runInContext(fs.readFileSync('shared/mindtap-graph.js','utf8'),c);
const read=()=>c.StudyMindTapGraph.readReference(svg),data=read();assert(data,'AD curve plus named X/Y markers is readable');
assert.equal(data.series.length,1);assert.equal(data.series[0].label,'AD');
assert.deepEqual(JSON.parse(JSON.stringify(data.namedPoints)),[{label:'X',x:300,y:140},{label:'Y',x:500,y:120}]);
assert(!data.axisLabels.includes('X')&&!data.axisLabels.includes('Y'),'marker labels are neither axes nor extra curves');
assert.equal(c.StudyMindTapGraph.shiftAnswerTarget({querySelectorAll:()=>[]},[svg],'The graph below shows aggregate demand.'),null,'a static AD reference never becomes a shift target');
const original=JSON.stringify(data);points[0].style.opacity='0';assert.equal(read(),null,'a label without a visible marker cannot fabricate coordinates');delete points[0].style.opacity;
elements.push(node('path',{fill:'#333333'},'',{x:163,y:162,width:16,height:16}));assert.equal(read(),null,'ambiguous adjacent markers fail conservatively');elements.pop();
texts.find(n=>n.textContent==='Y').textContent='X';assert.equal(read(),null,'duplicate point names fail');texts.findLast(n=>n.textContent==='X').textContent='Y';
assert.equal(JSON.stringify(read()),original,'failed readings never mutate reference data');
const savedElements=elements;elements=elements.filter(n=>!points.includes(n)&&!['X','Y'].includes(n.textContent));const lineLabel=texts.find(n=>n.textContent==='AD');lineLabel.textContent='D';assert.equal(read()?.series[0].label,'D','a lone letter without a point marker remains a valid curve label');lineLabel.textContent='AD';elements=savedElements;
(async()=>{
 const messages=[],nodes=new Map(),source=fs.readFileSync('content-scripts/mindtap.js','utf8');
 const q={settings:{pacingMode:'instant',includePictures:false},pending:null,answer:null,correction:null,running:false,entryStarted:false,timer:null,editable:()=>true,crypto:{randomUUID:()=> 'named-reference'},StudyConfig:{clearPreview(){}},StudySecurity:{redact:v=>v},ui:{getElementById:id=>{if(!nodes.has(id))nodes.set(id,{});return nodes.get(id);}},say(){},setTimeout:()=>1,StudyMedia:{capture(){throw Error('No picture capture should be needed');}},chrome:{runtime:{sendMessage:async m=>{messages.push(m);return {received:true};}}}};
 vm.createContext(q);vm.runInContext(source.slice(source.indexOf('  async function request('),source.indexOf('  const pacer=')),q);
 const field={key:'f0',kind:'dropdown',label:'Effect',options:['interest-rate','exchange-rate']};
 await q.request({text:'Why the aggregate demand curve slopes downward. Moving from X to Y.',fields:[field],unansweredFields:[field],answeredFields:[],hasDiagram:true,needsPicture:false,needsGraphReference:true,referenceData:[data],securitySnapshot:{snapshotHash:'named-reference'}});
 assert.equal(messages.length,1);assert(messages[0].prompt.includes('"namedPoints":[{"label":"X","x":300,"y":140},{"label":"Y","x":500,"y":120}]'));assert.equal(messages[0].imageToken,undefined);
 console.log('PASS native AD reference X/Y marker coordinates, conservative ambiguity guards and production request without pictures');
})().catch(e=>{console.error(e);process.exitCode=1;});
