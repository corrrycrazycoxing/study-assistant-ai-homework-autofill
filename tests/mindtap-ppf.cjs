const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const matrix={a:1,b:0,c:0,d:1,e:0,f:0,inverse(){return this;},multiply(m){return m;}};
let curve='M50,210C154,210,210,266,210,370',retain=true,wrongPivot=false,moveCount=0,stopped=false;
const overlays=['mindtap-assistant-panel','study-assignment-ui'].map(id=>({id,style:{visibility:id==='study-assignment-ui'?'visible':''}}));
const win={innerWidth:900,innerHeight:800,getComputedStyle:n=>({display:'block',visibility:'visible',opacity:n.attrs?.opacity??'1',stroke:n.attrs?.stroke||'none'}),requestAnimationFrame:fn=>fn(),MouseEvent:class{constructor(type,data){this.type=type;Object.assign(this,data);}}};
const doc={defaultView:win,getElementById:id=>overlays.find(n=>n.id===id)};
function node(tag,attrs={},text=''){
 return {tagName:tag,namespaceURI:'http://www.w3.org/2000/svg',isConnected:true,nodeType:1,attrs,ownerDocument:doc,textContent:text,parentElement:null,getAttribute:n=>attrs[n]??null,getClientRects:()=>[{}],closest:()=>null,getScreenCTM:()=>matrix,getBBox:()=>({x:+attrs.x||0,y:+attrs.y||0,width:10,height:10})};
}
const svg=node('svg',{width:'520',height:'440'});svg.scrollIntoView=()=>{};svg.createSVGPoint=()=>({x:0,y:0,matrixTransform(){return {x:this.x,y:this.y};}});
const blue=node('path',{stroke:'#83acd3',opacity:'1','clip-path':'url(#blue)',d:curve}),grey=node('path',{stroke:'#e8e8e8',opacity:'1','clip-path':'url(#original)',d:curve});const get=blue.getAttribute;blue.getAttribute=name=>name==='d'?curve:get(name);
const legend=node('path',{stroke:'#777777',d:'M438,55C452,55,466,70,466,85'});
const axes=[node('path',{stroke:'#666666',d:'M50,370L370,370'}),node('path',{stroke:'#666666',d:'M50,50L50,370'})];
const labels=[node('text',{x:440,y:106},'PPF'),node('text',{x:160,y:403},'Quantity of Industrial Output'),node('text',{x:0,y:200},'Cleanliness of Environment')];
let paths=[blue,grey,legend,...axes];svg.querySelectorAll=s=>s==='path'?paths:s==='text'?labels:[];svg.contains=target=>target===surface;
let down=null,last=null;
const surface={dispatchEvent(e){
 assert(overlays.every(n=>n.style.visibility==='hidden'),'both floating overlays are hidden while interacting');assert.equal(e.which,1);
 if(e.type==='mousedown'){down={x:e.clientX,y:e.clientY};last=down;}
 if(e.type==='mousemove'){moveCount++;last={x:e.clientX,y:e.clientY};}
 if(e.type==='mouseup'&&down&&retain){
  const data=/^M([^,]+),([^C]+)C([^,]+),([^,]+),([^,]+),([^,]+),([^,]+),([^,]+)$/.exec(curve).slice(1).map(Number),dx=last.x-down.x,dy=last.y-down.y;
  if(Math.abs(down.x-50)<1){data[1]+=dy;data[3]+=dy;data[5]+=dy*.65;if(wrongPivot)data[6]+=20;}
  else {data[2]+=dx*.65;data[4]+=dx;data[6]+=dx;}
  curve=`M${data[0]},${data[1]}C${data[2]},${data[3]},${data[4]},${data[5]},${data[6]},${data[7]}`;down=null;
 }
 return true;
}};
doc.elementFromPoint=()=>surface;
const c={StudyMedia:{drawn:n=>n?.isConnected!==false&&n?.attrs?.opacity!=='0'},setTimeout:fn=>fn()};vm.createContext(c);vm.runInContext(fs.readFileSync('shared/mindtap-graph.js','utf8'),c);const api=c.StudyMindTapGraph,prompt='Show what happens to the production possibilities frontier (PPF) if new technology develops that makes cleaning the air cheaper.';
const inspect=()=>api.inspectPpf(svg,prompt),plan=[{label:'PPF',x:'unchanged',y:'increase'}],reset=()=>{curve='M50,210C154,210,210,266,210,370';retain=true;wrongPivot=false;stopped=false;};
(async()=>{
 const graph=inspect();assert(graph,'the observed curved PPF is recognized without numeric tick labels');assert.equal(graph.populated,false);assert.equal(graph.referenceData.yAxis,'Cleanliness of Environment');assert.equal(graph.referenceData.xAxis,'Quantity of Industrial Output');assert(!JSON.stringify(graph.referenceData).includes('points'),'pixel geometry stays out of the AI prompt');
 assert.equal(api.inspectPpf(svg,'Read this graph and select a word.'),null,'reference-only diagrams are never edited');
 assert.throws(()=>api.validatePpf([{label:'PPF',x:120,y:80}],graph),/intercept changes/);assert.throws(()=>api.validatePpf([{label:'PPF',x:'unchanged',y:'unchanged'}],graph),/manual review/);assert.throws(()=>api.validatePpf([{...plan[0],points:[]}],graph),/intercept changes/);
 const receipt=await api.applyPpf(graph,plan,()=>true);assert(moveCount>=32);assert(receipt.placed);assert.equal(inspect().points[3].x,210,'horizontal intercept stays fixed during a y pivot');assert(inspect().points[0].y<210);assert(api.ppfRetained(inspect(),receipt));assert.equal(inspect().populated,true,'existing changed geometry is protected');assert.throws(()=>api.validatePpf(plan,inspect()),/already contains/);assert.deepEqual(overlays.map(n=>n.style.visibility),['','visible']);
 curve=grey.attrs.d;assert(!api.ppfRetained(inspect(),receipt),'a reverted graph is never reported as retained');
 reset();retain=false;await assert.rejects(api.applyPpf(inspect(),plan,()=>true),/did not retain/);assert.deepEqual(overlays.map(n=>n.style.visibility),['','visible']);
 reset();wrongPivot=true;await assert.rejects(api.applyPpf(inspect(),plan,()=>true),/did not retain/,'moving the other intercept incorrectly is rejected');
 reset();await assert.rejects(api.applyPpf(inspect(),plan,()=>false),/changed|Stopped/);assert.equal(curve,grey.attrs.d);
 reset();let checks=0;await assert.rejects(api.applyPpf(inspect(),plan,()=>++checks<10),/Stopped/);assert.deepEqual(overlays.map(n=>n.style.visibility),['','visible'],'Stop restores overlay visibility');
 reset();const other=await api.applyPpf(inspect(),[{label:'PPF',x:'increase',y:'decrease'}],()=>true);assert(api.ppfRetained(inspect(),other));assert(inspect().points[3].x>210);assert(inspect().points[0].y>210);
 reset();paths=[...paths,node('path',{stroke:'#ff9900','clip-path':'url(#second)',d:'M50,190C140,190,200,240,200,370'})];const alternate={...svg,querySelectorAll:svg.querySelectorAll};assert.equal(api.inspectPpf(alternate,prompt),null,'multiple editable colored curves are ambiguous');paths.pop();
 labels.push(node('text',{x:50,y:390},'10'));assert.equal(inspect(),null,'numeric PPF charts need a calibrated adapter');labels.pop();
 console.log('PASS native curved PPF: axes, original/changed geometry, qualitative plans, independent intercept drags, retention, no overwrite, Stop, reverted/wrong pivots and ambiguous/numeric chart rejection');
})().catch(error=>{console.error(error);process.exitCode=1;});
