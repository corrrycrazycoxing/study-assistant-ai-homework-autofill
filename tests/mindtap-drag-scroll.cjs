const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('shared/mindtap-graph.js','utf8').replace('globalThis.StudyMindTapGraph={','globalThis.StudyMindTapGraph={toolGesture,');
const ctx={setTimeout};vm.createContext(ctx);vm.runInContext(source,ctx);const api=ctx.StudyMindTapGraph;
function translation(x,y){return {x,y,inverse(){return translation(-x,-y);}};}
function player({scroll=false,covered=false,clipped=false,cancel=false}={}){
 let offset={x:20,y:100},held=false,moves=0;const events=[];
 const target={isConnected:true,dispatchEvent(e){events.push(e);if(e.type==='mousedown'){held=true;if(scroll)offset={x:45,y:160};}if(e.type==='mousemove')moves++;if(e.type==='mouseup')held=false;return true;}};
 const doc={defaultView:{MouseEvent:class{constructor(type,data){this.type=type;Object.assign(this,data);}},requestAnimationFrame:callback=>callback()},elementFromPoint(x,y){if(clipped&&y>=300||covered&&moves>=2)return null;return target;}};
 const svg={ownerDocument:doc,contains:n=>n===target,getScreenCTM:()=>translation(offset.x,offset.y),createSVGPoint:()=>({x:0,y:0,matrixTransform(m){return {x:this.x+m.x,y:this.y+m.y};}})};
 return {chart:{svg},events,guard:()=>!cancel||moves<2,held:()=>held,offset:()=>offset};
}
(async()=>{
 const moved=player({scroll:true});await api.toolGesture(moved.chart,{x:120,y:170},{x:70,y:250},moved.guard);
 const moves=moved.events.filter(e=>e.type==='mousemove'),last=moves.at(-1);assert.equal(last.clientX-moved.offset().x,50);assert.equal(last.clientY-moved.offset().y,150,'destination tracks the SVG after native focus scroll');assert.equal(moved.held(),false);
 const clipped=player({clipped:true});await assert.rejects(api.toolGesture(clipped.chart,{x:120,y:170},{x:70,y:350},clipped.guard),/covered or outside/);assert.equal(clipped.events.length,0,'an offscreen destination stops before any native mousedown');
 const blocked=player({covered:true});await assert.rejects(api.toolGesture(blocked.chart,{x:120,y:170},{x:70,y:250},blocked.guard),/covered or outside/);assert.equal(blocked.events.at(-1).type,'mouseup');assert.equal(blocked.held(),false,'lost hit testing still releases the original native target');
 const stopped=player({cancel:true});await assert.rejects(api.toolGesture(stopped.chart,{x:120,y:170},{x:70,y:250},stopped.guard),/Stopped/);assert.equal(stopped.events.at(-1).type,'mouseup');assert.equal(stopped.held(),false);
 let frame=0,behavior,scrollOptions,scrollCalls=0,top=400;const doc={defaultView:{innerWidth:800,innerHeight:650,scrollBy(options){scrollOptions=options;scrollCalls++;top-=options.top;},requestAnimationFrame(callback){frame++;if(frame===1)top=400;callback();}}};
 const chart={mode:'cartesian-tools',svg:{ownerDocument:doc,scrollIntoView(options){behavior=options.behavior;},getBoundingClientRect:()=>({left:0,top,width:520,height:440})}},series={marker:{getBoundingClientRect:()=>({left:400,top:100,right:410,bottom:110,width:10,height:10})}};
 await api.makeVisible(chart,series,()=>true);assert.equal(behavior,'instant');assert.equal(scrollOptions.top,295,'explicit document centering corrects a clipped SVG even when scrollIntoView does nothing');assert.equal(scrollOptions.behavior,'instant');assert(scrollCalls>=2,'a delayed native focus scroll is corrected after the initial centering call');assert(frame>=5,'waits until corrected geometry stays still across consecutive animation frames');
 console.log('PASS graph-space drag after native scroll, offscreen preflight, covered-target release, Stop cleanup and stable instant scrolling');
})().catch(error=>{console.error(error);process.exitCode=1;});
