/* Glidepad • shared by the offline practice canvas and macOS JavaScriptCore.
   Coordinates run from (0,0) at top left to (1,1) at bottom right.
   This file has no access to the network, the DOM or the native bridge. */
(function (root) {
'use strict';
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const clone=v=>JSON.parse(JSON.stringify(v));
const key=(code,mods=0)=>({op:'key',code,mods});
const C=1<<20, S=1<<17, O=1<<19, T=1<<18;
const actions={}, groups={};
function group(name,obj){
  groups[name]=Object.keys(obj);
  for(const [id,[name,icon,act]] of Object.entries(obj))
    actions[id]={name,icon,...(act||{op:id})};
}
group('Sound & display',{
  prev:['Previous track','prev',{op:'media',code:18}],play:['Play / pause','play',{op:'media',code:16}],
  next:['Next track','next',{op:'media',code:17}],mute:['Mute / unmute','mute',{op:'media',code:7}],
  quieter:['Volume down','volume',{op:'volume',step:-1}],louder:['Volume up','volume',{op:'volume',step:1}],
  dim:['Dim display','sun',{op:'light',step:-1}],bright:['Brighten display','sun',{op:'light',step:1}],
  keydown:['Dim keyboard','keyboard',{op:'keys',step:-1}],keyup:['Light keyboard','keyboard',{op:'keys',step:1}]
});
group('Mac tools',{
  mission:['Mission Control','grid',key(126,T)],windows:['App windows','window',key(125,T)],
  desktop:['Show desktop','desktop',key(103)],search:['Spotlight','search',key(49,C)],
  shot:['Capture selection','camera',key(21,C|S)],screen:['Capture screen','camera',key(20,C|S)],
  capture:['Screenshot tools','camera',key(23,C|S)],emoji:['Emoji picker','smile',key(49,T|C)],
  downloads:['Downloads','download',{op:'folder',value:'Downloads'}],finder:['Finder','folder',{op:'app',value:'com.apple.finder'}],
  calculator:['Calculator','plus',{op:'app',value:'com.apple.calculator'}],notes:['Notes','note',{op:'app',value:'com.apple.Notes'}],
  settings:['System Settings','settings',{op:'app',value:'com.apple.systempreferences'}],
  focus:['Focus timer · 25 min','timer'],awake:['Stay awake · 45 min','coffee'],
  lock:['Lock screen','lock',key(12,T|C)],sleep:['Sleep display','moon']
});
group('Windows & desktops',{
  left:['Tile left half','left',{op:'tile',value:'left'}],right:['Tile right half','right',{op:'tile',value:'right'}],
  max:['Fill screen','expand',{op:'tile',value:'max'}],center:['Center window','window',{op:'tile',value:'center'}],
  restore:['Restore window','undo',{op:'tile',value:'restore'}],
  full:['Full screen','expand',key(3,T|C)],minimize:['Minimize','minus',key(46,C)],
  hide:['Hide app','minus',key(4,C)],last:['Last app','apps',key(48,C)],other:['Reverse app switch','apps',key(48,C|S)],
  spaceL:['Previous desktop','back',key(123,T)],spaceR:['Next desktop','forward',key(124,T)]
});
group('Tabs & browsing',{
  newtab:['New tab','plus',key(17,C)],close:['Close tab / window','close',key(13,C)],reopen:['Reopen tab','undo',key(17,C|S)],
  prevtab:['Previous tab','back',key(48,T|S)],nexttab:['Next tab','forward',key(48,T)],
  back:['Back','back',key(33,C)],forward:['Forward','forward',key(30,C)],refresh:['Reload','redo',key(15,C)],
  address:['Address bar','link',key(37,C)],zoomIn:['Zoom in','plus',key(24,C)],zoomOut:['Zoom out','minus',key(27,C)],
  resetZoom:['Actual size','window',key(29,C)],pageUp:['Page up','up',key(116)],pageDown:['Page down','down',key(121)],
  seekBack:['Seek back (player)','prev',key(123)],seekNext:['Seek forward (player)','next',key(124)],
  space:['Space / quick look','play',key(49)]
});
group('Work & editing',{
  copy:['Copy','copy',key(8,C)],paste:['Paste','paste',key(9,C)],plain:['Paste and match style','paste',key(9,C|O|S)],
  cut:['Cut','cut',key(7,C)],undo:['Undo','undo',key(6,C)],redo:['Redo','redo',key(6,C|S)],
  select:['Select all','grid',key(0,C)],find:['Find','search',key(3,C)],save:['Save','download',key(1,C)],
  newdoc:['New document','note',key(45,C)],bold:['Bold','type',key(11,C)],italic:['Italic','type',key(34,C)],
  comment:['Toggle comment','code',key(44,C)],palette:['Command palette','code',key(35,C|S)],
  quick:['Quick open','search',key(35,C)],terminal:['Show terminal','code',key(50,T)],sidebar:['Toggle sidebar','left',key(11,C)],
  filter:['Filter in Excel','grid',key(3,C|S)],cell:['Edit cell (Control U)','type',key(32,T)],
  saveAs:['Save as','download',key(1,C|S)],returnKey:['Return','forward',key(36)],
  keyLeft:['Left arrow','back',key(123)],keyRight:['Right arrow','forward',key(124)],esc:['Escape','close',key(53)],
  mic:['Zoom mic on / off','mic',key(0,C|S)],camera:['Zoom camera on / off','camera',key(9,C|S)]
});
group('App shortcuts',{
  reopenPanel:['Find in files','search',key(3,C|S)], build:['Build project','code',key(11,C)], runProject:['Run in Xcode','play',key(15,C)],
  goFile:['Open quickly in Xcode','search',key(31,C|S)], duplicate:['Duplicate','copy',key(2,C)],
  reader:['Safari Reader','note',key(15,C|S)], privateTab:['Private window','window',key(45,C|S)],
  jump:['Quick switcher','search',key(40,C)], newChat:['New chat','note',key(45,C|S)], library:['Show downloads','download',key(38,C|S)],
  group:['Group selection','grid',key(5,C)], fit:['Fit to window','expand',key(29,C)], place:['Add link','link',key(40,C)],
  reply:['Reply','back',key(15,C)], archive:['Archive in Mail','folder',key(0,C|T)],
  flag:['Flag in Mail','note',key(37,C|S)], splitPane:['Split Terminal pane','left',key(2,C)],
  nextPage:['Next page','down',key(121)],previousPage:['Previous page','up',key(116)],
  newLayer:['New Photoshop layer','plus',key(45,C|S)], quickSearch:['Search in Notion','search',key(35,C)],
  underline:['Underline','type',key(32,C)], newSlide:['New PowerPoint slide','plus',key(46,C)],
  preview:['Preview selection','play',key(49)], help:['Search Help menu','search',key(44,C|S)]
});
group('Your shortcuts',{
  open:['Open app, file or folder','folder'],web:['Open web link','link'],shortcut:['Run Apple Shortcut','bolt'],
  text:['Type a phrase','type'],custom:['Keyboard shortcut','keyboard'],off:['Off','minus']
});
const sliders={
  light:['Brightness','sun'],volume:['Volume','volume'],keys:['Keyboard light','keyboard'],
  tabs:['Switch tabs','apps','prevtab','nexttab'],zoom:['Zoom','search','zoomOut','zoomIn'],
  scroll:['Scroll','scroll'],spaces:['Desktops','desktop','spaceL','spaceR'],
  tracks:['Change tracks','next','prev','next'],seek:['Seek in player','play','seekBack','seekNext'],
  apps:['Switch apps','apps','other','last'],history:['Back / forward','back','back','forward'],
  edits:['Undo / redo','undo','undo','redo'],pair:['Custom pair','bolt'],off:['Off','minus']
};
const basic={
 circle:['Circle','mission'],tick:['Check mark','shot'],z:['Z','undo'],v:['V','search'],m:['M','mute'],
 swipeL:['Swipe left','left'],swipeR:['Swipe right','right'],swipeU:['Swipe up','max'],swipeD:['Swipe down','restore']
};
const templates={
 'Everyday':['light','volume','keys','prev play next'],
 'Browser':['scroll','zoom','tabs','back refresh newtab reopen forward'],
 'Code':['light','volume','tabs','quick palette comment terminal save'],
 'Excel':['scroll','zoom','edits','copy paste find filter save'],
 'Writing':['scroll','zoom','edits','undo copy paste redo find'],
 'Research':['scroll','zoom','tabs','search copy shot notes newtab'],
 'Music':['light','volume','tracks','mute prev play next'],
 'Meetings':['light','volume','off','mic camera awake notes'],
 'Presenting':['light','volume','pair','keyLeft keyRight esc awake'],
 'Arrange windows':['spaces','apps','tabs','left center max right restore'],
 'Screenshots':['light','volume','off','screen shot capture'],
 'Reading':['scroll','zoom','history','pageUp resetZoom pageDown'],
 'Finder':['scroll','zoom','tabs','back space forward downloads'],
 'Video':['light','volume','seek','seekBack space seekNext full'],
 'Focus':['light','volume','keys','focus notes awake'],
 'Minimal':['light','volume','off',''],
 'Brave':['scroll','zoom','tabs','back address newtab reopen forward'],
 'Safari':['scroll','zoom','tabs','back reader address newtab forward'],
 'Chrome':['scroll','zoom','tabs','back refresh address newtab library'],
 'Firefox':['scroll','zoom','history','prevtab newtab reopen nexttab'],
 'VS Code':['light','volume','tabs','quick palette comment terminal save'],
 'Cursor':['scroll','zoom','tabs','quick reopenPanel palette terminal save'],
 'Xcode':['light','volume','tabs','goFile build runProject comment save'],
 'Terminal':['light','volume','tabs','newtab splitPane find copy paste'],
 'ChatGPT':['scroll','zoom','off','newChat copy paste shot'],
 'Claude':['scroll','volume','off','copy paste shot notes'],
 'Codex':['scroll','light','tabs','copy paste find shot focus'],
 'Mail':['scroll','zoom','off','newdoc reply flag find'],
 'Notes':['scroll','edits','zoom','newdoc bold italic place find'],
 'Messages':['scroll','volume','off','newdoc emoji copy paste'],
 'Spotify':['light','volume','tracks','prev play next mute'],
 'Photos':['light','zoom','pair','keyLeft space keyRight full'],
 'Pages':['scroll','zoom','edits','bold italic underline place save'],
 'Keynote':['light','volume','pair','keyLeft keyRight esc awake'],
 'Numbers':['scroll','zoom','edits','find copy paste save calculator'],
 'Final Cut Pro':['light','volume','seek','undo space redo full'],
 'Logic Pro':['light','volume','edits','undo space redo save'],
 'Figma':['scroll','zoom','edits','duplicate group undo redo'],
 'Photoshop':['light','zoom','edits','newLayer fit undo redo save'],
 'Premiere Pro':['light','volume','seek','keyLeft space keyRight undo save'],
 'After Effects':['light','zoom','edits','duplicate space undo redo save'],
 'Slack':['scroll','volume','history','jump find emoji shot'],
 'Zoom':['light','volume','off','mic camera notes awake'],
 'Notion':['scroll','zoom','history','quickSearch place bold emoji'],
 'Word':['scroll','zoom','edits','bold italic underline find save'],
 'PowerPoint':['light','volume','pair','keyLeft newSlide keyRight esc'],
 'Preview':['scroll','zoom','pair','previousPage fit nextPage'],
 'Office desk':['light','volume','tabs','notes calculator downloads shot focus'],
 'Study break':['light','volume','keys','prev play next focus']

};
function layout(name='Everyday'){
 const [left,right,bottom,row]=templates[name]||templates.Everyday;
 return {left,right,bottom,buttons:row?row.split(' '):[],widths:[1,1,1],drawing:name!=='Minimal',
  shapes:Object.fromEntries(Object.entries(basic).map(([id,v])=>[id,v[1]])),trained:[],
  pairs:{left:['dim','bright'],right:['quieter','louder'],bottom:['keyLeft','keyRight']},invert:{}};
}
function defaults(){
 return {v:1,trigger:[54],width:.115,speed:1,haptic:true,hud:'pad',byMouse:false,theme:'mint',
  profiles:[{name:'All apps',bundle:'',pad:layout()}]};
}
const triggers={54:'Right ⌘',55:'Left ⌘',58:'Left ⌥',61:'Right ⌥',59:'Left ⌃',62:'Right ⌃',56:'Left ⇧',60:'Right ⇧',63:'fn'};
const actID=a=>typeof a==='string'?a:a?.id;
function describe(a){
 const k=actID(a),d=actions[k]||actions.off;
 return {...d,name:a?.label||d.name,...(a?.value!==undefined?{value:a.value}:{}),
  ...(k==='custom'?{code:a.code,mods:a.mods}:{})};
}
function resolve(config,bundle){return config.profiles.find(p=>p.bundle.toLowerCase()===(bundle||'').toLowerCase())||config.profiles[0]}
function validate(c){
 if(!c||c.v!==1||typeof c.haptic!=='boolean'||typeof c.byMouse!=='boolean'||!Array.isArray(c.profiles)||!c.profiles.length||c.profiles.length>100||c.profiles[0].bundle!==''||
    !Array.isArray(c.trigger)||!c.trigger.length||c.trigger.length>3||!c.trigger.every(k=>Object.hasOwn(triggers,k))||
    !Number.isFinite(c.width)||c.width<.06||c.width>.2||!Number.isFinite(c.speed)||c.speed<.4||c.speed>2.5||
    !['mint','peach','violet'].includes(c.theme)||!['pad','mini','off'].includes(c.hud))return false;
 function validAction(a){
  if(!Object.hasOwn(actions,actID(a)))return false;
  if(typeof a!=='string'&&(typeof a?.label!=='string'||a.label.length>199))return false;
  if(typeof a==='string')return !['custom','text','web','open','shortcut'].includes(a);
  if(a.id==='custom')return Number.isInteger(a.code)&&a.code>=0&&a.code<128&&Number.isInteger(a.mods)&&((a.mods&~(C|T|O|S))===0);
  return ['text','web','open','shortcut'].includes(a.id)&&typeof a.value==='string'&&a.value.length<=1000&&typeof a.label==='string'&&a.label.length<200;
 }
 return c.profiles.every(({name,bundle,pad:p})=>{
  if(typeof name!=='string'||typeof bundle!=='string'||!p||typeof p.drawing!=='boolean'||!p.invert||typeof p.invert!=='object'||!p.pairs||!p.shapes)return false;
  return ['left','right','bottom'].every(e=>typeof p[e]==='string'&&Object.hasOwn(sliders,p[e])&&(p.invert[e]===undefined||typeof p.invert[e]==='boolean')&&Array.isArray(p.pairs[e])&&p.pairs[e].length===2&&p.pairs[e].every(validAction))&&
   Array.isArray(p.buttons)&&p.buttons.length<=8&&p.buttons.every(validAction)&&
   Array.isArray(p.widths)&&p.widths.length===3&&p.widths.every(w=>Number.isFinite(w)&&w>=.4&&w<=3)&&
   Object.keys(basic).every(k=>validAction(p.shapes[k]))&&Array.isArray(p.trained)&&p.trained.length<=24&&
   p.trained.every(t=>typeof t.name==='string'&&validAction(t.action)&&Array.isArray(t.examples)&&t.examples.length===3&&
    t.examples.every(pts=>Array.isArray(pts)&&pts.length===32&&pts.every(pt=>Array.isArray(pt)&&pt.length===2&&pt.every(x=>Number.isFinite(x)&&Math.abs(x)<2))));
 });
}
function safeJSON(s){try{const c=JSON.parse(s);if(validate(c))return c}catch{}return null}
function widthList(p){
 let list=p.buttons.map((_,i)=>p.buttons.length<=3?p.widths[i]:1);
 let sum=list.reduce((a,b)=>a+b,0);return list.map(n=>n/sum);
}
function zone(p,w,x,y){
 if(y<=.205&&x>=w&&x<=1-w&&p.buttons.length){
  const list=widthList(p);let end=w;
  for(let i=0;i<list.length;i++){
   end+=list[i]*(1-2*w);if(x<=end||i===list.length-1)return actID(p.buttons[i])==='off'?null:i;
  }
 }
 if(x<w)return p.left==='off'?null:'left';
 if(x>1-w)return p.right==='off'?null:'right';
 if(y>.85&&p.bottom!=='off')return 'bottom';
 return p.drawing?'draw':null;
}
function normalize(points){
 if(points.length<3)return null;
 let path=[points[0]],cum=[0],total=0;
 for(const pt of points.slice(1)){
  let step=len(path[path.length-1],pt);if(step<.0015)continue;
  total+=step;cum.push(total);path.push(pt);
 }
 if(total<.105)return null;
 let sample=[],j=1;
 for(let i=0;i<32;i++){
  const t=total*i/31;
  while(j<path.length-1&&cum[j]<t)j++;
  const f=(t-cum[j-1])/(cum[j]-cum[j-1]);
  sample.push([0,1].map(k=>path[j-1][k]+(path[j][k]-path[j-1][k])*f));
 }
 let xx=sample.map(p=>p[0]),yy=sample.map(p=>p[1]);
 let width=Math.max(...xx)-Math.min(...xx),height=Math.max(...yy)-Math.min(...yy);
 let size=Math.max(width,height);if(size<.065)return null;
 return sample.map(([x,y])=>[(x-Math.min(...xx)-width/2)/size,(y-Math.min(...yy)-height/2)/size]);
}
const dist=(a,b)=>a.reduce((d,p,i)=>d+len(p,b[i]),0)/a.length;
const example=(points)=>normalize(points);
const canonical={
 tick:[[[0,.45],[.32,.88],[.98,0]],[[0,.55],[.27,.85],[1,.12]]],
 v:[[[0,0],[.5,1],[1,0]],[[0,0],[.45,.7],[1,0]]],
 z:[[[0,0],[1,0],[0,1],[1,1]],[[0,0],[1,0],[0,.65],[1,.65]]],
 m:[[[0,1],[0,0],[.5,.62],[1,0],[1,1]],[[0,1],[.18,0],[.5,.76],[.82,0],[1,1]]]
};
for(const k in canonical)canonical[k]=canonical[k].map(example);
function recognize(points,p){
 const v=normalize(points);if(!v)return null;
 let best=Infinity,match=null;
 for(const t of p.trained){
  let d=Math.min(...t.examples.map(e=>dist(v,e)));
  if(d<.122&&d<best){best=d;match={gesture:t.name,action:t.action}}
 }
 if(match)return match;
 const result=id=>({gesture:basic[id][0],action:p.shapes[id]});
 let pathLen=0,turn=0,reverse=0,radii=[];
 for(let i=0;i<v.length;i++){
  const [x,y]=v[i];radii.push(Math.hypot(x,y));if(i===0)continue;
  const [a,b]=v[i-1];let theta=Math.atan2(a*y-b*x,a*x+b*y);
  turn+=theta;reverse+=Math.abs(theta);pathLen+=len(v[i-1],v[i]);
 }
 const endGap=len(v[0],v[31]),mean=radii.reduce((x,y)=>x+y)/32;
 const spread=Math.sqrt(radii.reduce((sum,r)=>sum+(r-mean)**2,0)/32);
 if(endGap<.42&&Math.abs(turn)>5.26&&Math.abs(turn)<7.15&&reverse<7.95&&spread<.109&&mean>.315&&Math.min(...radii)>.16)return result('circle');
 const dx=v[31][0]-v[0][0],dy=v[31][1]-v[0][1];
 if(endGap/pathLen>.925&&len(points[0],points[points.length-1])>.155){
  if(Math.abs(dx)>2.3*Math.abs(dy))return result(dx>0?'swipeR':'swipeL');
  if(Math.abs(dy)>2.3*Math.abs(dx))return result(dy>0?'swipeD':'swipeU');
 }
 for(const [k,sets] of Object.entries(canonical))for(const variant of sets){
  const score=dist(v,variant);
  if(score<best&&score<(k==='tick'?.102:.125)){best=score;match=result(k)}
 }
 return match;
}
function lesson(examples,pts){
 const v=normalize(pts);
 if(!v)return {error:'Draw a larger shape in the middle.'};
 if(examples.length&&Math.min(...examples.map(ex=>dist(v,ex)))>.215)return {error:'Try that one again with the same starting point and direction.'};
 return {sample:v};
}
class Engine{
 constructor(){this.reset()}
 reset(){this.track=null;this.blocked=false}
 frame(p,c,x,y,n,id,ms,training=false){
  const point=[x,y];let a=this.track;
  if(n>1||n<0||(n&&(!Number.isFinite(x)||!Number.isFinite(y)||x<-.06||y<-.06||x>1.06||y>1.06))||
    (n&&a&&a.id!==id)){this.blocked=true;this.track=null;return {cancel:true,consume:false}}
  if(this.blocked){if(!n)this.reset();return {consume:false}}
  if(!n){
   this.reset();if(!a||a.z===null)return {consume:false};
   const out={end:true,zone:a.z,consume:false,swallow:a.swallow};
   if(a.z==='draw'&&a.points.length>2&&ms-a.start<4800){
    if(training){out.stroke=a.points;out.message='Sample drawn'}
    else{
     const hit=recognize(a.points,p);
     if(hit){out.gesture=hit.gesture;out.action=describe(hit.action)}
     else if(a.max>.06)out.message='Try a clearer shape';
    }
   }else if(typeof a.z==='number'&&ms-a.start<=550&&a.max<.062&&zone(p,c.width,...a.last)===a.z){
    out.action=describe(p.buttons[a.z]);
   }
   return out;
  }
  if(!a){
   const z=training?'draw':zone(p,c.width,x,y);
   a=this.track={z,id,origin:point,last:point,max:0,points:[point],start:ms,base:z==='bottom'?x:1-y,
    fired:0,swallow:z!==null&&z!=='draw'};
  }
  const z=a.z;if(z===null)return {consume:false};
  a.max=Math.max(a.max,len(a.origin,point));
  const out={zone:z,point,consume:true};
  if(z==='draw'){
   if(len(a.last,point)>=.003){
    if(a.points.length>=420)a.points=a.points.filter((_,i)=>i%2===0);
    a.points.push(point);a.last=point;
   }
   if(a.max>.03)a.swallow=true;
   out.message=training?'Draw a sample':'Draw a shape';
  }else if(typeof z==='number'){
   a.last=point;out.message=describe(p.buttons[z]).name;
  }else{
   const k=p[z],axis=z==='bottom'?x:1-y;
   const continuous=['volume','light','keys','scroll'].includes(k);
   const distance=axis-a.base,limit=(k==='scroll'?.014:continuous?.037:.134)/c.speed;
   const steps=clamp(Math.trunc(distance/limit),-3,3);
   out.message=sliders[k][0];
   if(steps&&(continuous||a.fired<5)){
    const delta=steps*(p.invert[z]?-1:1);
    a.base+=steps*limit;
    if(continuous){
     out.action={op:k,name:out.message,step:delta};out.quiet=k==='scroll';
    }else{
     const pair=k==='pair'?p.pairs[z]:sliders[k].slice(2);
     out.action=describe(pair[delta>0?1:0]);a.fired++;a.base=axis;
    }
   }
  }
  out.swallow=a.swallow;return out;
 }
}
const API={clone,clamp,layout,defaults,templates,triggers,actions,groups,sliders,basic,actID,describe,resolve,
 validate,safeJSON,widthList,zone,normalize,dist,recognize,lesson,Engine,C,S,T,O};
root.Glide=API;
if(typeof module!=='undefined')module.exports=API;
})(globalThis);

// The host uses fixed entry points. Preference data is never evaluated as program text.
var nativeConfig, nativePad, nativeEngine=new Glide.Engine(),nativeName;
function configure(s){
 nativeConfig=Glide.safeJSON(s)||Glide.defaults();
 nativeEngine.reset();return JSON.stringify(nativeConfig);
}
function arm(bundle){
 const profile=Glide.resolve(nativeConfig,bundle);nativePad=profile.pad;nativeName=profile.name;nativeEngine.reset();
 const p=nativePad;
 return {name:nativeName,left:Glide.sliders[p.left][0],right:Glide.sliders[p.right][0],bottom:Glide.sliders[p.bottom][0],
  drawing:p.drawing,widths:Glide.widthList(p),buttons:p.buttons.map(a=>Glide.describe(a).name)};
}
function touchFrame(x,y,n,id,ms,learning){return nativeEngine.frame(nativePad,nativeConfig,x,y,n,id,ms,learning)}
