const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('shared/mindtap-graph.js','utf8'),fixture=fs.readFileSync('tests/fixtures/mindtap-ppf-point-tools.svg','utf8');
const identity={inverse(){return this;},multiply(){return this;}},prompt='Using the blue points (circle symbol), graph the production possibilities frontier. Then use the black point (plus symbol) A, green point (triangle symbol) B, orange point (square symbol) C and purple point (diamond symbol) D.';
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
const f=chart(),g=api.inspectTools(f.svg,prompt);
assert(g,'the native PPF palette is recognized without the wording connected points');
assert.deepEqual(Array.from(g.series,s=>[s.label,s.kind]),[['PPF','connected-points'],['A','point'],['B','point'],['C','point'],['D','point']]);
assert.equal(g.populated,false,'off-plot placeholders and inactive handles are not answers');
const plan=[{label:'PPF',points:[{x:0,y:40},{x:20,y:30},{x:30,y:20},{x:40,y:0}]},...['A','B','C','D'].map((label,i)=>({label,points:[{x:5*i,y:5*i}]}))];
assert.equal(api.validate(plan,g).length,5);
assert.throws(()=>api.validate(plan.slice(0,1),g),/every visible/);
for(const points of [[],[{x:1,y:1},{x:2,y:2}]])assert.throws(()=>api.validate(plan.map(e=>e.label==='A'?{...e,points}:e),g),/exactly one/);
assert.throws(()=>api.validate(plan.map(e=>e.label==='B'?{...e,points:[{x:51,y:1}]}:e),g),/within/);
const unknown=chart(fixture.replace('fill="#333333"','fill="none"'));assert.equal(api.inspectTools(unknown.svg,prompt),null,'an unreadable palette slot rejects the whole mixed graph');
const duplicate=chart(fixture.replace('>D</text>','>C</text>'));assert.equal(api.inspectTools(duplicate.svg,prompt),null,'ambiguous marker labels stop recognition');
const used=chart(fixture.replace('fill="#333333"','fill="#999999"'));used.shapes.push(used.node('path',{d:'M100,96L104,96L104,100L108,100L108,104L104,104L104,108L100,108L100,104L96,104L96,100L100,100Z',fill:'#333333'}));assert(api.inspectTools(used.svg,prompt).populated,'a gray used palette cannot hide an existing black plus');
function player({cancel=false,retain=true,wrong=false}={}){
 const f=chart(),doc=f.svg.ownerDocument,win=doc.defaultView,overlays=new Map(['mindtap-assistant-panel','study-assignment-ui'].map(id=>[id,{style:{visibility:id==='study-assignment-ui'?'visible':''}}]));
 Object.assign(win,{innerWidth:800,innerHeight:650,requestAnimationFrame:callback=>callback(),MouseEvent:class{constructor(type,data){this.type=type;Object.assign(this,data);}}});
 const geometry=n=>{n.getBoundingClientRect=()=>{const b=n.getBBox();return {left:b.x,right:b.x+b.width,top:b.y,bottom:b.y+b.height,width:b.width,height:b.height};};return n;};
 f.shapes.forEach(geometry);const g=api.inspectTools(f.svg,prompt),events=[],placed=[];let active=null,moves=0;
 const surface={dispatchEvent(event){
  events.push(event.type);assert([...overlays.values()].every(e=>e.style.visibility==='hidden'));
  const at={x:event.clientX,y:event.clientY};
  if(event.type==='mousedown')active=g.series.find(s=>{const b=s.marker.getBBox();return Math.hypot(b.x+b.width/2-at.x,b.y+b.height/2-at.y)<3;});
  if(event.type==='mousemove')moves++;
  if(event.type==='mouseup'&&active&&retain){
   const p={x:at.x+(wrong?20:0),y:at.y},tag=active.marker.tagName;
   const attrs=tag==='circle'?{cx:p.x,cy:p.y,r:6}:tag==='rect'?{x:p.x-5,y:p.y-5,width:10,height:10}:{d:`M${p.x-7},${p.y-7}L${p.x+7},${p.y-7}L${p.x+7},${p.y+7}L${p.x-7},${p.y+7}Z`};
   const n=geometry(f.node(tag,{...attrs,fill:active.color}));f.shapes.push(n);placed.push(n);
   if(active.kind==='point')active.marker.attrs.fill='#999999';
  }
  if(event.type==='mouseup')active=null;return true;
 }};
 doc.elementFromPoint=()=>surface;doc.getElementById=id=>overlays.get(id);f.svg.contains=target=>target===surface;
 return {g,events,placed,overlays,guard:()=>!cancel||moves<2};
}
(async()=>{
 const p=player(),result=await api.applyTools(p.g,plan,p.guard);assert.equal(result.completed,5);assert.equal(p.placed.length,8);assert.equal(p.events.filter(e=>e==='mousedown').length,8,'four connected points and four standalone markers use the same drag mechanism');assert(api.toolRetained(p.g,plan));
 for(const label of ['A','B','C','D'])assert.equal(api.readTools(p.g).find(s=>s.label===label).points.length,1);
 assert.equal(p.overlays.get('study-assignment-ui').style.visibility,'visible');assert.equal(p.overlays.get('mindtap-assistant-panel').style.visibility,'');
 const changed=plan.map(e=>e.label==='A'?{...e,points:[{x:1,y:1}]}:e);assert.equal(api.toolRetained(p.g,changed),false,'retention checks the actual marker coordinates');
 const stopped=player({cancel:true});await assert.rejects(api.applyTools(stopped.g,plan,stopped.guard),/Stopped/);assert.equal(stopped.events.filter(e=>e==='mouseup').length,1);assert.equal(stopped.overlays.get('study-assignment-ui').style.visibility,'visible');
 for(const config of [{retain:false},{wrong:true}]){const bad=player(config);await assert.rejects(api.applyTools(bad.g,plan,bad.guard),/not retain/);assert.equal(bad.events.filter(e=>e==='mousedown').length,4,'unretained curve stops before standalone markers');}
 console.log('PASS mixed PPF and standalone point detection, complete plans, reused drag, coordinate retention, existing work, gray palettes, unknown tools and Stop');
})().catch(error=>{console.error(error);process.exitCode=1;});
