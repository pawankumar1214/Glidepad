'use strict';
const assert=require('node:assert/strict');
const path=require('path'),fs=require('fs'),vm=require('vm');
const file=path.resolve(__dirname,'../Source/Resources/core.js'),g=require(file);
let count=0;
const test=(s,fn)=>{try{fn();console.log('✓',s);count++;}catch(e){console.error('FAIL',s);throw e}};
const eq=assert.equal,config=g.defaults(),p=config.profiles[0].pad;
function feed(points,{profile=p,config:c=config,learn=false}={}){
 const engine=new g.Engine();
 return points.map(([x=0,y=0,n=1,id=1,t],i)=>engine.frame(profile,c,x,y,n,id,t??i*10,learn));
}
const up=[0,0,0];
const line=(a,b,n)=>Array.from({length:n},(_,i)=>a.map((v,j)=>v+(b[j]-v)*i/(n-1)));
function circle(rev,theta=0,scale=1){
 return Array.from({length:64},(_,i)=>[.5+.14*scale*Math.cos(theta+(rev?-1:1)*i*2*Math.PI/63),.52+.205*scale*Math.sin(theta+(rev?-1:1)*i*2*Math.PI/63)]);
}
test('Default preferences and all preset actions exist',()=>{
 assert(g.validate(config));
 for(const k in g.templates){
  const c=g.defaults();c.profiles[0].pad=g.layout(k);assert(g.validate(c),k);
 }
 for(const [key,,lo,hi] of Object.values(g.sliders))if(lo){assert(g.actions[lo],key);assert(g.actions[hi],key)}
});
test('All three media buttons fire only once, on release',()=>{
 for(const [x,key] of [[.24,18],[.5,16],[.75,17]]){
  const [initial,held,end,next]=feed([[x,.11],[x,.12],up,up]);
  assert(!initial.action&&!held.action&&!next.action);eq(end.action.code,key);eq(end.action.op,'media');eq(end.swallow,true)
 }
});
test('Button drags, long holds and multi-touch do not trigger taps',()=>{
 for(const sequence of [
  [[.5,.11],[.65,.11],[.5,.11],up],[[.5,.1],[0,0,0,1,800]],[[.5,.1],[.5,.1,2],[.5,.1],up],
  [[.5,.1],[.51,.1,1,75],up],[[.5,.1],[NaN,0],up]]){
  assert(!feed(sequence).some(e=>e.action));
 }
});
test('Two fingers cancel an edge until every finger lifts',()=>{
 const arr=feed([[.02,.65],[.02,.6,2],[.02,.3],[.02,.1],up,[.93,.65],[.93,.52],up]);
 assert(!arr.slice(0,5).some(e=>e.action));eq(arr[6].action.op,'volume');
});
test('Volume, brightness and keyboard levels follow direction',()=>{
 for(const [a,b,id] of [[[.03,.7],[.04,.36],'light'],[[.95,.9],[.95,.4],'volume'],[[.17,.93],[.7,.93],'keys']]){
  const f=pts=>feed([...pts,up]).filter(e=>e.action).map(o=>o.action);
  const seq=line(a,b,24),acts=f(seq);assert(acts.length>=6&&acts.every(x=>x.op===id&&x.step>0));
  assert(f(seq.reverse()).every(x=>x.step<0));
 }
});
test('Small edge jitter leaves the system unchanged',()=>{
 assert(!feed([[.05,.4],[.05,.42],[.05,.39],up]).some(o=>o.action));
});
test('Direction inversion, sensitivity and action pairs',()=>{
 const profile=g.layout();profile.invert.right=true;
 const pts=[[.98,.61],[.98,.58],up];
 assert(!feed(pts,{profile})[1].action);
 eq(feed(pts,{profile,config:{...config,speed:2}})[1].action.step,-1);
 profile.bottom='pair';profile.pairs.bottom=['mission','mute'];
 eq(feed([[.2,.92],[.52,.92],up],{profile})[1].action.code,7);
});
test('Top button widths and the eight-button limit',()=>{
 const t=g.layout();t.widths=[2,1,1];eq(g.zone(t,.1,.45,.13),0);
 t.buttons=Array(8).fill('copy');eq(g.zone(t,.1,.89,.11),7);
 eq(g.zone(t,.1,.01,.07),'left');
});
test('Stationary click in the center stays native',()=>{
 const out=feed([[.4,.45],[.41,.45],up]);assert(out.every(o=>!o.action&&!o.swallow));
});
test('Off regions pass through',()=>{
 const profile=g.layout('Minimal');profile.right='off';
 assert(feed([[.96,.4],[.96,.13],up,[.4,.4],[.5,.54],up],{profile}).every(o=>!o.action&&!o.consume))
});
test('Circles work both ways from different starting points',()=>{
 for(const rev of [true,false])for(let i=0;i<15;i++){
  const a=feed([...circle(rev,i*.6,.65+i/40),up]).at(-1);
  eq(a.action.code,126);eq(a.action.mods,g.T);eq(a.gesture,'Circle');
 }
});
test('Letters and four window swipes',()=>{
 const gestures=[
  [[[.3,.5],[.41,.65],[.67,.31]],'Check mark'],[[[.3,.3],[.7,.3],[.3,.7],[.7,.7]],'Z'],
  [[[.3,.3],[.5,.7],[.7,.3]],'V'],[[[.3,.7],[.3,.3],[.5,.53],[.7,.3],[.7,.7]],'M'],
  [line([.35,.5],[.7,.5],25),'Swipe right'],[line([.7,.5],[.35,.5],25),'Swipe left'],
  [line([.5,.6],[.5,.28],25),'Swipe up'],[line([.5,.3],[.5,.75],25),'Swipe down']];
 for(const [points,name] of gestures)eq(feed([...points,up]).at(-1).gesture,name);
});
test('Short, diagonal and incomplete line are rejected',()=>{
 for(const pts of [[[.5,.4],[.51,.5]],line([.31,.36],[.52,.61],20),circle(true).slice(0,29)])assert(!g.recognize(pts,p));
});
test('Three taught samples survive round trip and resize',()=>{
 const examples=[],profile=g.layout(),c=g.defaults();
 const pattern=[[.32,.36],[.32,.6],[.57,.6],[.55,.39],[.44,.4]];
 for(let i=0;i<3;i++){
  const o=feed([...pattern,up],{learn:true}).at(-1);
  assert(!o.action&&o.stroke);const v=g.lesson(examples,o.stroke);assert(v.sample);examples.push(v.sample)
 }
 assert(g.lesson(examples,circle()).error);
 profile.trained.push({name:'Spiral',examples,action:'focus'});c.profiles[0].pad=profile;
 const read=g.safeJSON(JSON.stringify(c));assert(read);
 eq(g.recognize(pattern.map(([x,y])=>[x*.88+.12,y*.88+.09]),read.profiles[0].pad).action,'focus');
});
test('Safety checks reject malformed backups',()=>{
 for(const change of [s=>s.trigger=[],s=>s.trigger=[4],s=>s.speed=-5,s=>s.profiles[0].pad.buttons=['__proto__'],s=>s.profiles[0].pad.buttons=[{id:'custom',mods:8,code:99}],s=>s.profiles[0].pad.left='bad']){
  const bad=g.defaults();change(bad);eq(g.safeJSON(JSON.stringify(bad)),null);
 }
 eq(g.safeJSON('{invalid'),null)
});
test('Native JS entry points, app-specific layout and release cancellation',()=>{
 const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(file,'utf8'),ctx);
 const c=g.defaults();c.profiles.push({name:'Coding',bundle:'com.microsoft.VSCode',pad:g.layout('Code')});
 ctx.configure(JSON.stringify(c));eq(ctx.arm('COM.MICROSOFT.VSCODE').name,'Coding');eq(ctx.arm('com.demo').name,'All apps');
 ctx.touchFrame(.5,.06,1,3,0,false);ctx.arm('');assert(!ctx.touchFrame(0,0,0,3,40,false).action);
});
console.log(count+' test groups passed');
