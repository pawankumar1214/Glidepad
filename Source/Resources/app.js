'use strict';
const G=Glide,$=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s));
const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const h=escapeHTML, mac=!!window.webkit?.messageHandlers?.glide;
function send(cmd,props={}){if(mac)window.webkit.messageHandlers.glide.postMessage({cmd,...props})}
let settings=G.defaults(),index=0,tab='Controls',state={},tipTimer,training=null,choosing=null,drawTimer;
let profile=()=>settings.profiles[index],pad=()=>profile().pad,keys=()=>settings.trigger.map(k=>G.triggers[k]).join(' + ');
const engine=new G.Engine(),done=new Set();
const pages={Controls:'pad',Shapes:'draw',Practice:'practice',Settings:'settings'};
const edgeNames={left:'Left edge',right:'Right edge',bottom:'Bottom edge'};
const titleCase=s=>s[0].toUpperCase()+s.slice(1);
const button=(label,call,cls='',symbol='')=>`<button class="${cls}" data-do="${h(call)}">${symbol?icon(symbol,16):''}${h(label)}</button>`;
const square=(symbol,call,label)=>`<button class="bare" aria-label="${h(label)}" title="${h(label)}" data-do="${h(call)}">${icon(symbol,16)}</button>`;
const toggle=(id,on,label)=>`<label class="switch"><input type="checkbox" role="switch" id="${h(id)}" aria-label="${h(label)}" ${on?'checked':''}></label>`;
const option=(id,str,sel)=>`<option value="${h(id)}" ${sel?'selected':''}>${h(str)}</option>`;
const choice=(a,call)=>{let d=G.describe(a);return `<button class="actionName" data-do="${call}" title="${h(d.name)}">${icon(d.icon,15)}<span>${h(d.name)}</span>${icon('down',12)}</button>`};
const line=(name,content,sym)=>`<div class="row"><span>${sym?icon(sym,16):''}${name}</span>${content}</div>`;
function toast(text){
 clearTimeout(tipTimer);$('#toast').textContent=text;$('#toast').classList.add('visible');
 tipTimer=setTimeout(()=>$('#toast').classList.remove('visible'),3100);
}
function syncPractice(){
 send('practice',{enabled:tab==='Practice',training:!!training,bundle:profile().bundle});
}
function save(repaint=true){
 if(!G.validate(settings)){toast('Check the new setting and try again.');return}
 send('save',{json:JSON.stringify(settings)});if(repaint)render();
}
function go(t){training=null;tab=t;render();window.scrollTo(0,0)}
function modal(title,content,ok,onOk){
 const d=$('#modal');d.innerHTML=`<div class="spread"><h2>${h(title)}</h2>${square('close','cancel','Close')}</div>${content}
 <p id="problem" class="error" role="status"></p><div class="bottomrow">${button('Cancel','cancel','bare')}<button class="primary" id="accept">${h(ok)}</button></div>`;
 if(!d.open)d.showModal();
 $('#accept').onclick=()=>{const error=onOk();if(error){$('#problem').textContent=error;return}d.close()};
}
function confirmDialog(title,description,affirm,callback){modal(title,`<p>${h(description)}</p>`,affirm,callback)}
function pathLogo(){
 return `<svg viewBox="0 0 82 65" width="74" height="58" fill="none"><path d="M15 48C40 48 56 4 39 9C22 14 14 63 39 56C50 53 53 34 67 28" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><circle cx="67" cy="28" r="9" fill="currentColor" opacity=".15"/><circle cx="67" cy="28" r="4.2" fill="currentColor"/></svg>`;
}
function preview(live=false){
 const p=pad(),width=G.widthList(p);
 const sides=['left','right'].map(k=>{
  const s=G.sliders[p[k]];return `<button data-zone="${k}" data-do="edge:${k}" class="zone slide z-${k} ${p[k]==='off'?'inactive':''}" title="${s[0]}" aria-label="${k} · ${s[0]}">
  ${icon('up',15)}<i class="axis"></i>${icon(s[1],21)}<i class="axis"></i>${icon('down',15)}</button>`;
 }).join('');
 const row=p.buttons.map((a,i)=>{const d=G.describe(a);return `<button aria-label="${h(d.name)}" data-zone="${i}" data-do="btn:${i}" title="${h(d.name)}" style="flex-grow:${width[i]}" class="zone">${icon(d.icon,21)}</button>`}).join('');
 const b=G.sliders[p.bottom];
 return `<section class="panel preview">
 <div class="spread previewtop"><div class="flex"><i class="dot" id="ind"></i><b>${live?'Practice pad':'Trackpad layout'}</b></div>
 <span id="keyhint">${live?'Actions off':'Hold '+`<kbd>${keys()}</kbd>`}</span></div>
 <div class="stage"><div class="pad ${live?'live':''}" style="--edge:${settings.width*100}%">
 ${sides}<div class="strip">${row}</div>
 <button class="zone center ${p.drawing?'':'inactive'}" data-zone="draw" data-do="tab:Shapes">
 ${pathLogo()}<span>${training?'Draw a sample':p.drawing?(live?'Draw here':'Draw a shape'):'Shapes off'}</span>
 ${live?'':'<small>'+(!p.drawing?'Enable in Shapes':(Object.values(p.shapes).filter(a=>G.actID(a)!=='off').length+p.trained.length)+' gestures')+'</small>'}</button>
 <button class="zone bottom ${p.bottom==='off'?'inactive':''}" data-zone="bottom" data-do="edge:bottom">${icon('back',13)}${icon(b[1],15)}${b[0]}${icon('forward',13)}</button>
 <svg id="trail" viewBox="0 0 1000 575" preserveAspectRatio="none"><polyline points=""/><circle r="10"/></svg>
 </div></div><div class="spread foot"><span>${live?'Drag on the pad to try a gesture.':'Click a zone to edit it.'}</span>
 ${live?button('Clear','clear','bare','undo'):button('Try it','tab:Practice','bare','practice')}</div></section>`
}
function selector(){
 return `<div class="flex"><select id="profile" aria-label="Active layout">${settings.profiles.map((p,i)=>option(i,p.name,index===i)).join('')}</select>${button('Add app','addApp','small','plus')}${index?square('trash','deleteApp','Delete this layout'):''}</div>`
}
function sliderSelect(k){
 return `<select data-edge="${k}" aria-label="${edgeNames[k]}">${Object.entries(G.sliders).map(([id,s])=>option(id,s[0],pad()[k]===id)).join('')}</select>`;
}
function controls(){
 const p=pad();return `<div class="heading"><div><h1>Your trackpad</h1><p>Hold <kbd>${keys()}</kbd> and use one finger. Release for normal use.</p></div>${selector()}</div>
 <div class="grid">${preview()}<div class="stack">
 <section class="panel"><div class="spread"><h2>Edge sliders</h2>${button('Presets','presets','small tint','grid')}</div>
 <div class="rows">${Object.keys(edgeNames).map(k=>line(`<button class="bare small" data-do="edge:${k}" title="Edit direction and custom actions">${icon(G.sliders[p[k]][1],16)}${edgeNames[k]}</button>`,sliderSelect(k))).join('')}</div></section>
 <section class="panel"><div class="spread"><h2>Top buttons</h2><div class="btns">
 <span class="subtle">${p.buttons.length} / 8</span>${p.buttons.length?square('minus','less','Remove last button'):''}${p.buttons.length<8?square('plus','more','Add button'):''}</div></div>
 <div class="rows">${p.buttons.map((a,i)=>line(`<span class="count">0${i+1}</span>${p.buttons.length===3?['Left','Middle','Right'][i]:p.buttons.length===2?['Left','Right'][i]:p.buttons.length===1?'Full width':'Top row'}`,choice(a,'btn:'+i))).join('')||'<p>Use + to add a button.</p>'}</div>
 </section></div></div>
 <div class="tools">${tool('timer','Focus timer','25-minute session','focus')+tool('coffee','Keep awake','Keep your display on for 45 min','awake')}</div>`
}
function tool(i,t,b,id){
 return `<div class="panel"><span class="toolicon">${icon(i,21)}</span><div class="label"><h3>${t}</h3><p id="${id}Info" data-normal="${b}">${b}</p></div><button data-do="${id}" id="${id}Btn">Start</button></div>`
}
function shapes(){
 const p=pad();return `<div class="heading"><div><h1>Drawn gestures</h1><p>Start in the middle and lift your finger to run the assigned action.</p></div>${selector()}</div>
 <section class="panel"><div class="spread"><h2>Built-in gestures</h2><div class="flex"><span class="subtle">Enable drawing</span>${toggle('drawing',p.drawing,'Enable drawing')}</div></div>
 <div class="gesture">${Object.entries(G.basic).map(([key,[name]])=>line(name,choice(p.shapes[key],'shape:'+key),key)).join('')}</div>
 <div class="spread"><p class="caption">Trace a circle in either direction. Draw letters in one stroke.</p>${button('Practice','tab:Practice','small tint','practice')}</div></section>
 <section class="panel" style="margin-top:16px"><div class="spread"><h2>Your shapes</h2>${button('Teach a shape','teach','primary small','plus')}</div>
 ${p.trained.length?p.trained.map((t,i)=>line(`<span class="ellipsis">${h(t.name)}</span>`,`<div class="flex">${choice(t.action,'trained:'+i)}${square('trash','forget:'+i,'Remove shape')}</div>`,'draw')).join(''):'<p>Draw your own symbol three times, then choose its action. Samples stay on this Mac.</p>'}</section>`
}
function practice(){
 return `<div class="heading"><div><h1>${training?'Teach a shape':'Practice gestures'}</h1><p>${training?'Repeat the same stroke three times, starting from the same point.':'No actions run here. ' + (mac?'Try the preview or use the physical pad.':'Use your finger or mouse on the pad below.') + ''}</p></div>
 ${training?button('Cancel training','tab:Shapes','small'):selector()}</div>
 <div class="grid">${preview(true)}<section class="panel practicePanel"><div class="cap">${training?'Samples saved':'Recognized action'}</div>
 <div class="practiceResult" id="result">${training?training.examples.length+' of 3':'Ready to try'}</div>
 <p id="hint">${training?'Draw '+h(training.name)+' in the center.':'Start by sliding up along the right edge.'}</p>
 <div class="line"></div><h2>${training?'Training tips':'Practice checklist'}</h2>
 ${training?'<ul><li>Use one continuous line.</li><li>Keep the direction consistent.</li><li>Lift your finger between attempts.</li></ul>':
 `<div class="testGrid">${Object.entries({left:'Left edge',right:'Right edge',bottom:'Bottom edge',button:'Top button',draw:'Shape'}).map(([k,v])=>`<span data-done="${k}">${icon('check',13)}${v}</span>`).join('')}</div>
 <div class="line"></div><h3>Try a circle</h3><p>Draw a loop in the center. Watch for <b>${h(G.describe(pad().shapes.circle).name)}</b> above.</p>`}
 <div class="line"></div>${button(training?'Start over':'Finish practice',training?'clear':'tab:Controls','tint','check')}</section></div>
 <p class="fine" style="margin-top:15px">${mac?'Hold '+keys()+' before touching the physical trackpad. Practice stays on until you leave this tab or close the window.':'This offline preview simulates gestures only. Open Glidepad.app on your Mac for system controls.'}</p>`
}
function preferences(){
 const opts=(id,options)=>`<select id="${id}">${Object.entries(options).map(([k,n])=>option(k,n,settings[id]===k)).join('')}</select>`;
 const range=(k,title,mn,mx,step)=>line(title,`<div class="flex"><input aria-label="${title}" id="${k}" type="range" min="${mn}" max="${mx}" step="${step}" value="${settings[k]}"><span class="subtle" id="${k}Out">${Math.round(settings[k]*100)}%</span></div>`);
 return `<div class="heading"><div><h1>Settings</h1><p>Preferences apply to all layouts and save automatically.</p></div>
 ${button('Restore defaults','reset','small','undo')}</div>
 <div class="grid"><div class="stack"><section class="panel"><h2>Activation</h2><p>Choose one key or a combination of up to three.</p>
 <div class="choices">${Object.entries(G.triggers).map(([k,v])=>button(v,'key:'+k,settings.trigger.includes(+k)?'tint':'')).join('')}</div>
 <div class="rows">${range('width','Edge width',.06,.2,.005)}${range('speed','Sensitivity',.4,2.5,.05)}
 ${line('Haptic feedback',toggle('haptic',settings.haptic,'Haptic feedback'))}</div></section>
 <section class="panel"><h2>Appearance</h2><div class="rows">
 ${line('On-screen guide',opts('hud',{pad:'Full pad',mini:'Compact',off:'Off'}))}${line('Show beside pointer',toggle('byMouse',settings.byMouse,'Show beside pointer'))}
 ${line('Accent color',opts('theme',{mint:'Sea glass',peach:'Apricot',violet:'Lavender'}))}</div></section></div>
 <div class="stack"><section class="panel"><h2>Mac connection</h2><div id="diagnosis" class="rows"></div>
 <p class="fine">Accessibility lets Glidepad hold the pointer still during gestures and send the shortcuts you choose.</p><div class="flex" style="flex-wrap:wrap;margin-top:12px">${button('Accessibility','access','tint small','lock')}${button('Reconnect','reconnect','small','redo')}</div>
 ${line('Open at login',toggle('login',state.login,'Open at login'))}</section>
 <section class="panel"><h2>Layout backup</h2><p class="fine">Includes your preferences, trained shapes, file paths and typed phrases. Keep the file private.</p>
 <div class="flex" style="margin-top:13px">${button('Export JSON','export','small','download')}${button('Import…','import','small','folder')}</div>
 <p class="fine" style="margin-top:14px">Glidepad 1.0 · Apple silicon<br>No account, analytics or subscription.</p></section></div></div>`
}
function updateStatus(){
 const {paused,access,tap,device,held,seen}=state;
 const ok=access&&tap&&device&&!paused;
 const title=!mac?'Preview':paused?'Paused':!ok?'Set up':held?'Key held':'Active';
 $('#status').innerHTML=`<i class="dot ${!ok&&mac?'wait':''}"></i>${title}${icon(paused?'play':ok?'pause':'forward',12)}`;
 $('#status').dataset.do=!mac?'tab:Practice':paused||ok?'pause':!access?'access':'reconnect';
 $('#status').title=!mac?'Practice in this preview':paused?'Resume':ok?'Pause gestures':'Check setup';
 let message='',cta='',cmd='';
 if(mac&&state.access!==undefined){
  if(paused){message='Glidepad is paused. Your normal trackpad controls are active.';cta='Resume';cmd='pause'}
  else if(!access){message='Allow Accessibility so Glidepad can hold the pointer still and send your chosen shortcuts.';cta='Open Accessibility';cmd='access'}
  else if(!tap||!device){message=tap?'No compatible trackpad detected.':'Could not start pointer control. Check Accessibility and relaunch Glidepad.';cta='Reconnect';cmd='reconnect'}
 }
 const banner=message?`<span>${message}</span>${button(cta,cmd,'small')}`:'';
 if($('#banner').innerHTML!==banner)$('#banner').innerHTML=banner;
 if($('#diagnosis'))$('#diagnosis').innerHTML=[['Accessibility',access],['Pointer control',tap],['Trackpad',device],['Touch detected',seen]].map(([k,v])=>line(k,`<span class="subtle">${v?'Ready':!mac?'Preview':k==='Touch detected'?'Waiting':'Inactive'}</span>`)).join('');
 if($('#login'))$('#login').checked=!!state.login;
 if($('#ind'))$('#ind').classList.toggle('wait',!!paused||(mac&&!ok));
 updateTimers();
}
function updateTimers(){
 for(const key of ['focus','awake']){
  if(!$('#'+key+'Btn'))continue;
  const n=Math.max(0,Math.ceil((state[key]||0)-Date.now()/1000));
  const el=$('#'+key+'Info');el.textContent=n?Math.floor(n/60)+':'+String(n%60).padStart(2,'0')+' left':el.dataset.normal;
  $('#'+key+'Btn').textContent=n?'Stop':'Start';$('#'+key+'Btn').classList.toggle('tint',!!n);
 }
}
function render(){
 document.body.dataset.theme=settings.theme;
 $('nav').innerHTML=Object.entries(pages).map(([k,s])=>button(k,'tab:'+k,tab===k?'active':'',s)).join('');
 $('main').innerHTML=({Controls:controls,Shapes:shapes,Practice:practice,Settings:preferences})[tab]();
 updateStatus();engine.reset();syncPractice();
 if(tab==='Practice'){bindPractice();refreshChecks()}
}
function refreshChecks(){$$('[data-done]').forEach(el=>el.classList.toggle('done',done.has(el.dataset.done)))}
let trace=[],latest='';
function traceEvent(o){
 if(tab!=='Practice'||!$('#trail'))return;
 if(o.cancel){clearTrail();$('#hint').textContent='Multi-touch canceled this gesture.';$('.pad').classList.remove('pressed');return}
 if(o.zone===undefined||o.zone===null)return;
 const z=String(o.zone),test=typeof o.zone==='number'?'button':z;
 if(o.point){
  clearTimeout(drawTimer);if(!$('.pad').classList.contains('pressed')){trace=[];latest=''}
  $('.pad').classList.add('pressed');$$('[data-zone]').forEach(el=>el.classList.toggle('hot',el.dataset.zone===z));
  const [x,y]=o.point,pt=[x*1000,y*575];trace.push(pt);
  $('#trail polyline').setAttribute('points',trace.map(p=>p.join(',')).join(' '));
  const head=$('#trail circle');head.setAttribute('cx',pt[0]);head.setAttribute('cy',pt[1]);head.style.display='block';
 }
 if(!training){
  if(o.action&&o.action.op!=='off'){
   const fresh=!done.has(test);done.add(test);refreshChecks();latest=o.action.name;
   if(fresh&&done.size===5){toast('All five gestures complete!');if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
    $$('.testGrid span').forEach((el,i)=>el.animate([{transform:'translateY(0)'},{transform:'translateY(-6px)'},{transform:'translateY(0)'}],{duration:380,delay:i*65}))}
  }
  $('#result').textContent=o.gesture?o.gesture+' · '+latest:latest||o.message||'Try again';
  $('#hint').textContent=o.cancel?'Use one finger.':o.end?'Lift and try another. No action was sent.':(edgeNames[z]||titleCase(test))+' · Preview only';
 }
 if(o.end){
  $('.pad').classList.remove('pressed');drawTimer=setTimeout(clearTrail,650);
  if(training){
   if(!o.stroke){$('#hint').textContent='Try a longer line.';return}
   const lesson=G.lesson(training.examples,o.stroke);
   if(lesson.error){$('#hint').textContent=lesson.error;return}
   training.examples.push(lesson.sample);$('#result').textContent=training.examples.length+' of 3';
   $('#hint').textContent='Nice. Repeat the same stroke.';
   if(training.examples.length===3){
    pad().trained.push(training);pad().drawing=true;const idx=pad().trained.length-1;
    training=null;tab='Shapes';save();editAction('trained',idx);
   }
  }
 }
}
function clearTrail(){
 trace=[];latest='';if(!$('#trail'))return;$('#trail polyline').setAttribute('points','');
 $('#trail circle').style.display='none';$$('.hot').forEach(el=>el.classList.remove('hot'));$('.pad').classList.remove('pressed');
}
function bindPractice(){
 const el=$('.pad');let id=null;
 $$('.pad button').forEach(b=>{b.removeAttribute('data-do');b.tabIndex=-1});
 function step(e,n){
  const r=el.getBoundingClientRect();traceEvent(engine.frame(pad(),settings,(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height,n,e.pointerId,performance.now(),!!training));
 }
 el.onpointerdown=e=>{if(id!==null){step(e,2);return}if(e.button!==0)return;id=e.pointerId;el.setPointerCapture(id);step(e,1)};
 el.onpointermove=e=>{if(e.pointerId===id)step(e,1)};
 el.onpointerup=e=>{if(e.pointerId===id){step(e,0);id=null}};
 el.onpointercancel=()=>{id=null;engine.reset();clearTrail()};
}

// Keyboard codes here are physical Mac virtual keys, independent of event text.
const keycodes={KeyA:0,KeyS:1,KeyD:2,KeyF:3,KeyH:4,KeyG:5,KeyZ:6,KeyX:7,KeyC:8,KeyV:9,KeyB:11,KeyQ:12,KeyW:13,KeyE:14,KeyR:15,KeyY:16,KeyT:17,
 Digit1:18,Digit2:19,Digit3:20,Digit4:21,Digit6:22,Digit5:23,Equal:24,Digit9:25,Digit7:26,Minus:27,Digit8:28,Digit0:29,BracketRight:30,KeyO:31,KeyU:32,BracketLeft:33,
 KeyI:34,KeyP:35,Enter:36,KeyL:37,KeyJ:38,Quote:39,KeyK:40,Semicolon:41,Backslash:42,Comma:43,Slash:44,KeyN:45,KeyM:46,Period:47,Tab:48,Space:49,Backquote:50,
 Backspace:51,Escape:53,Home:115,PageUp:116,Delete:117,End:119,PageDown:121,ArrowLeft:123,ArrowRight:124,ArrowDown:125,ArrowUp:126,
 F1:122,F2:120,F3:99,F4:118,F5:96,F6:97,F7:98,F8:100,F9:101,F10:109,F11:103,F12:111};
function editAction(type,k){
 const p=pad(),pos=Number(k);
 let target,prop,title;
 if(type==='btn'){target=p.buttons;prop=pos;title='Button '+(pos+1)}
 if(type==='shape'){target=p.shapes;prop=k;title=G.basic[k][0]}
 if(type==='trained'){target=p.trained[pos];prop='action';title=target.name}
 if(type==='pair'){const [edge,n]=k.split('-');target=p.pairs[edge];prop=Number(n);title=edgeNames[edge]+(prop?' · Increase':' · Decrease')}
 if(!target)return;
 const old=target[prop],id=G.actID(old);
 let hotkey=id==='custom'?old:null;
 const opt=Object.entries(G.groups).map(([name,list])=>`<optgroup label="${name}">${list.map(key=>option(key,G.actions[key].name,key===id)).join('')}</optgroup>`).join('');
 const adjustable=type==='btn'&&p.buttons.length<=3&&p.buttons.length>1;
 const add=adjustable?`<label>Relative width <span id="sizeOut">${p.widths[pos].toFixed(1)}×</span></label><input type="range" id="size" min=".4" max="3" step=".1" value="${p.widths[pos]}">`:'';
 modal(title,`<label>Action<select id="action">${opt}</select></label><div id="extra"></div>${add}`,'Save action',()=>{
  const next=$('#action').value;let a=next;
  if(next==='custom'){if(!hotkey)return 'Click the shortcut box and press the keys.';a=hotkey}
  else if(['web','text','open','shortcut'].includes(next)){
   const value=$('#value').value;
   if(!value.trim()||value.length>1000)return 'Enter a value between 1 and 1,000 characters.';
   let label='';
   if(next==='web'){try{const u=new URL(value);if(!value.startsWith('https://')||u.username||u.password)throw 0;label=u.hostname}catch{return 'Use an HTTPS link without login credentials.'}}
   if(next==='open'){if(!value.startsWith('/'))return 'Choose an absolute Mac path.';label=value.split('/').pop()||'Open item'}
   if(next==='text')label='Type phrase';if(next==='shortcut')label=value;a={id:next,value,label:label.slice(0,65)};
  }
  target[prop]=a;if(adjustable)p.widths[pos]=Number($('#size').value);save();
 });
 function extra(){
  const next=$('#action').value,initial=next===id?h(old.value):'';
  const labels={shortcut:'Shortcut name in Apple Shortcuts',web:'HTTPS link',text:'Phrase to type',open:'Path to an app, file or folder'};
  let content='';
  if(labels[next]){
   content=`<label>${labels[next]}${next==='text'?`<textarea maxlength="1000" id="value" class="tall">${initial}</textarea>`:`<input id="value" maxlength="1000" value="${initial}" placeholder="${next==='web'?'https://example.com':''}">`}</label>`;
   if(next==='open')content+=button('Choose…','pick','small wide','folder');
   if(next==='text')content+='<p class="fine">Phrases are stored in plain text on this Mac. Keep passwords and confidential information out.</p>';
  }
  if(next==='custom')content=`<label>Shortcut<input id="combo" readonly placeholder="Click and press keys" value="${h(hotkey?.label)}"></label><p class="fine">If macOS reserves the shortcut, it may never reach this box.</p>`;
  if(['lock','sleep','close','cut','paste','returnKey'].includes(next))content+='<p class="fine">This runs immediately in the active app. Test in Practice first.</p>';
  $('#extra').innerHTML=content;
  if($('#combo'))$('#combo').onkeydown=e=>{
   e.preventDefault();e.stopPropagation();
   const code=keycodes[e.code];if(code===undefined)return;
   const mods=(e.metaKey?G.C:0)|(e.ctrlKey?G.T:0)|(e.shiftKey?G.S:0)|(e.altKey?G.O:0);
   const label=(e.ctrlKey?'⌃':'')+(e.altKey?'⌥':'')+(e.shiftKey?'⇧':'')+(e.metaKey?'⌘':'')+e.code.replace(/^(Key|Digit)/,'');
   hotkey={id:'custom',code,mods,label};e.target.value=label;
  }
 }
 $('#action').onchange=extra;extra();if(adjustable)$('#size').oninput=e=>$('#sizeOut').textContent=Number(e.target.value).toFixed(1)+'×';
}
function editEdge(k){
 let p=pad();modal(edgeNames[k],`<div class="row"><span>Slider</span>${sliderSelect(k)}</div>${line('Reverse direction',toggle('invert',p.invert[k],'Reverse direction'))}
 <p class="fine" id="pairInfo"></p>`,'Save edge',()=>{
  const id=$('#modal select').value;p[k]=id;p.invert[k]=$('#invert').checked;save();
  if(id==='pair')setTimeout(()=>pairModal(k),0);
 });
 const sel=$('#modal select');const info=()=>$('#pairInfo').textContent=sel.value==='pair'?'Save, then choose a separate action for each direction.':'By default, up or right increases the level or moves forward.';
 sel.onchange=info;info();
}
function pairModal(k){
 const pair=pad().pairs[k],horizontal=k==='bottom';
 modal('Custom pair',`<p>Pick either direction to edit it. Click the edge to return here.</p>${line(horizontal?'Left':'Down',choice(pair[0],'pair:'+k+'-0'))}${line(horizontal?'Right':'Up',choice(pair[1],'pair:'+k+'-1'))}`,'Done',()=>{});
}
function presetsSelect(defaultName){
 return `<select id="preset">${['General','By app'].map((label,i)=>'<optgroup label="'+label+'">'+(i?Object.keys(G.templates).slice(16).sort():Object.keys(G.templates).slice(0,16)).map(name=>option(name,name,name===defaultName)).join('')+'</optgroup>').join('')}</select>`;
}
function addApp(a){
 if(settings.profiles.some(p=>p.bundle.toLowerCase()===a.bundle.toLowerCase())){index=settings.profiles.findIndex(p=>p.bundle.toLowerCase()===a.bundle.toLowerCase());if(index<0)index=0;render();toast('This app already has a layout.');return}
 if(settings.profiles.length>=100)return toast('Layout limit reached.');
 const name=a.name,base=name.replace(/^(Microsoft |Google |Adobe |Apple )/i,'').replace(/ Browser$/i,'');
 const exact=Object.keys(G.templates).find(k=>k.toLowerCase()===base.toLowerCase());
 const matching=exact||(/brave|safari|chrome|firefox|edge/i.test(name)?'Browser':/code|xcode|cursor/i.test(name)?'Code':/excel/i.test(name)?'Excel':/music|spotify/i.test(name)?'Music':/zoom/i.test(name)?'Meetings':/finder/i.test(name)?'Finder':'Everyday');
 modal('Add '+name,`<p>Glidepad switches to this layout when ${h(name)} is in front.</p><label>Starting layout${presetsSelect(matching)}</label>`,'Add layout',()=>{
  settings.profiles.push({name,bundle:a.bundle,pad:G.layout($('#preset').value)});index=settings.profiles.length-1;save();
 });
}
function act(task){
 const [cmd,k]=task.split(':');const p=pad();
 if(cmd==='tab')go(k);
 if(cmd==='cancel')$('#modal').close();
 if(cmd==='edge')editEdge(k);
 if(['btn','trained','shape','pair'].includes(cmd))editAction(cmd,k);
 if(cmd==='presets')modal('Choose a preset',`<p>This updates the edges and top buttons for ${h(profile().name)}. Your shape assignments stay in place.</p><label>Preset${presetsSelect('Everyday')}</label><p class="fine">The Meetings preset uses Zoom shortcuts. Video controls assume a focused player.</p>`,'Apply preset',()=>{
  profile().pad={...G.layout($('#preset').value),trained:p.trained,shapes:p.shapes};save();
 });
 if(cmd==='less'&&p.buttons.length){p.buttons.pop();save()}
 if(cmd==='more'&&p.buttons.length<8){p.buttons.push('off');save();editAction('btn',p.buttons.length-1)}
 if(cmd==='teach'){
  if(p.trained.length>=24)return toast('Remove one of the 24 trained gestures first.');
  modal('Teach a shape','<p>Pick a distinctive symbol that you can draw in one stroke. Trained shapes take priority over built-in gestures.</p><label>Shape name<input id="shapeName" maxlength="30" placeholder="My spiral"></label>','Begin training',()=>{
   const name=$('#shapeName').value.trim();if(!name)return 'Enter a name.';
   training={name,examples:[],action:'off'};tab='Practice';render();
  });
 }
 if(cmd==='forget')confirmDialog('Forget this shape?','This removes all three samples for '+p.trained[k].name+'.','Forget',()=>{p.trained.splice(Number(k),1);save()});
 if(cmd==='clear'){clearTrail();done.clear();if(training)training.examples=[];render()}
 if(cmd==='addApp'){
  if(mac)send('pickApp');
  else modal('Preview an app layout','<label>Example app<select id="appExample"><option>Brave</option><option>Visual Studio Code</option><option>Microsoft Excel</option><option>Music</option></select></label>','Continue',()=>{
   const name=$('#appExample').value;setTimeout(()=>addApp({name,bundle:'example.'+name}),0);
  });
 }
 if(cmd==='deleteApp'&&index)confirmDialog('Remove this layout?',profile().name+' will use the All apps layout.','Remove',()=>{settings.profiles.splice(index,1);index=0;save()});
 if(cmd==='key'){
  let keys=settings.trigger;if(keys.includes(+k)){if(keys.length===1)return toast('Keep one activation key selected.');keys.splice(keys.indexOf(+k),1)}
  else if(keys.length<3)keys.push(+k);else return toast('Use up to three keys.');
  save();
 }
 if(['focus','awake','pick','access','reconnect','pause','export'].includes(cmd)){
  if(mac)send(cmd);
  else if(cmd==='focus'||cmd==='awake'){state[cmd]=state[cmd]?0:Date.now()/1000+(cmd==='focus'?1500:2700);updateTimers();toast('Timer preview only. This cannot change your Mac.')}
  else toast('Open the Mac app to use this control.');
 }
 if(cmd==='reset')confirmDialog('Reset all layouts?','Your custom layouts, saved phrases and trained shapes will be removed. Export a backup first if needed.','Reset all',()=>{index=0;settings=G.defaults();save()});
 if(cmd==='import'){
  let candidate=null;
  modal('Import a backup',`<p>Only import files you trust. This replaces all your layouts. Actions may type text, open apps or run Shortcuts.</p><input type="file" id="backup" accept=".json,application/json"><p id="summary" class="fine"></p>`,'Replace layouts',()=>{
   if(!candidate)return 'Choose a valid Glidepad backup first.';
   settings=candidate;index=0;save();toast('Backup restored.');
  });
  $('#backup').onchange=async e=>{
   const f=e.target.files[0];candidate=null;
   if(f&&f.size<1000000){try{candidate=G.safeJSON(await f.text())}catch{}}
   $('#summary').textContent=candidate?candidate.profiles.length+' layouts · '+candidate.profiles.map(a=>a.name).join(', '):'Invalid or oversized backup.';
  }
 }
}
document.addEventListener('click',e=>{const x=e.target.closest('[data-do]');if(x&&!x.disabled)act(x.dataset.do)});
document.addEventListener('change',e=>{
 const el=e.target;if(el.closest('dialog'))return;
 if(el.dataset.edge){
  const k=el.dataset.edge;pad()[k]=el.value;save();if(el.value==='pair')pairModal(k);return;
 }
 switch(el.id){
  case 'profile':index=Number(el.value);done.clear();render();break;
  case 'drawing':pad().drawing=el.checked;save();break;
  case 'haptic':case 'byMouse':settings[el.id]=el.checked;save(false);break;
  case 'login':if(mac)send('login',{on:el.checked});else{el.checked=false;toast('Available in the Mac app.')}break;
  case 'theme':case 'hud':settings[el.id]=el.value;save();break;
  case 'speed':case 'width':settings[el.id]=Number(el.value);save(false);break;
 }
});
document.addEventListener('input',e=>{
 const el=e.target;if(['speed','width'].includes(el.id))$('#'+el.id+'Out').textContent=Math.round(Number(el.value)*100)+'%';
});
window.fromGlidepad=({kind,value})=>{
 switch(kind){
 case 'init':if(G.validate(value)){settings=value;index=0;render()}else toast('Unable to load settings.');break;
 case 'state':state=value;updateStatus();break;
 case 'practice':go('Practice');break;
 case 'closed':$('#modal').close();go('Controls');break;
 case 'notice':toast(value);break;
 case 'trace':traceEvent(value);break;
 case 'pickedApp':addApp(value);break;
 case 'picked':if($('#value'))$('#value').value=value.path;break;
 }
};
setInterval(updateTimers,1000);
render();send('ready');
