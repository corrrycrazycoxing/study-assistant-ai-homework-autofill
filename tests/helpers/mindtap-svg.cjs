const transform=(x=0,y=0)=>({a:1,b:0,c:0,d:1,e:x,f:y,inverse(){return transform(-x,-y);},multiply(other){return transform(x+other.e,y+other.f);}});
function svgFixture(source,{doc,offsetY=0}={}){
 const texts=[],shapes=[];
 doc=doc||{defaultView:{}};
 const attrsOf=raw=>Object.fromEntries([...raw.matchAll(/([\w-]+)="([^"]*)"/g)].map(m=>[m[1],m[2]]));
 let svg;
 function node(tag,attrs={},text=''){
  const n={tagName:tag,nodeType:1,isConnected:true,ownerDocument:doc,parentElement:null,namespaceURI:'http://www.w3.org/2000/svg',attrs,style:{},textContent:text,
   getAttribute:k=>attrs[k]??null,getClientRects:()=>[{}],closest:()=>null,matches:()=>false,getScreenCTM:()=>transform(0,offsetY),
   getBBox(){
    if(tag==='rect')return {x:+attrs.x,y:+attrs.y,width:+attrs.width,height:+attrs.height};
    if(tag==='circle')return {x:+attrs.cx-attrs.r,y:+attrs.cy-attrs.r,width:2*attrs.r,height:2*attrs.r};
    if(tag==='path'){const values=(attrs.d?.match(/[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/ig)||[]).map(Number),xs=values.filter((_,i)=>i%2===0),ys=values.filter((_,i)=>i%2===1);return {x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)};}
    return {x:+attrs.x||0,y:(+attrs.y||0)-5,width:text.length*5,height:10};
   },getBoundingClientRect(){const b=this.getBBox();return {x:b.x,y:b.y+offsetY,left:b.x,right:b.x+b.width,top:b.y+offsetY,bottom:b.y+offsetY+b.height,width:b.width,height:b.height};}
  };return n;
 }
 svg=node('svg',attrsOf(source.match(/<svg\b([^>]*)>/)[1]));svg.getBoundingClientRect=()=>({left:0,right:+svg.attrs.width,top:offsetY,bottom:offsetY+(+svg.attrs.height),width:+svg.attrs.width,height:+svg.attrs.height});
 svg.scrollIntoView=()=>{};svg.createSVGPoint=()=>({x:0,y:0,matrixTransform(m){return {x:this.x+m.e,y:this.y+m.f};}});
 for(const m of source.matchAll(/<(text)\b([^>]*)>([^<]*)<\/text>|<(path|rect|circle)\b([^>]*?)\/>/g)){
  const n=node(m[1]||m[4],attrsOf(m[2]||m[5]),m[3]||'');n.parentElement=svg;(m[1]?texts:shapes).push(n);
 }
 svg.querySelectorAll=selector=>[...texts,...shapes].filter(n=>n.isConnected&&selector.split(',').includes(n.tagName));
 function add(tag,attrs){const n=node(tag,attrs);n.parentElement=svg;shapes.push(n);return n;}
 return {svg,doc,texts,shapes,node,add,offsetY};
}
module.exports={svgFixture};
