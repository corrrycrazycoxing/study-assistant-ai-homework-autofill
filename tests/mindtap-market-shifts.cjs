const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function market(){
const transform=(e=0,f=0)=>({a:1,b:0,c:0,d:1,e,f,inverse(){return transform(-this.e,-this.f);},multiply(other){return transform(this.e+other.e,this.f+other.f);}});
let scrollFrames=0;const screenMatrix=()=>transform(0,scrollFrames?-700:0);
const offsets={Supply:0,Demand:0},slopes={Supply:-0.5,Demand:0.5},starts={Supply:300,Demand:150};
let clock=0,active=null,startX=0,startY=0,startOffset=0,moves=0,retain=true,snapTo=0,dragMode='vertical';const drops=[],overlay={style:{visibility:'visible'},getBoundingClientRect:()=>({left:800,right:980,top:20,bottom:780})};
const surface={tagName:'path',dispatchEvent(event){
 if(event.type.startsWith('pointer'))return true;
 assert.equal(event.which,1,'legacy primary-button handlers receive which=1');
 assert.equal(event.pageX,event.clientX);assert.equal(event.pageY,event.clientY);
 assert.equal(overlay.style.visibility,'visible','a nonoverlapping panel stays visible through the drag');
 if(event.type==='mousedown'){
  active=Object.keys(offsets).find(label=>Math.abs(event.clientY-(starts[label]+slopes[label]*(event.clientX-50-offsets[label])))<3)||null;
  startX=event.clientX;startY=event.clientY;startOffset=offsets[active]||0;
 }else if(event.type==='mousemove'){moves++;if(active&&retain){if(dragMode==='horizontal')offsets[active]=startOffset+event.clientX-startX;else{assert.equal(event.clientX,startX,'vertical widget receives its supported gesture');offsets[active]=startOffset+(startY-event.clientY)/slopes[active];}}}
 else if(event.type==='mouseup'){if(active){if(snapTo)offsets[active]=Math.round(offsets[active]/snapTo)*snapTo;drops.push({label:active,offset:offsets[active]});}active=null;}
 return true;
}};
const win={innerWidth:1000,innerHeight:800,getComputedStyle:n=>({display:'block',visibility:'visible',opacity:'1',strokeOpacity:'1',strokeWidth:'3',stroke:n.getAttribute('stroke')||'none'}),requestAnimationFrame(callback){clock+=16;if(scrollFrames)scrollFrames--;callback();},MouseEvent:class{constructor(type,values){this.type=type;Object.assign(this,values);}}};
win.PointerEvent=class{constructor(type,values){this.type=type;Object.assign(this,values);assert.equal(this.pointerType,'mouse');assert.equal(this.isPrimary,true);}};
const labelHit={tagName:'text',dispatchEvent(){throw Error('A curve label must never receive the drag');}};
const doc={defaultView:win,getElementById:()=>overlay,elementFromPoint(x){if(x>240&&x<290)return labelHit;return surface;}};
function node(tag,attrs={},text=''){
 return {tagName:tag,nodeType:1,isConnected:true,namespaceURI:'http://www.w3.org/2000/svg',ownerDocument:doc,parentElement:null,textContent:text,
 getAttribute:name=>attrs[name]??null,getClientRects:()=>[{}],closest:()=>null,getScreenCTM:screenMatrix,
 getBBox:()=>({x:Number(attrs.x)||0,y:(Number(attrs.y)||0)-5,width:text.length*5,height:10})};
}
const svg=node('svg',{width:'520',height:'440'});svg.scrollIntoView=options=>{assert.equal(options.behavior,'instant');scrollFrames=4;};
svg.contains=hit=>hit===surface||hit===labelHit;
svg.createSVGPoint=()=>({x:0,y:0,matrixTransform(m){return {x:this.x+m.e,y:this.y+m.f};}});
const texts=[node('text',{x:'270',y:'160'},'Supply'),node('text',{x:'265',y:'270'},'Demand'),node('text',{x:'30',y:'420'},'LOANABLE FUNDS (Billions of dollars)'),node('text',{x:'-100',y:'200'},'INTEREST RATE (Percent)')];
for(const text of texts.slice(0,2)){const original=text.getAttribute;const y=Number(original('y'));text.getAttribute=name=>name==='y'?String(y-slopes[text.textContent]*offsets[text.textContent]):original(name);text.getBBox=()=>({x:Number(original('x')),y:Number(text.getAttribute('y'))-5,width:text.textContent.length*5,height:10});}
const paths=Object.keys(offsets).map(label=>{
 const n=node('path',{stroke:label==='Supply'?'#ff9900':'#83acd3'}),get=n.getAttribute;
 n.getAttribute=name=>name==='d'?`M50,${starts[label]-slopes[label]*offsets[label]}L350,${starts[label]+slopes[label]*(300-offsets[label])}`:get(name);
 return n;
});[...paths,...texts].forEach(n=>n.parentElement=svg);
svg.querySelectorAll=selector=>selector==='text'?texts:selector==='path,line,polyline'?paths:[];
let delayedRevert=false;
const context={Date:{now:()=>clock},setTimeout(callback,ms){clock+=ms;if(delayedRevert)offsets.Supply=offsets.Demand=0;callback();}};vm.createContext(context);vm.runInContext(fs.readFileSync('shared/media.js','utf8'),context);vm.runInContext(fs.readFileSync('shared/mindtap-graph.js','utf8'),context);
const api=context.StudyMindTapGraph,prompt='You will not be graded on any changes you make to the graph. Scenario 1: Saving increases. Scenario 2: A tax credit is repealed. Scenario 3: A budget deficit grows.';
const graph=api.inspectCurves(svg,prompt);assert(graph,'visible straight supply/demand curves and numbered scenarios are recognized');
assert.equal(graph.mode,'curve-shifts');assert.equal(graph.scenarios.length,3);assert.equal(graph.referenceData.mode,'qualitative');
assert(!JSON.stringify(graph.referenceData).includes('geometry'),'DOM nodes and drawing geometry stay out of the AI prompt');
assert.equal(api.inspectCurves(svg,prompt.replace('not be graded','be graded')),null,'this adapter cannot modify a graded graph');
const plan=[{scenario:1,label:'Supply',direction:'right'},{scenario:2,label:'Demand',direction:'left'},{scenario:3,label:'Supply',direction:'left'}];
assert.equal(api.validate(plan,graph).length,3);
assert.throws(()=>api.validateCurvePlan(plan.slice(1),graph),/one curve shift/);
assert.throws(()=>api.validateCurvePlan([{...plan[0],direction:'up'},...plan.slice(1)],graph),/left\/right/);
assert.throws(()=>api.validateCurvePlan([{...plan[0],label:'Other'},...plan.slice(1)],graph),/visible curve/);
assert.throws(()=>api.validateCurvePlan([{...plan[0],scenario:2},...plan.slice(1)],graph),/numbered scenario/);

return {api,svg,offsets,paths,texts,doc,drops};
}
const first=market(),second=market(),api=first.api;
const old='Adjust the graph to show what happens in the new VR headset market.';
const newer='Now show the change in the market for older gaming consoles that is consistent with the following statement.';
const before={tagName:'svg',closest:()=>null,position:0};
const label=(text,position)=>({nodeType:1,isConnected:true,parentElement:null,ownerDocument:first.doc,getAttribute:()=>null,getClientRects:()=>[{}],closest:()=>null,textContent:text,position,children:[{textContent:text}],contains:()=>false,compareDocumentPosition(other){return other.position>position?4:2;}});
const a=label(old,1),b=label(newer,3);first.svg.position=2;second.svg.position=4;
const root={querySelectorAll:()=>[a,b]},prompt=old+' '+newer;
const chart=api.shiftAnswerTarget(root,[before,first.svg,second.svg],prompt);
assert.equal(chart?.mode,'curve-answers');assert.equal(chart.charts.length,2);assert.equal(chart.charts[1].svg,second.svg);assert.equal(chart.referenceData[1].instruction,newer);
const plan=[{scenario:1,label:'Demand',direction:'right'},{scenario:2,label:'Demand',direction:'left'}];
assert.equal(api.validate(plan,chart).length,2);
assert.throws(()=>api.validate(plan.slice(0,1),chart),/each market/);
assert.throws(()=>api.validate([...plan].reverse(),chart),/instruction order/);
assert.throws(()=>api.validate([{...plan[0],label:'Other'},plan[1]],chart),/visible curve/);
assert.throws(()=>api.validate([{...plan[0],direction:'up'},plan[1]],chart),/left\/right/);
assert.equal(api.shiftAnswerTarget(root,[before,first.svg],prompt),null,'missing second answer graph cannot silently select the first');
const calculator={tagName:'svg',position:2,closest:()=>({})};assert.equal(api.shiftAnswerTarget(root,[before,calculator,second.svg],prompt),null,'calculator is never edited');
const parent={...a,contains:node=>node===a};assert.equal(api.shiftAnswerTarget({querySelectorAll:()=>[parent,a,b]},[first.svg,second.svg],prompt)?.charts.length,2,'nested instruction containers resolve once per rendered instruction');
(async()=>{
 const receipt=await api.applyCurveAnswers(chart,plan,()=>true);assert.equal(receipt.completed,2);assert(first.offsets.Demand>0);assert(second.offsets.Demand<0);assert.equal(first.offsets.Supply,0);assert.equal(second.offsets.Supply,0);assert(api.curveAnswersRetained(chart,receipt),'all completed market shifts stay in place');assert.equal(first.drops.length,1);assert.equal(second.drops.length,1,'separate market graphs are never reset as demonstrations');
 assert.throws(()=>api.validate(plan,api.shiftAnswerTarget(root,[first.svg,second.svg],prompt)),/already contain/);
 const partial={...chart,populated:false,partial:true};assert.throws(()=>api.validate(plan,partial),/remaining graphs manually/);
 second.offsets.Demand=0;assert.equal(api.curveAnswersRetained(chart,receipt),false,'a reverted second graph cannot pass final validation');
 await assert.rejects(api.applyCurveAnswers(chart,plan,()=>false),/Stopped|changed/);
 console.log('PASS multiple market instruction targeting, italic wording, exact complete shift plans, independent native gestures, preserved placements and per-graph retention');
})().catch(error=>{console.error(error);process.exitCode=1;});
