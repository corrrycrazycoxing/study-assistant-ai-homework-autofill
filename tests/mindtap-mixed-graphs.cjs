const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {svgFixture}=require('./helpers/mindtap-svg.cjs');
const moneySource=fs.readFileSync('tests/fixtures/mindtap-mixed-money.svg','utf8'),adSource=fs.readFileSync('tests/fixtures/mindtap-mixed-ad.svg','utf8');
const prompt='The money market is initially at 3.5% and $0.4 trillion. The Fed raises its target interest rate by 50 basis points (0.5 percentage points). Use the green line (triangle symbol) on the previous graph to place the new money supply curve. Place the black point (plus symbol) at the new equilibrium. Shift the curve on the graph to show the general impact on aggregate demand.';
const plan=[{graph:1,answer:[{label:'New MS Curve',points:[{x:.2,y:1.5},{x:.2,y:5.5}]},{label:'New Equilibrium',points:[{x:.2,y:4}]}]},{graph:2,answer:[{scenario:1,label:'Aggregate Demand',direction:'left'}]}];
function player({retain=true,stopAfter=Infinity,revertFirst=false,changeBackground=false}={}){
 let clock=0,active=null,moves=0,downs=0;const overlays=new Map(['mindtap-assistant-panel','study-assignment-ui'].map(id=>[id,{style:{visibility:''}}]));
 const doc={defaultView:{innerWidth:1000,innerHeight:1400,getComputedStyle:n=>({display:'block',visibility:n.style?.visibility||'visible',opacity:n.attrs?.opacity||'1',fillOpacity:n.attrs?.['fill-opacity']||'1',fill:n.attrs?.fill||'none',stroke:n.attrs?.stroke||'none',strokeWidth:'3',strokeOpacity:'1'}),requestAnimationFrame(cb){clock+=16;cb();},MouseEvent:class{constructor(type,options){this.type=type;Object.assign(this,options);}}},getElementById:id=>overlays.get(id)};
 const money=svgFixture(moneySource,{doc}),ad=svgFixture(adSource,{doc,offsetY:500});let line=null,point=null,adShift=0;
 const middle=n=>{const b=n.getBBox();return {x:b.x+b.width/2,y:b.y+b.height/2};},near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<3;
 const triangle=(x,y)=>`M${x},${y-4}L${x+6},${y+4}L${x-6},${y+4}Z`;
 const plus=(x,y)=>`M${x-6},${y-2}L${x-2},${y-2}L${x-2},${y-6}L${x+2},${y-6}L${x+2},${y-2}L${x+6},${y-2}L${x+6},${y+2}L${x+2},${y+2}L${x+2},${y+6}L${x-2},${y+6}L${x-2},${y+2}L${x-6},${y+2}Z`;
 const redraw=()=>{const [a,b]=line.ends.map(middle);line.path.attrs.d=`M${a.x},${a.y}L${b.x},${b.y}`;};
 function surface(f){return {tagName:'path',dispatchEvent(event){
  if(event.type.startsWith('pointer'))return true;
  const at={x:event.clientX,y:event.clientY-f.offsetY};
  if(event.type==='mousedown'){
   downs++;active=null;
   if(f===money){
    for(const end of line?.ends||[])if(near(middle(end),at))active={kind:'endpoint',end};
    if(!active){const handle=money.shapes.find(n=>n.attrs['data-tool']&&near(middle(n),at));if(handle)active={kind:handle.attrs['data-tool']==='New MS Curve'?'line':'point',handle};}
   }else active={kind:'curve',start:at.y,shift:adShift};
  }
  if(event.type==='mousemove'){moves++;if(active?.kind==='curve'&&retain){adShift=active.shift+at.y-active.start;const curve=ad.shapes.find(n=>n.attrs['data-curve']);curve.attrs.d=`M50,${50+adShift}L370,${370+adShift}`;ad.texts.find(n=>n.attrs['data-curve-label']).attrs.y=String(289+adShift);}}
  if(event.type==='mouseup'&&active&&retain){
   if(active.kind==='line'){line={ends:[money.add('path',{d:triangle(at.x-40,at.y),fill:'#ffffff',stroke:'#000000'}),money.add('path',{d:triangle(at.x+40,at.y),fill:'#ffffff',stroke:'#000000'})],path:money.add('path',{d:'M0,0L0,0',stroke:'#8bd865',fill:'none'})};redraw();money.shapes.find(n=>n.attrs['data-palette-line']).attrs.stroke='#999999';}
   if(active.kind==='endpoint'){active.end.attrs.d=triangle(at.x,at.y);redraw();}
   if(active.kind==='point'){point=money.add('path',{d:plus(at.x,at.y),fill:'#333333',stroke:'#000000'});}
   if(active.kind==='curve'&&revertFirst){for(const n of [...line.ends,line.path,point])n.isConnected=false;}
   if(active.kind==='curve'&&changeBackground)money.shapes.find(n=>n.attrs['data-fixed']==='demand').attrs.d='M50,150L370,310';
  }
  if(event.type==='mouseup')active=null;return true;
 }};}
 const surfaces=new Map([[money,surface(money)],[ad,surface(ad)]]);
 doc.elementFromPoint=(x,y)=>y>=500?surfaces.get(ad):surfaces.get(money);money.svg.contains=n=>n===surfaces.get(money);ad.svg.contains=n=>n===surfaces.get(ad);
 const c={Date:{now:()=>clock},setTimeout(cb,ms){clock+=ms;cb();}};vm.createContext(c);vm.runInContext(fs.readFileSync('shared/media.js','utf8'),c);vm.runInContext(fs.readFileSync('shared/mindtap-graph.js','utf8'),c);
 const api=c.StudyMindTapGraph,root={},chart=api.inspectMixed(root,[money.svg,ad.svg],prompt);
 return {api,chart,money,ad,doc,guard:()=>moves<stopAfter,downs:()=>downs,adShift:()=>adShift,overlays};
}
(async()=>{
 const p=player(),{api,chart}=p;assert.equal(chart?.mode,'graph-set','both structurally editable graphs are represented');assert.equal(chart.populated,false,'fixed money curves and initial gray equilibrium star are not answer work');
 assert.deepEqual(Array.from(chart.charts[0].series,s=>[s.label,s.kind]),[['New MS Curve','line'],['New Equilibrium','point']]);
 assert.equal(chart.charts[0].xTicks.at(-1).pos,370,'rounded label anchors bind to actual axis ticks');assert.equal(chart.charts[0].xTicks.at(-2).pos,330);
 assert.equal(chart.referenceData[0].background.series.length,2);assert(chart.referenceData[0].background.series.some(s=>s.label==='Money Demand'),'the AI receives the fixed money-demand curve needed for equilibrium');
 assert.equal(api.validate(plan,chart).length,2);
 assert(api.inspectMixed({},[p.money.svg,p.ad.svg,{tagName:'img',isConnected:true,getClientRects:()=>[{}],closest:()=>null}],prompt)?.unsupported,'an extra unrepresented graphic cannot be silently omitted');
 for(const invalid of [plan.slice(1),[...plan].reverse(),[plan[0],{graph:1,answer:plan[1].answer}],[{...plan[0],extra:true},plan[1]],[{graph:1,answer:plan[0].answer.slice(0,1)},plan[1]],[plan[0],{graph:2,answer:[{scenario:1,label:'Money Demand',direction:'left'}]}]])assert.throws(()=>api.validate(invalid,chart),'a missing, extra, misbound or incomplete graph fails before entry');
 const receipt=await api.applyMixed(chart,plan,p.guard);assert.equal(receipt.completed,2);assert(api.mixedRetained(chart,receipt));assert(p.adShift()>0,'AD shifts left while money tools stay placed');assert.equal(p.downs(),5,'line drop + two endpoint drags + point + curve shift');assert([...p.overlays.values()].every(o=>o.style.visibility===''),'overlays restore');
 const again=api.inspectMixed({},[p.money.svg,p.ad.svg],prompt);assert(again.populated);assert.throws(()=>api.validate(plan,again),/already contain/,'completed work is protected');
 const stopped=player({stopAfter:2});await assert.rejects(stopped.api.applyMixed(stopped.chart,plan,stopped.guard),/Stopped|stopped/);assert.equal(stopped.downs(),1);
 const rejected=player({retain:false});await assert.rejects(rejected.api.applyMixed(rejected.chart,plan,rejected.guard),/two endpoint/);assert.equal(rejected.adShift(),0,'a failed first graph prevents the second');
 const reverted=player({revertFirst:true});await assert.rejects(reverted.api.applyMixed(reverted.chart,plan,reverted.guard),/Not every graph placement/,'later graph entry cannot erase the first silently');
 const changed=player({changeBackground:true});await assert.rejects(changed.api.applyMixed(changed.chart,plan,changed.guard),/Not every graph placement/,'changed fixed graph data invalidates final receipt');
 const bad=player();bad.money.shapes.find(n=>n.attrs['data-tool']==='New MS Curve').attrs.d='M0,0L0,0';assert(bad.api.inspectMixed({},[bad.money.svg,bad.ad.svg],prompt)?.unsupported,'an unknown editable component cannot fall back to only the other graph');
 console.log('PASS saved mixed money/AD graphs: rounded ticks, fixed references, triangle line and plus tools, complete plans, native gestures, retention, Stop and unsupported-component guards');
})().catch(e=>{console.error(e);process.exitCode=1;});
