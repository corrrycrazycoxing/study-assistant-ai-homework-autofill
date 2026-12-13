const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={setTimeout:fn=>fn()};vm.createContext(ctx);vm.runInContext(fs.readFileSync('shared/mindtap-graph.js','utf8'),ctx);
const api=ctx.StudyMindTapGraph;
const prompt='Use the blue points (circle symbol) to graph the demand for baseball tickets. Then use the orange points (square symbol) to graph the supply of tickets. Finally, use the black point (plus symbol) to indicate the original equilibrium. Use the purple points (diamond symbol) to graph New Demand, and the gray point (star symbol) for New Equilibrium.';
const specs=[['Original Demand','circle','#83acd3'],['Supply','rect','#ff9900'],['Original Equilibrium','path','#333333'],['New Demand','path','#a364d7'],['New Equilibrium','path','#999999']];
const plan=[
 {label:'Original Demand',points:[{x:2,y:20},{x:4,y:16},{x:6,y:12},{x:8,y:8},{x:10,y:4}]},
 {label:'Supply',points:[{x:8,y:4},{x:8,y:8},{x:8,y:12},{x:8,y:16},{x:8,y:20}]},
 {label:'Original Equilibrium',points:[{x:8,y:8}]},
 {label:'New Demand',points:[{x:4,y:20},{x:6,y:16},{x:8,y:12},{x:10,y:8},{x:12,y:4}]},
 {label:'New Equilibrium',points:[{x:8,y:12}]}
];
function player({wrongSupply=false,stopAfter=Infinity}={}){
 const shapes=[],texts=[],identity={inverse(){return this;},multiply(){return this;}},overlays=new Map(['mindtap-assistant-panel','study-assignment-ui'].map(id=>[id,{style:{visibility:''}}]));
 const doc={getElementById:id=>overlays.get(id),defaultView:{innerWidth:800,innerHeight:600,getComputedStyle:n=>({display:'block',visibility:'visible',opacity:n.attrs.opacity??'1'}),requestAnimationFrame:fn=>fn(),MouseEvent:class{constructor(type,args){this.type=type;Object.assign(this,args);}}}};
 function node(tag,attrs,text=''){
  const n={tagName:tag,attrs,style:{},isConnected:true,namespaceURI:'http://www.w3.org/2000/svg',ownerDocument:doc,textContent:text,getAttribute:k=>attrs[k]??null,closest:()=>null,getScreenCTM:()=>identity};
  n.getBBox=()=>{if(tag==='circle')return {x:attrs.cx-attrs.r,y:attrs.cy-attrs.r,width:2*attrs.r,height:2*attrs.r};if(tag==='rect')return {x:+attrs.x,y:+attrs.y,width:+attrs.width,height:+attrs.height};if(tag==='path'){const nums=attrs.d.match(/-?\d+(?:\.\d+)?/g).map(Number),xs=nums.filter((_,i)=>i%2===0),ys=nums.filter((_,i)=>i%2);return {x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)};}return {x:+attrs.x||0,y:+attrs.y||0,width:10,height:10};};
  n.getBoundingClientRect=()=>{const b=n.getBBox();return {left:b.x,top:b.y,right:b.x+b.width,bottom:b.y+b.height,width:b.width,height:b.height};};
  return n;
 }
 const add=(tag,attrs,text='')=>{const n=node(tag,attrs,text);(tag==='text'?texts:shapes).push(n);return n;};
 function mark(tag,x,y,color){return add(tag,tag==='circle'?{cx:x,cy:y,r:5,fill:color}:tag==='rect'?{x:x-5,y:y-5,width:10,height:10,fill:color}:{d:`M${x},${y-6}L${x+6},${y}L${x},${y+6}L${x-6},${y}Z`,fill:color});}
 for(let i=0;i<=10;i++){add('text',{x:50+i*32,y:392},String(i*2));add('text',{x:30,y:370-i*32},String(i*2));}
 for(const [i,[label,tag,color]] of specs.entries()){
  const y=70+i*80;
  if(i===0||i===1||i===3)add('path',{d:`M480,${y}L520,${y}`,stroke:color});
  else add('rect',{x:480,y:y-15,width:40,height:30,'fill-opacity':'0',fill:color});
  mark(tag,500,y,color);add('text',{x:500,y:y+40},label);
 }
 const svg=node('svg',{});svg.querySelectorAll=s=>s==='text'?texts:shapes;svg.createSVGPoint=()=>({x:0,y:0,matrixTransform(){return {x:this.x,y:this.y};}});svg.scrollIntoView=()=>{};
 const chart=api.inspectTools(svg,prompt),events=[],placed=[];let active=null,drops=0;
 const center=n=>{const b=n.getBBox();return {x:b.x+b.width/2,y:b.y+b.height/2};};
 const surface={dispatchEvent(e){
  events.push(e.type);assert([...overlays.values()].every(o=>o.style.visibility==='hidden'));
  if(e.type==='mousedown')active=chart.series.find(s=>{const p=center(s.marker);return Math.hypot(p.x-e.clientX,p.y-e.clientY)<2;});
  if(e.type==='mouseup'&&active){
   const n=mark(active.marker.tagName,e.clientX+(wrongSupply&&active.label==='Supply'?20:0),e.clientY,active.color);placed.push({label:active.label,node:n});drops++;
   const expected=plan.find(p=>p.label===active.label).points.length;
   if(placed.filter(p=>p.label===active.label).length===expected){active.marker.attrs.fill='#999999';if(active.sample)active.sample.attrs.stroke='#999999';}
   active=null;
  }
  return true;
 }};
 doc.elementFromPoint=()=>surface;svg.contains=n=>n===surface;
 return {chart,shapes,svg,events,placed,overlays,guard:()=>drops<stopAfter};
}
(async()=>{
 const p=player();assert(p.chart);
 assert.deepEqual(Array.from(p.chart.series,s=>[s.label,s.kind]),[['Original Demand','connected-points'],['Supply','connected-points'],['New Demand','connected-points'],['Original Equilibrium','point'],['New Equilibrium','point']]);
 assert.equal(api.validate(plan,p.chart).length,5);
 const result=await api.applyTools(p.chart,plan,p.guard);assert.equal(result.completed,5);assert.equal(p.placed.length,17);
 assert.equal(p.placed.filter(p=>p.label==='Supply').length,5,'a vertical supply curve needs all squares, not a single drop followed by line handles');
 assert(api.toolRetained(p.chart,plan),'all three curves and both overlapping equilibrium markers must remain placed');
 assert.equal(api.readTools(p.chart).find(s=>s.label==='Supply').points.length,5);
 assert(api.inspectTools(p.svg,prompt).populated,'used gray palettes must not conceal the completed curves');
 const wrong=player({wrongSupply:true});await assert.rejects(api.applyTools(wrong.chart,plan,wrong.guard),/not retain the Supply/);assert.equal(wrong.placed.length,10,'a misplaced supply curve stops before the remaining curves and equilibria');
 const stopped=player({stopAfter:6});await assert.rejects(api.applyTools(stopped.chart,plan,stopped.guard),/Stopped/);assert([...stopped.overlays.values()].every(o=>o.style.visibility===''));
 const partial=player();await assert.rejects(api.applyTools(partial.chart,plan.slice(1),partial.guard),/every visible/);assert.equal(partial.events.length,0,'validate the entire mixed graph before touching the first tool');
 console.log('PASS demand/square supply/diamond demand curves and two equilibria, vertical supply, gray palette retention, incorrect placement and Stop');
})().catch(error=>{console.error(error);process.exitCode=1;});
