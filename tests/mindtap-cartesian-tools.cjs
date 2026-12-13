const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('shared/mindtap-graph.js','utf8'),fixture=fs.readFileSync(require('node:path').join(__dirname,'fixtures/mindtap-cartesian-tools.svg'),'utf8');
const identity={inverse(){return this;},multiply(){return this;}},prompt='Use the orange line (square symbol) to plot MS1, the blue connected points (circle symbol) for Money Demand, and the purple line (diamond symbol) for MS2.';
function chart(svgSource=fixture){
 const shapes=[],texts=[],doc={defaultView:{getComputedStyle:n=>({display:'block',visibility:'visible',opacity:n.getAttribute('opacity')||'1'})}};
 function node(tag,attrs,text=''){
  return {attrs,isConnected:true,style:{},tagName:tag,namespaceURI:'http://www.w3.org/2000/svg',ownerDocument:doc,textContent:text,getAttribute:k=>attrs[k]??null,closest:()=>null,getScreenCTM:()=>identity,getBBox(){
   if(tag==='rect')return {x:+attrs.x,y:+attrs.y,width:+attrs.width,height:+attrs.height};
   if(tag==='circle')return {x:+attrs.cx-attrs.r,y:+attrs.cy-attrs.r,width:2*attrs.r,height:2*attrs.r};
   if(tag==='path'){const numbers=(attrs.d.match(/[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/ig)||[]).map(Number),xs=numbers.filter((_,i)=>i%2===0),ys=numbers.filter((_,i)=>i%2===1);return {x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)};}
   return {x:+attrs.x||0,y:+attrs.y||0,width:20,height:10};
  }};
 }
 const raw=svgSource.replace(/<defs>[\s\S]*?<\/defs>/,'');
 for(const match of raw.matchAll(/<(path|rect|circle|text)\b([^>]*?)(?:\/?>)([\s\S]*?)(?=<\/\1>|<(?:path|rect|circle|text|\/svg)\b)/g)){
  const attrs=Object.fromEntries([...match[2].matchAll(/([\w-]+)="([^"]*)"/g)].map(m=>[m[1],m[2]]));
  const n=node(match[1],attrs,match[3].replace(/<[^>]+>/g,''));(match[1]==='text'?texts:shapes).push(n);
 }
 const svg=node('svg',{});svg.querySelectorAll=s=>s==='text'?texts:s==='rect,path,circle'?shapes:[];svg.createSVGPoint=()=>({x:0,y:0,matrixTransform(){return Object.defineProperties({},{x:{value:this.x},y:{value:this.y}});}});
 svg.ownerDocument=doc;svg.isConnected=true;svg.scrollIntoView=()=>{};svg.getBoundingClientRect=()=>({left:0,top:0});
 return {svg,shapes,node};
}
const ctx={setTimeout:callback=>callback()};vm.createContext(ctx);vm.runInContext(source,ctx);const api=ctx.StudyMindTapGraph;
const original=chart(),g=api.inspectTools(original.svg,prompt);assert(g,'the captured live SVG is recognized');assert.equal(g.mode,'cartesian-tools');assert.equal(g.xTicks.length,9);assert.equal(g.yTicks.length,6);assert.deepEqual(Array.from(g.series,s=>[s.label,s.kind]),[['MS1','line'],['Money Demand','connected-points'],['MS2','line']]);assert.equal(g.populated,false);
const pointWording=api.inspectTools(chart().svg,'Use the orange line (square point) to graph the new supply of loanable funds as a result of this government policy.');
assert(pointWording,'the saved Chapter 13 wording square point must not require the word symbol');
assert.equal(pointWording.series.find(s=>s.label==='MS1').kind,'line','singular line remains a whole line, not a supply point series');
const plan=[{label:'MS1',points:[{x:4,y:0},{x:4,y:1.25}]},{label:'Money Demand',points:[{x:2,y:1},{x:2.5,y:0.75},{x:4,y:0.5},{x:8,y:0.25}]},{label:'MS2',points:[{x:2.5,y:0},{x:2.5,y:1.25}]}];
assert.equal(api.validate(plan,g).length,3);assert.deepEqual({...api.coordinate(g,{x:2.5,y:0.75})},{x:150,y:180});
assert.throws(()=>api.validate(plan.slice(1),g),/every visible/);assert.throws(()=>api.validate([{...plan[0],label:'Unknown'},...plan.slice(1)],g),/Lines need/);assert.throws(()=>api.validate([{...plan[0],points:[{x:4,y:0},{x:4,y:2}]},...plan.slice(1)],g),/within/);assert.throws(()=>api.validate([{...plan[0],points:[{x:4,y:0},{x:4,y:0}]},...plan.slice(1)],g),/distinct/);assert.throws(()=>api.validate([{...plan[0],points:[{x:'4',y:0},{x:4,y:1}]},...plan.slice(1)],g),/numbers/);
original.shapes.push(original.node('circle',{cx:'210',cy:'245',r:'5',fill:'#83acd3'}));const populated=api.inspectTools(original.svg,prompt);assert(populated.populated);assert.equal(api.readTools(populated).find(s=>s.label==='Money Demand').points[0].x,210,'SVGPoint coordinates are read explicitly despite non-enumerable browser properties');assert.throws(()=>api.validate(plan,populated),/already contains/);assert.equal(api.toolRetained(populated,plan),false,'one retained point cannot masquerade as a complete plot');
const gray=chart(fixture.replace('stroke="#ff9900"','stroke="#999999"'));gray.shapes.push(gray.node('path',{d:'M50,180L370,180',stroke:'#ff9900'}));assert(api.inspectTools(gray.svg,prompt).populated,'a used gray palette must not hide pre-existing colored work');
assert.equal(api.inspectTools(chart(fixture.replace('>4</tspan>','>4.3</tspan>')).svg,prompt),null,'nonlinear axes are rejected');assert.equal(api.inspectTools(chart().svg,'Read this graph.'),null,'a static reference is not an editable plot');

function player({cancel=false,retain=true}={}){
 const f=chart(),doc=f.svg.ownerDocument,overlays=new Map(['mindtap-assistant-panel','study-assignment-ui'].map(id=>[id,{style:{visibility:id==='study-assignment-ui'?'visible':''}}]));
 const win=doc.defaultView;Object.assign(win,{innerWidth:800,innerHeight:650,requestAnimationFrame:callback=>callback(),MouseEvent:class{constructor(type,data){this.type=type;Object.assign(this,data);}}});
 for(const n of f.shapes){n.getBoundingClientRect=()=>{const b=n.getBBox();return {left:b.x,right:b.x+b.width,top:b.y,bottom:b.y+b.height,width:b.width,height:b.height};};}
 const g=api.inspectTools(f.svg,prompt),lines=new Map(),points=[],events=[];let active=null,moves=0;
 const markerPoint=node=>{const b=node.getBBox();return {x:b.x+b.width/2,y:b.y+b.height/2};},near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<3;
 function add(tag,attrs){const n=f.node(tag,attrs);n.getBoundingClientRect=()=>{const b=n.getBBox();return {left:b.x,right:b.x+b.width,top:b.y,bottom:b.y+b.height,width:b.width,height:b.height};};f.shapes.push(n);return n;}
 function draw(line){line.path.attrs.d=`M${line.ends[0].attrs.x+5},${line.ends[0].attrs.y+5}L${line.ends[1].attrs.x+5},${line.ends[1].attrs.y+5}`;}
 const surface={dispatchEvent(event){
  events.push(event.type);assert.equal(event.which,1,'Raphael receives the primary-button legacy event');
  assert([...overlays.values()].every(e=>e.style.visibility==='hidden'),'both assistant panels must be hidden for every drag event');
  const at={x:event.clientX,y:event.clientY};
  if(event.type==='mousedown'){
   active=null;
   for(const [label,line] of lines)for(const end of line.ends)if(near(markerPoint(end),at))active={kind:'endpoint',line,end};
   if(!active){const series=g.series.find(s=>near(markerPoint(s.marker),at));if(series)active={kind:series.kind,series};}
  }
  if(event.type==='mousemove')moves++;
  if(event.type==='mouseup'&&active&&retain){
   if(active.kind==='line'){
    const ends=[-40,40].map(dx=>add('rect',{x:at.x+dx-5,y:at.y-5,width:10,height:10,fill:'#ffffff',opacity:'1'})),line={ends,path:add('path',{d:'M0,0L0,0',stroke:active.series.color})};
    lines.set(active.series.label,line);draw(line);active.series.sample.attrs.stroke='#999999';
   }else if(active.kind==='endpoint'){active.end.attrs.x=at.x-5;active.end.attrs.y=at.y-5;draw(active.line);}
   else{
    for(const line of lines.values())for(const end of line.ends)end.attrs.opacity='0';
    points.push(add('circle',{cx:at.x,cy:at.y,r:5,fill:active.series.color}));
    if(points.length===4){active.series.sample.attrs.stroke='#999999';active.series.marker.attrs.fill='#999999';}
   }
  }
  if(event.type==='mouseup')active=null;return true;
 }};
 doc.elementFromPoint=()=>surface;doc.getElementById=id=>overlays.get(id);f.svg.contains=target=>target===surface;
 return {g,events,overlays,guard:()=>!cancel||moves<2,points,lines};
}
(async()=>{
 const live=player();const result=await api.applyTools(live.g,plan,live.guard);assert.equal(result.completed,3);assert(api.toolRetained(live.g,plan),'all line endpoints and all four connected points must remain at their planned coordinates');assert.equal(live.points.length,4);assert.equal(live.events.filter(type=>type==='mousedown').length,10,'each line is placed and has both endpoints moved, and each connected point is dragged individually');
 assert.equal(live.overlays.get('study-assignment-ui').style.visibility,'visible');assert.equal(live.overlays.get('mindtap-assistant-panel').style.visibility,'','panel visibility is restored exactly');
 assert(api.readTools(live.g).find(s=>s.label==='MS1').points.length===2,'inactive hidden endpoint handles still prove the line placement');
 const wrongOrder=plan.map(entry=>entry.label==='Money Demand'?{...entry,points:[...entry.points].reverse()}:entry);assert.equal(api.toolRetained(live.g,wrongOrder),false,'connected-point order is verified');
 const stopped=player({cancel:true});await assert.rejects(api.applyTools(stopped.g,plan,stopped.guard),/Stopped/);assert.equal(stopped.events.filter(type=>type==='mouseup').length,1,'Stop releases the mouse without starting another drag');assert.equal(stopped.overlays.get('study-assignment-ui').style.visibility,'visible');
 const rejected=player({retain:false});await assert.rejects(api.applyTools(rejected.g,plan,rejected.guard),/two endpoint/);assert.equal(rejected.events.filter(type=>type==='mousedown').length,1,'an unretained line stops before the other graph tools');assert.equal(rejected.overlays.get('study-assignment-ui').style.visibility,'visible');
 console.log('PASS live Cartesian SVG mixed tools, fractional axes, full placement, hidden endpoint retention, gray palettes, existing-work protection, Stop and both panel overlays');
})().catch(error=>{console.error(error);process.exitCode=1;});
