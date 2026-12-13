const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function market({aggregate=false,numeric=false,lras=false,single=false}={}){
const supply=aggregate?'AS':'Supply',demand=aggregate?'AD':'Demand';let lrasX=178;
const transform=(e=0,f=0)=>({a:1,b:0,c:0,d:1,e,f,inverse(){return transform(-this.e,-this.f);},multiply(other){return transform(this.e+other.e,this.f+other.f);}});
let scrollFrames=0;const screenMatrix=()=>transform(0,scrollFrames?-700:0);
const offsets={[supply]:0,[demand]:0},slopes={[supply]:numeric?-1:-0.5,[demand]:numeric?1:0.5},starts={[supply]:numeric?(lras?370:374):300,[demand]:numeric?50:150};
let afterDrop=()=>{};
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
 else if(event.type==='mouseup'){if(active){if(snapTo)offsets[active]=Math.round(offsets[active]/snapTo)*snapTo;drops.push({label:active,offset:offsets[active]});afterDrop(offsets,drops);}active=null;}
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
const texts=[node('text',{x:numeric?'299.7':'270',y:numeric?'97.8':'160'},supply),node('text',{x:numeric?'299.2':'265',y:numeric?'292.2':'270'},demand),node('text',{x:'30',y:'420'},'LOANABLE FUNDS (Billions of dollars)'),node('text',{x:'-100',y:'200'},'INTEREST RATE (Percent)')];
for(const text of texts.slice(0,2)){const original=text.getAttribute;const y=Number(original('y'));text.getAttribute=name=>name==='y'?String(y-slopes[text.textContent]*offsets[text.textContent]):original(name);text.getBBox=()=>({x:Number(original('x')),y:Number(text.getAttribute('y'))-5,width:text.textContent.length*5,height:10});}
const paths=Object.keys(offsets).map(label=>{
 const n=node('path',{stroke:label===supply?'#ff9900':'#83acd3'}),get=n.getAttribute;
 n.getAttribute=name=>name==='d'?`M50,${starts[label]-slopes[label]*offsets[label]}L${numeric?(lras?370:374):350},${starts[label]+slopes[label]*((numeric?(lras?320:324):300)-offsets[label])}`:get(name);
 return n;
});if(numeric){
 for(let i=0;i<=(lras?5:6);i++){texts.push(node('text',{x:String(50+(lras?64:54)*i),y:'390'},String(lras?20+2*i:100*i)));texts.push(node('text',{x:'28',y:String(50+(lras?64:54)*i)},String(lras?150-20*i:240-40*i)));}
 texts.push(node('text',{x:'447.5',y:'106'},demand),node('text',{x:'448',y:'176'},supply));
}
if(lras){const fixed=node('path',{stroke:'#aa5fd3',fill:'none'}),get=fixed.getAttribute;fixed.getAttribute=name=>name==='d'?`M${lrasX},50L${lrasX},370`:get(name);paths.push(fixed);texts.push(node('text',{x:'188',y:'360'},'LRAS'));}
if(single){paths.splice(0,1);texts.splice(0,1);}
[...paths,...texts].forEach(n=>n.parentElement=svg);
svg.querySelectorAll=selector=>selector==='text'?texts:selector==='path,line,polyline'?paths:[];
let delayedRevert=false;
const context={Date:{now:()=>clock},setTimeout(callback,ms){clock+=ms;if(delayedRevert)offsets[supply]=offsets[demand]=0;callback();}};vm.createContext(context);vm.runInContext(fs.readFileSync('shared/media.js','utf8'),context);vm.runInContext(fs.readFileSync('shared/mindtap-graph.js','utf8'),context);
const api=context.StudyMindTapGraph,prompt='You will not be graded on any changes you make to the graph. Scenario 1: Saving increases. Scenario 2: A tax credit is repealed. Scenario 3: A budget deficit grows.';
if(!aggregate){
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

}
return {api,svg,offsets,paths,texts,doc,drops,setLrasX:value=>lrasX=value,onDrop:fn=>afterDrop=fn,setRetain:value=>retain=value,setDelayedRevert:value=>delayedRevert=value};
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
// These are the instructions on the user's skipped Chapter 04 practice
// graphs, rather than the earlier "Adjust the graph" wording.
const effect='Show the effect of these technological advances regarding tablet computers have on the market for laptop computers.';
const headphone='Show the effect of the following event on the market for wireless noise-canceling headphones: The price of entry-level wireless earbuds falls.';
const effectFirst=market(),effectSecond=market(),effectApi=effectFirst.api;
effectFirst.svg.position=2;effectSecond.svg.position=4;
const effectLabels=[label(effect,1),label(headphone,3)],effectRoot={querySelectorAll:()=>effectLabels};
const effectChart=effectApi.shiftAnswerTarget(effectRoot,[before,effectFirst.svg,effectSecond.svg],effect+' '+headphone);
assert.equal(effectChart?.mode,'curve-answers','Show the effect instructions must reach the existing curve-shift handler');
assert.equal(effectChart.charts[0].svg,effectFirst.svg);assert.equal(effectChart.charts[1].svg,effectSecond.svg);
assert.equal(effectChart.referenceData[0].instruction,effect);assert.equal(effectChart.referenceData[1].instruction,headphone);
const singleEffect=market();singleEffect.svg.position=2;
assert.equal(singleEffect.api.shiftAnswerTarget({querySelectorAll:()=>[effectLabels[0]]},[before,singleEffect.svg],effect)?.mode,'curve-answer','a standalone laptop market graph is supported too');
const liveInstructions=[
 'Show the effect these technological advances regarding tablet computers have on the market for laptop computers.',
 'Show the effect this new technological requirement has on the market for laptop computers.',
 'Show the effect this increase in workers has on the market for laptop computers.',
 "Show the effect this change in people's wealth has on the market for laptop computers."
];
const liveMarkets=liveInstructions.map(()=>market());liveMarkets.forEach((m,i)=>m.svg.position=i*2+2);
const liveLabels=liveInstructions.map((text,i)=>label(text,i*2+1));
const liveChart=liveMarkets[0].api.shiftAnswerTarget({querySelectorAll:()=>liveLabels},liveMarkets.map(m=>m.svg),liveInstructions.join(' '));
assert.equal(liveChart?.charts?.length,4,'the four actual live instructions omit of; all four graphs must be recognized');
assert.deepEqual(Array.from(liveChart.referenceData,s=>s.instruction),liveInstructions);
assert.equal(effectApi.shiftAnswerTarget(effectRoot,[before,effectFirst.svg],effect+' '+headphone),null,'a missing second effect graph must not silently use the first');
assert.equal(effectApi.shiftAnswerTarget({querySelectorAll:()=>[]},[effectFirst.svg],effect),null,'a phrase without its rendered instruction cannot authorize a drag');
(async()=>{
 const lone=market({aggregate:true,numeric:true,single:true});lone.svg.position=2;
 const loneInstruction='Using the graph, shift the aggregate demand curve to depict the impact that a tax cut has on the economy.';
 const loneChart=lone.api.shiftAnswerTarget({querySelectorAll:()=>[label(loneInstruction,1)]},[lone.svg],loneInstruction);
 assert.equal(loneChart?.mode,'curve-answer');assert.equal(loneChart.series.length,1);
 const loneReceipt=await lone.api.applyCurveAnswer(loneChart,[{scenario:1,label:'AD',direction:'right'}],()=>true);
 assert(lone.offsets.AD>0);assert(lone.api.curvesMatch(lone.api.inspectCurveChart(loneChart),loneReceipt.placed));
 // Chapter 21 Q3 adds a fixed LRAS line at output 24, while AD/AS
 // start at output 25. A quarter-width shift is wrong: exactly 64px needed.
 const naturalInstruction='Depending on which curve is affected by the government policy, shift either the AS curve or the AD curve to reflect the change that would successfully restore the natural level of output.';
 const natural=market({aggregate:true,numeric:true,lras:true});natural.svg.position=2;
 const naturalChart=natural.api.shiftAnswerTarget({querySelectorAll:()=>[label(naturalInstruction,1)]},[natural.svg],naturalInstruction);
 assert.equal(naturalChart?.mode,'curve-answer','shift either AD/AS with LRAS must be an editable graph, not a reference');
 assert.equal(naturalChart.referenceData.naturalOutput,24);assert.equal(naturalChart.series.length,3);
 assert.throws(()=>natural.api.validate([{scenario:1,label:'LRAS',direction:'left'}],naturalChart),/visible curve/,'fixed LRAS cannot be moved');
 assert.throws(()=>natural.api.validate([{scenario:1,label:'AD',direction:'left'},{scenario:1,label:'AS',direction:'right'}],naturalChart),/either AD or AS/);
 await assert.rejects(natural.api.applyCurveAnswer(naturalChart,[{scenario:1,label:'AD',direction:'right'}],()=>true),/direction does not restore/);
 assert.equal(natural.drops.length,0,'wrong direction rejected before touching the graph');
 const naturalReceipt=await natural.api.applyCurveAnswer(naturalChart,[{scenario:1,label:'AD',direction:'left'}],()=>true);
 assert(Math.abs(natural.offsets.AD+64)<.01,'AD shift is derived from LRAS intersection, not 25 percent of width');assert.equal(natural.offsets.AS,0);
 assert(natural.api.curvesMatch(natural.api.inspectCurveChart(naturalChart),naturalReceipt.placed));
 natural.setLrasX(190);assert(!natural.api.curvesMatch(natural.api.inspectCurveChart(naturalChart),naturalReceipt.placed),'a changed fixed LRAS invalidates retention');
 const supplyAlternative=market({aggregate:true,numeric:true,lras:true});supplyAlternative.svg.position=2;
 const supplyChart=supplyAlternative.api.shiftAnswerTarget({querySelectorAll:()=>[label(naturalInstruction,1)]},[supplyAlternative.svg],naturalInstruction);
 await supplyAlternative.api.applyCurveAnswer(supplyChart,[{scenario:1,label:'AS',direction:'left'}],()=>true);
 assert(Math.abs(supplyAlternative.offsets.AS+64)<.01);assert.equal(supplyAlternative.offsets.AD,0);
 const interrupted=market({aggregate:true,numeric:true,lras:true});interrupted.svg.position=2;
 const interruptedChart=interrupted.api.shiftAnswerTarget({querySelectorAll:()=>[label(naturalInstruction,1)]},[interrupted.svg],naturalInstruction);
 interrupted.onDrop(()=>interrupted.setLrasX(190));
 await assert.rejects(interrupted.api.applyCurveAnswer(interruptedChart,[{scenario:1,label:'AD',direction:'left'}],()=>true),/did not retain/,'a drag that changes LRAS cannot be accepted');
 // Native Chapter 20 Q6: numeric AD/AS axes, two graphs, and both
 // AD and AS must stay shifted on graph 2. No second scenario/reset.
 const shortInstruction='Using the graph, shift the short-run aggregate supply (AS) curve or the aggregate demand (AD) curve to show the short-run impact of the business pessimism.';
 const longInstruction='Using the graph, illustrate the long-run impact of the business pessimism by shifting both the aggregate demand (AD) curve and the short-run aggregate supply (AS) curve in the appropriate directions.';
 const ad=market({aggregate:true,numeric:true}),as=market({aggregate:true,numeric:true});
 ad.svg.position=2;as.svg.position=4;
 const adRoot={querySelectorAll:()=>[label(shortInstruction,1),label(longInstruction,3)]};
 const adChart=ad.api.shiftAnswerTarget(adRoot,[ad.svg,as.svg],shortInstruction+' '+longInstruction);
 assert.equal(adChart?.mode,'curve-answers','native AD/AS instructions select both numeric-axis graphs');
 assert.deepEqual(Array.from(adChart.charts[0].series,s=>s.label),['AD','AS']);
 const adPlan=[{scenario:1,label:'AD',direction:'left'},{scenario:2,label:'AD',direction:'left'},{scenario:2,label:'AS',direction:'right'}];
 assert.equal(ad.api.validate(adPlan,adChart).length,3);
 assert.throws(()=>ad.api.validate(adPlan.slice(0,2),adChart),/both curves/,'a local both-curves instruction cannot be fulfilled by one shift');
 for(const invalid of [
  [adPlan[0],adPlan[1],adPlan[1]],
  [adPlan[0],{...adPlan[1],label:'Demand'},adPlan[2]],
  [adPlan[0],{...adPlan[1],direction:'up'},adPlan[2]],
  [adPlan[0],{...adPlan[1],scenario:3},adPlan[2]],
  [adPlan[0],{...adPlan[1],points:[]},adPlan[2]]
 ])assert.throws(()=>ad.api.validate(invalid,adChart),'bad, duplicate or misbound curve plans fail before a drag');
 const adReceipt=await ad.api.applyCurveAnswers(adChart,adPlan,()=>true);
 assert.equal(adReceipt.completed,2,'receipt counts graphs, not curve shifts');
 assert(ad.offsets.AD<0);assert.equal(ad.offsets.AS,0);
 assert(as.offsets.AD<0&&as.offsets.AS>0,'both curves remain shifted on graph 2');
 assert.equal(ad.drops.length,1);assert.equal(as.drops.length,2,'no reset gesture between curves');
 assert(ad.api.curveAnswersRetained(adChart,adReceipt));
 as.offsets.AD=0;assert.equal(ad.api.curveAnswersRetained(adChart,adReceipt),false,'reverting the first curve after the second invalidates retention');
 const single=market({aggregate:true});single.svg.position=2;
 const singleChart=single.api.shiftAnswerTarget({querySelectorAll:()=>[label(longInstruction,1)]},[single.svg],longInstruction);
 const both=[{scenario:1,label:'AD',direction:'left'},{scenario:1,label:'AS',direction:'right'}];
 assert.equal(singleChart?.mode,'curve-answer');
 const singleReceipt=await single.api.applyCurveAnswer(singleChart,both,()=>true);
 assert.equal(singleReceipt.completed,2);assert(single.offsets.AD<0&&single.offsets.AS>0);
 const stopped=market({aggregate:true});stopped.svg.position=2;
 const stoppedChart=stopped.api.shiftAnswerTarget({querySelectorAll:()=>[label(longInstruction,1)]},[stopped.svg],longInstruction);
 await assert.rejects(stopped.api.applyCurveAnswer(stoppedChart,both,()=>stopped.drops.length===0),/Stopped/);
 assert.equal(stopped.drops.length,1,'Stop after the first shift prevents the second gesture');
 const damaged=market({aggregate:true});damaged.svg.position=2;
 const damagedChart=damaged.api.shiftAnswerTarget({querySelectorAll:()=>[label(longInstruction,1)]},[damaged.svg],longInstruction);
 damaged.onDrop((offsets,drops)=>{if(drops.length===2)offsets.AD=0;});
 await assert.rejects(damaged.api.applyCurveAnswer(damagedChart,both,()=>true),/did not retain/,'a second drag that erases the first curve cannot report success');
 const reverted=market({aggregate:true});reverted.svg.position=2;
 const revertedChart=reverted.api.shiftAnswerTarget({querySelectorAll:()=>[label(longInstruction,1)]},[reverted.svg],longInstruction);
 reverted.setDelayedRevert(true);
 await assert.rejects(reverted.api.applyCurveAnswer(revertedChart,both,()=>true),/reverted/);
 const livePlan=liveInstructions.map((_,i)=>({scenario:i+1,label:i===2?'Supply':'Demand',direction:i===1||i===2?'right':'left'}));
 const liveReceipt=await liveMarkets[0].api.applyCurveAnswers(liveChart,livePlan,()=>true);
 assert.equal(liveReceipt.completed,4);assert(liveMarkets[0].api.curveAnswersRetained(liveChart,liveReceipt));
 assert(liveMarkets.every(m=>m.drops.length===1),'each native graph is moved independently once');
 const effectPlan=[{scenario:1,label:'Demand',direction:'left'},{scenario:2,label:'Supply',direction:'right'}];
 const effectReceipt=await effectApi.applyCurveAnswers(effectChart,effectPlan,()=>true);
 assert.equal(effectReceipt.completed,2);assert(effectFirst.offsets.Demand<0);assert.equal(effectFirst.offsets.Supply,0);assert(effectSecond.offsets.Supply>0);assert.equal(effectSecond.offsets.Demand,0);
 assert(effectApi.curveAnswersRetained(effectChart,effectReceipt),'both Show the effect placements remain on their own graphs');
 assert.equal(effectFirst.drops.length,1);assert.equal(effectSecond.drops.length,1);
 // A reference-only graph earlier than the sole instruction is never selected.
 const reference=market(),answer=market();reference.svg.position=0;answer.svg.position=2;
 const answerChart=answer.api.shiftAnswerTarget({querySelectorAll:()=>[effectLabels[0]]},[reference.svg,answer.svg],effect);
 await answer.api.applyCurveAnswer(answerChart,[{scenario:1,label:'Demand',direction:'left'}],()=>true);
 assert.equal(reference.drops.length,0);assert.equal(answer.drops.length,1);
 const receipt=await api.applyCurveAnswers(chart,plan,()=>true);assert.equal(receipt.completed,2);assert(first.offsets.Demand>0);assert(second.offsets.Demand<0);assert.equal(first.offsets.Supply,0);assert.equal(second.offsets.Supply,0);assert(api.curveAnswersRetained(chart,receipt),'all completed market shifts stay in place');assert.equal(first.drops.length,1);assert.equal(second.drops.length,1,'separate market graphs are never reset as demonstrations');
 assert.throws(()=>api.validate(plan,api.shiftAnswerTarget(root,[first.svg,second.svg],prompt)),/already contain/);
 const partial={...chart,populated:false,partial:true};assert.throws(()=>api.validate(plan,partial),/remaining graphs manually/);
 second.offsets.Demand=0;assert.equal(api.curveAnswersRetained(chart,receipt),false,'a reverted second graph cannot pass final validation');
 await assert.rejects(api.applyCurveAnswers(chart,plan,()=>false),/Stopped|changed/);
 console.log('PASS multiple market instruction targeting, italic wording, exact complete shift plans, independent native gestures, preserved placements and per-graph retention');
})().catch(error=>{console.error(error);process.exitCode=1;});
