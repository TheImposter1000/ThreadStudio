/* UI-independent application checks using browser object substitutes.
   This does not replace a real browser playback/export test. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),script=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
class Classes {
 constructor(v=''){this.set=new Set(v.split(/\s+/).filter(Boolean))}
 add(...v){v.forEach(x=>this.set.add(x))}
 remove(...v){v.forEach(x=>this.set.delete(x))}
 contains(v){return this.set.has(v)}
 toggle(v,force){const t=force===undefined?!this.contains(v):!!force;t?this.add(v):this.remove(v);return t}
}
class Element {
 constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.classList=new Classes();this.style={};this.dataset={};this.value='';this.checked=false;this.listeners={};this.disabled=false;this.attrs={};this.isConnected=true;this.textContent='';}
 get options(){return this.children}
 append(...els){for(const e of els){if(e&&typeof e==='object')e.parentElement=this;this.children.push(e)}}
 appendChild(x){this.append(x);return x}
 replaceChildren(...x){this.children=[];this.append(...x)}
 addEventListener(n,fn){(this.listeners[n]??=[]).push(fn)}
 removeEventListener(n,fn){this.listeners[n]=(this.listeners[n]||[]).filter(f=>f!==fn)}
 setAttribute(n,v){this.attrs[n]=String(v)}
 removeAttribute(n){delete this.attrs[n];if(n==='src')this.src=''}
 querySelectorAll(selector){const out=[];for(const e of this.children){if(!(e instanceof Element))continue;if(selector==='video'&&e.tagName==='VIDEO')out.push(e);out.push(...e.querySelectorAll(selector))}return out}
 className=''; remove(){} click(){if(this.onclick)this.onclick()}
}
class Video extends Element {
 constructor(){super('video');this.videoWidth=640;this.videoHeight=360;this.duration=2;this.readyState=2;this.paused=true;this.ended=false;this.currentTime=0}
 play(){this.paused=false;return Promise.resolve()}
 pause(){this.paused=true}
 load(){}
}
class Image extends Element {
 constructor(){super('img');this.naturalWidth=320;this.naturalHeight=240;}
 set src(v){this._src=v;queueMicrotask(()=>this.onload?.())}get src(){return this._src}
 decode(){return Promise.resolve()}
}
class Canvas extends Element{
 constructor(){super('canvas');this.width=300;this.height=150;this.calls=[]}
 getContext(){const c=this.calls;return {drawImage(...a){c.push(a)},fillRect(){},save(){},restore(){},translate(){},scale(){},beginPath(){},clip(){},moveTo(){},lineTo(){},quadraticCurveTo(){},closePath(){},rect(){},getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)})}}
 toDataURL(){return 'data:image/png;base64,AA=='}
 captureStream(){return {getTracks(){return []}}}
}
const elements=new Map();
for(const m of html.matchAll(/<([a-z]+)\b[^>]*\bid="([^"]+)"[^>]*>/gi)){
  const el=new Element(m[1]),v=m[0].match(/\bvalue="([^"]*)"/),cl=m[0].match(/class="([^"]*)"/);el.value=v?.[1]||'';el.classList=new Classes(cl?.[1]||'');elements.set(m[2],el)
}
const document={getElementById:id=>elements.get(id),createElement:tag=>tag==='canvas'?new Canvas():tag==='video'?new Video():tag==='img'?new Image():new Element(tag),createTextNode:s=>String(s),querySelector:()=>new Element(),body:new Element('body'),visibilityState:'visible'};
const context={document,window:{},console,Image,HTMLCanvasElement:Canvas,MediaRecorder:class{static isTypeSupported(type){return type.startsWith('video/webm')}},File,Blob,URL,DOMException,AbortController,fetch,Uint8ClampedArray,performance,setTimeout:(fn,t)=>{const timer=setTimeout(fn,t);timer.unref();return timer},clearTimeout};
context.window=context;context.globalThis=context;vm.createContext(context);
const instrumented=script.replace(/\}\)\(\);\s*$/,'globalThis.testAPI={attachmentKind,inspectAttachment,selectedFormat,makeGifSchedule,loadMediaFile,addPhotos,clearPhotos,photos,setMode,visibleAnimated,availableFormats,getSnapshot,decodePortable,drawCover,drawContain,animatedCanvas,compactEngagement};})();');
vm.runInContext(instrumented,context);
const api=context.testAPI;
(async()=>{
  const video=new File(['test'],'clip.mp4',{type:'video/mp4'}),gif=new File(['test'],'moving.gif',{type:'image/gif'}),jpg=new File(['test'],'photo.jpg',{type:'image/jpeg'});
  assert.equal(api.attachmentKind(video),'video');assert.equal(api.attachmentKind(gif),'gif');
  await assert.rejects(api.loadMediaFile({name:'big.mp4',type:'video/mp4',size:200*1024*1024+1}),/200 MB/);
  assert.equal((await api.loadMediaFile(video)).duration,2);
  await api.addPhotos('outer',[video,jpg,gif]);
  assert.equal(api.photos.outer.length,3);assert.equal(elements.get('outerMediaPreview').children.length,3);
  assert.equal(elements.get('outerMediaPreview').children[0].children[0].tagName,'VIDEO');
  assert.equal(elements.get('outerMediaPreview').children[0].children[0].controls,true);
  assert.equal(api.visibleAnimated().length,2);
  assert.equal(elements.get('downloadBtn').dataset.format,'webm');
  assert.equal(elements.get('downloadLabel').textContent,'Download WEBM');
  const mislabeled=new File(['GIF89a'],'wrong.png',{type:'image/png'});
  assert.equal((await api.inspectAttachment(mislabeled)).kind,'gif');
  assert.equal((await api.loadMediaFile(mislabeled)).file.type,'image/gif');
  assert.deepEqual(Array.from(api.makeGifSchedule([{seconds:.2,frameStarts:[0,50,100,150]}],.2),f=>[f.ms,f.delay]),[[0,50],[50,50],[100,50],[150,50]]);
  assert.deepEqual(Array.from(api.availableFormats(),x=>x.id),['gif','webm']);
  await api.addPhotos('outer',[jpg,jpg]);assert.equal(api.photos.outer.length,4);
  assert.equal(elements.get('outerMediaInput').disabled,true);
  await api.addPhotos('inner',[video]);api.setMode(false);
  assert.equal(api.visibleAnimated().length,2);api.setMode(true);assert.equal(api.visibleAnimated().length,3);
  const snap=api.getSnapshot();assert.equal(snap.images.outer[0].file.type,'video/mp4');
  const decoded=await api.decodePortable({name:'clip.mp4',data:'data:video/mp4;base64,AAE='});assert.equal(decoded.file.type,'video/mp4');
  await assert.rejects(api.decodePortable({data:'data:text/html;base64,AAE='}),/invalid media/);
  const canvas=new Canvas();api.drawContain(canvas.getContext('2d'),new Video(),0,0,100,100);
  assert.equal(canvas.calls.length,1);assert.equal(canvas.calls[0][3],100);
  api.drawCover(canvas.getContext('2d'),new Video(),0,0,100,100);assert.equal(canvas.calls[1].length,9);
  const comp=api.animatedCanvas({source:{width:500,height:700},bg:'#000',origin:{width:250,height:350}},{id:'webm'});
  assert.equal(comp.canvas.width%2,0);assert.equal(comp.canvas.height%2,0);
  comp.draw([{rect:{x:5,y:70,w:220,h:100},grid:{x:5,y:70,w:220,h:100,r:10},cover:false,backdrop:'#000',getFrame:()=>new Video()}],0);
  assert.equal(comp.canvas.calls.length,2);
  assert.equal(api.compactEngagement('24,532'),'24.5K');
  api.clearPhotos('outer');api.setMode(false);assert.equal(elements.get('downloadBtn').dataset.format,'png');
  await api.addPhotos('outer',[gif]);assert.equal(elements.get('downloadBtn').dataset.format,'gif');
  assert.equal(elements.get('downloadLabel').textContent,'Download GIF');
  api.clearPhotos('outer');
  api.clearPhotos('inner');
  console.log('Application logic passed: upload cap, video preview, GIF detection, collage count, quote mode, available formats, project video restore, media composition and engagement display.');
})().catch(e=>{console.error(e);process.exitCode=1});
