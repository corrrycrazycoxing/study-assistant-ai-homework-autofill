const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={StudyMedia:{drawn:n=>n.shown!==false}};vm.createContext(ctx);vm.runInContext(fs.readFileSync('shared/mindtap-graph.js','utf8'),ctx);
const node=(attrs,text='')=>({textContent:text,shown:true,getAttribute:k=>attrs[k]??null});
function fixture(){
 const texts=[];for(let i=0;i<5;i++){texts.push(node({x:50+72*i,y:324},String(1947+i)));texts.push(node({x:28,y:68+60*i},String(2170-100*i)));}texts.push(node({x:195.5,y:341},'YEAR'),node({x:-75.5,y:182},'REAL GDP (Billions of dollars)'));
 const points=[[50,307.58],[122,276.92],[158,250.82],[194,264.68],[230,256.34],[266,256.34],[302,140.96],[338,103.58],[374,56.9]];
 const paths=points.slice(1).map((p,i)=>node({d:`M${points[i]}L${p}`,stroke:'#aa5fd3',fill:'none'}));paths.push(node({d:'M158,308L194,308L194,50L158,50L158,308',stroke:'#83acd3',fill:'#83acd3'}));
 return {texts,paths,svg:{namespaceURI:'http://www.w3.org/2000/svg',querySelectorAll:s=>s==='text'?texts:paths}};
}
const f=fixture(),data=ctx.StudyMindTapGraph.readTimeSeries(f.svg,'The graph included below approximates United States business cycles.');assert(data);assert.equal(data.series[0].points.length,9);assert.equal(data.series[0].points[2].x,1948.5);assert.equal(data.series[0].points.at(-1).x,1951.5);assert.deepEqual({...data.shadedIntervals[0]},{from:1948.5,to:1949});assert(data.series[0].points[3].y<data.series[0].points[2].y,'the recession downturn is retained');
const gap=fixture();gap.paths.splice(2,1);assert.equal(ctx.StudyMindTapGraph.readTimeSeries(gap.svg,'graph'),null);
const mixed=fixture();mixed.paths[2]=node({d:'M158,250.82L194,264.68',fill:'none',stroke:'#ff9900'});assert.equal(ctx.StudyMindTapGraph.readTimeSeries(mixed.svg,'graph'),null,'mixed unlabeled series are not guessed');
const nonlinear=fixture();nonlinear.texts[2].textContent='1948.2';assert.equal(ctx.StudyMindTapGraph.readTimeSeries(nonlinear.svg,'graph'),null);
const code=fs.readFileSync('content-scripts/mindtap.js','utf8');
const referenceLine=code.split('\n').find(l=>l.includes('const needsGraphReference='));const r={text:'The graph included below approximates United States business cycles.',graphics:[]};vm.createContext(r);assert(vm.runInContext('{'+referenceLine+'needsGraphReference}',r));
r.text='Use the figure to answer the choices.';r.graphics=[{tagName:'svg'}];assert(vm.runInContext('{'+referenceLine+'needsGraphReference}',r),'rendered SVG reference discovery must not require graph keywords');
assert(ctx.StudyMindTapGraph.readTimeSeries(f.svg,''),'calibrated time series is recognized without prompt keywords');
console.log('PASS rendered GDP segments, fractional years, shaded recession interval, missing/mixed/nonlinear guards, graph wording');
