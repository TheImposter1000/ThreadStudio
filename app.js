
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const names = ['jasmine','marcus','nia','kayla','drew','alex','taylor','chloe','jay','imani','bri','malik','zay','destiny','ari','cam','mya','jordan','sam','morgan','riley','jade','lena','niko','andrea','devon','sky','renee','zoe','ash','dani','rae','kira','ty','noah','ken','lex','milan','paris','kiki','dre','remi','micah','ivy','noelle','sasha','layla','chris','aaron','autumn'];
  const endings = ['',' ♡',' ☆',' 𐙚',' ౨ৎ',' ✿',' !!',' ☾',' ᥫ᭡',' ★',' .',' 🦋'];
  const prefixes = ['','the','its','hey','luv','only','im','not','real','whois','ur','x','miss','just',''];
  const suffixes = ['','s','xo','444','archive','files','online','vibes','jpg','era','zone','daily','444','luv','17','22','7','00','_','x','_'];
  const rand = a => a[Math.floor(Math.random() * a.length)];
  const chance = p => Math.random() < p;
  const tidy = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9_]/g,'').slice(0,15);
  function makeAccount(){
    let base = rand(names), display = chance(.12) ? base.toUpperCase() : chance(.14) ? base[0].toUpperCase()+base.slice(1) : base;
    if(chance(.18)) display = (display + ' ' + rand(['era','archive','world','diary','core']));
    display += rand(endings);
    let h = tidy(rand(prefixes) + (chance(.15) ? base.replace(/[aeiou]/g, match=>chance(.5)?'':match) : base) + rand(suffixes));
    if(h.length < 4) h += String(Math.floor(1000+Math.random()*9000));
    if(chance(.22) && h.length < 13) h += String(Math.floor(10 + Math.random()*90));
    if(chance(.10) && h.length < 14) h = h.slice(0,5)+'_'+h.slice(5);
    return { name: display, handle: '@'+h.slice(0,15) };
  }
  function colorFor(str){let h=0;for(const s of str)h=(h*31+s.codePointAt(0))>>>0;return `hsl(${h%360} 46% 46%)`}
  function initials(str){return ([...str.trim()][0]||'?').toUpperCase()}
  const inputIds=['outerName','outerHandle','outerText','innerName','innerHandle','innerAge','innerText','likes','reposts','replies','views','bookmarks','postTime','postDate'];
  let isQuote=false, threadMode=false, light=false, genAccount=makeAccount();
  let threadReplies=[],nextReplyId=1,currentProjectId=null;
  const photos={outer:[],inner:[]};
  const avatars={outer:null,inner:null};
  const photoVersions={outer:0,inner:0};
  const mediaBusy={outer:false,inner:false};
  const avatarVersions={outer:0,inner:0};
  const maxFileSize=200*1024*1024; // 200 MiB per attachment
  // Uploads use browser-only blob URLs. Nothing is sent to a server.
  function loadImageFile(file){
    if(!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name))return Promise.reject(new Error('Choose an image file, such as JPG, PNG, GIF, or WebP.'));
    if(file.size>maxFileSize)return Promise.reject(new Error('Each photo must be 200 MB or smaller.'));
    const type={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',bmp:'image/bmp',avif:'image/avif'}[file.name.split('.').pop().toLowerCase()];
    if(!file.type.startsWith('image/')&&type)file=new File([file],file.name,{type});
    const url=URL.createObjectURL(file);
    return new Promise((resolve,reject)=>{
      const img=new Image();
      img.onload=()=>{
        if(img.naturalWidth && img.naturalHeight)resolve({img,url,name:file.name,file});
        else {URL.revokeObjectURL(url);reject(new Error('This photo could not be opened.'));}
      };
      img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('This image cannot be opened in your browser. Try a JPG or PNG.'));};
      img.src=url;
    });
  }
  const videoTypes={mp4:'video/mp4',m4v:'video/mp4',webm:'video/webm',mov:'video/quicktime'};
  function attachmentKind(file){
    const ext=(file.name||'').split('.').pop().toLowerCase();
    if(file.type.startsWith('video/')||videoTypes[ext])return 'video';
    if(file.type==='image/gif'||ext==='gif')return 'gif';
    return 'image';
  }
  async function inspectAttachment(file){
    const bytes=new Uint8Array(await file.slice(0,65536).arrayBuffer()),ascii=(offset,count)=>String.fromCharCode(...bytes.subarray(offset,offset+count));
    if(ascii(0,6)==='GIF87a'||ascii(0,6)==='GIF89a')return {kind:'gif',type:'image/gif'};
    if(bytes.length>=21&&ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP'){
      const animated=ascii(12,4)==='VP8X'&&Boolean(bytes[20]&2);
      return {kind:animated?'gif':'image',type:'image/webp'};
    }
    if(bytes[0]===137&&ascii(1,3)==='PNG'&&bytes[4]===13&&bytes[5]===10&&bytes[6]===26&&bytes[7]===10){
      // APNG has an acTL animation control chunk before the first image data.
      // Skip large ancillary chunks by position instead of loading all bytes.
      let offset=8;
      for(let i=0;i<128&&offset+8<=file.size;i++){
        const header=offset+8<=bytes.length?bytes.subarray(offset,offset+8):new Uint8Array(await file.slice(offset,offset+8).arrayBuffer());
        if(header.length!==8)break;
        const size=new DataView(header.buffer,header.byteOffset,8).getUint32(0),name=String.fromCharCode(...header.subarray(4));
        if(name==='acTL')return {kind:'gif',type:'image/png'};
        if(name==='IDAT'||name==='IEND'||offset+12+size>file.size)break;
        offset+=12+size;
      }
      return {kind:'image',type:'image/png'};
    }
    if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return {kind:'image',type:'image/jpeg'};
    if(bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3)return {kind:'video',type:'video/webm'};
    if(ascii(4,4)==='ftyp'){
      const brand=ascii(8,4);
      if(brand==='avif'||brand==='avis')return {kind:brand==='avis'?'gif':'image',type:'image/avif'};
      if(/^(heic|heix|mif1|msf1|hevc|hevx)$/.test(brand))return {kind:'image',type:'image/heic'};
      return {kind:'video',type:brand==='qt  '?'video/quicktime':'video/mp4'};
    }
    const kind=attachmentKind(file),ext=(file.name||'').split('.').pop().toLowerCase();
    return {kind,type:kind==='gif'?'image/gif':kind==='video'?(file.type.startsWith('video/')?file.type:videoTypes[ext]||'video/mp4'):file.type};
  }
  function mediaReady(video,timeout=25000){
    if(video.readyState>=2&&video.videoWidth)return Promise.resolve(video);
    return new Promise((resolve,reject)=>{
      const finish=err=>{clearTimeout(timer);video.removeEventListener('loadeddata',ready);video.removeEventListener('error',fail);err?reject(err):resolve(video)};
      const ready=()=>finish(),fail=()=>finish(new Error('This video format or codec cannot be opened in your browser. Try an MP4 or WebM.'));
      const timer=setTimeout(()=>finish(new Error('The video took too long to open. Try a smaller or different video.')),timeout);
      video.addEventListener('loadeddata',ready,{once:true});video.addEventListener('error',fail,{once:true});
      if(video.error)fail();else if(video.readyState>=2&&video.videoWidth)ready();
    });
  }
  function makeVideo(url){const video=document.createElement('video');video.playsInline=true;video.preload='auto';video.src=url;return video}
  function disposeVideo(video){if(!video)return;video.pause();video.removeAttribute('src');video.load()}
  async function loadMediaFile(file){
    if(file.size>maxFileSize)throw new Error('Each attachment must be 200 MB or smaller.');
    const {kind,type}=await inspectAttachment(file);
    if(type&&file.type!==type)file=new File([file],file.name,{type,lastModified:file.lastModified});
    if(kind!=='video'){const image=await loadImageFile(file);image.kind=kind;image.sourceType=type||image.file.type;return image}
    const url=URL.createObjectURL(file),video=makeVideo(url);video.muted=true;
    try{
      await mediaReady(video);
      if(!Number.isFinite(video.duration)||video.duration<=0){
        // Some WebM recorders omit duration metadata. Seeking to the end lets
        // browsers discover a finite duration when the container supports it.
        await new Promise((resolve,reject)=>{
          const finish=err=>{clearTimeout(timer);video.removeEventListener('durationchange',check);video.removeEventListener('seeked',check);err?reject(err):resolve()};
          const check=()=>{if(Number.isFinite(video.duration)&&video.duration>0)finish()};
          const timer=setTimeout(()=>finish(new Error('Could not read this video length. Re-save it as MP4 or WebM with duration metadata.')),8000);
          video.addEventListener('durationchange',check);video.addEventListener('seeked',check);
          try{video.currentTime=1e10;check()}catch(err){finish(err)}
        });
        await seekVideo(video,0);
      }
      if(!video.videoWidth||!video.videoHeight)throw new Error('This video has no readable frame.');
      const thumb=document.createElement('canvas'),ratio=Math.min(1,220/Math.max(video.videoWidth,video.videoHeight));thumb.width=Math.max(1,Math.round(video.videoWidth*ratio));thumb.height=Math.max(1,Math.round(video.videoHeight*ratio));
      thumb.getContext('2d').drawImage(video,0,0,thumb.width,thumb.height);
      return {kind,url,name:file.name,file,width:video.videoWidth,height:video.videoHeight,duration:video.duration,thumbnail:thumb.toDataURL('image/png')};
    }catch(error){URL.revokeObjectURL(url);throw error}
    finally{disposeVideo(video)}
  }
  function deleteLoaded(item){if(item)URL.revokeObjectURL(item.url)}
  function disposePreviewVideos(preview){for(const video of preview.querySelectorAll('video'))disposeVideo(video)}
  function clearPhotos(which){
    photoVersions[which]++;
    photos[which].forEach(deleteLoaded);
    photos[which]=[];
    $(which+'MediaInput').value='';
    paintPhotos(which);
    $(which+'MediaStatus').textContent='Choose images, GIFs or videos, or drop them here.';
    $(which+'MediaStatus').classList.remove('error');
  }
  function clearAvatar(which){
    avatarVersions[which]++;
    deleteLoaded(avatars[which]);
    avatars[which]=null;
    $(which+'AvatarInput').value='';
    $(which==='outer'?'clearOuterAvatar':'clearInnerAvatar').classList.add('hide');
    render();
  }
  function paintPhotos(which){
    const thumbs=$(which+'MediaThumbs'),preview=$(which+'MediaPreview'),items=photos[which];
    thumbs.replaceChildren();disposePreviewVideos(preview);preview.replaceChildren();
    preview.classList.toggle('hide',items.length===0);
    preview.dataset.count=String(items.length);
    for(const [idx,photo] of items.entries()){
      const thumb=document.createElement('div');thumb.className='photo-thumb';
      const im=document.createElement('img');im.src=photo.thumbnail||photo.url;im.alt=photo.name||'Attachment';
      const remove=document.createElement('button');remove.type='button';remove.className='photo-remove';remove.textContent='×';remove.setAttribute('aria-label','Remove attachment '+(idx+1));
      remove.onclick=()=>{const [gone]=photos[which].splice(idx,1);deleteLoaded(gone);paintPhotos(which)};
      thumb.append(im);if(photo.kind==='gif'||photo.kind==='video'){const label=document.createElement('span');label.className='media-kind';label.textContent=photo.kind==='gif'?'GIF':'VIDEO';thumb.append(label)}thumb.append(remove);thumbs.append(thumb);
      const previewItem=document.createElement('div');previewItem.className='media-item';
      let element;
      if(photo.kind==='video'){element=makeVideo(photo.url);element.controls=true;element.preload='auto';element.setAttribute('aria-label','Video '+(idx+1));element.poster=photo.thumbnail;element.style.aspectRatio=photo.width+' / '+photo.height;}
      else{element=document.createElement('img');element.src=photo.url;element.alt='Attachment '+(idx+1)}
      element.dataset.kind=photo.kind||'image';previewItem.append(element);preview.append(previewItem);
    }
    if(which==='outer')$('moveMediaToQuote').classList.toggle('hide',!isQuote || !photos.outer.length || photos.inner.length+photos.outer.length>4);
    $(which+'MediaCount').textContent=items.length?`${items.length} of 4 attachments · 200 MB each`:'Up to 4 attachments · 200 MB each · Images, GIFs, videos.';
    $(which+'MediaInput').disabled=items.length>=4||mediaBusy[which];
    $(which==='outer'?'addOuterPhotos':'addInnerPhotos').classList.toggle('is-disabled',items.length>=4||mediaBusy[which]);updateAnimationTools();
  }
  async function addPhotos(which,files){
    const list=Array.from(files);
    if(!list.length||mediaBusy[which])return;
    const version=photoVersions[which];let error=null,added=0;
    const status=$(which+'MediaStatus');
    mediaBusy[which]=true;$(which+'MediaInput').disabled=true;updateAnimationTools();
    $(which==='outer'?'addOuterPhotos':'addInnerPhotos').classList.add('is-disabled');
    status.classList.remove('error');status.textContent='Loading media… Larger files may take a moment.';
    try{
      for(const file of list){
        if(photos[which].length>=4){error='You can attach up to 4 media files to each post.';break}
        try{
          const photo=await loadMediaFile(file);
          if(version!==photoVersions[which]){deleteLoaded(photo);break}
          if(photos[which].length>=4){deleteLoaded(photo);error='You can attach up to 4 media files to each post.';break}
          photos[which].push(photo);added++;paintPhotos(which);
        }catch(e){error=e.message}
      }
      if(version===photoVersions[which]){
        status.textContent=error||(added?added+' attachment'+(added>1?'s':'')+' added to the live preview.':'Choose images, GIFs or videos, or drop them here.');
        status.classList.toggle('error',!!error);if(error)notice(error);
        else if(added)notice(added+' attachment'+(added>1?'s':'')+' added to '+(which==='outer'?'your':'the original')+' post.');
      }
    }finally{mediaBusy[which]=false;$(which+'MediaInput').disabled=photos[which].length>=4;$(which==='outer'?'addOuterPhotos':'addInnerPhotos').classList.toggle('is-disabled',photos[which].length>=4);updateAnimationTools()}
  }
  function registerPhotoInputs(which){
    const cap=which==='outer'?'Outer':'Inner';
    $(which+'MediaInput').addEventListener('change',e=>{addPhotos(which,e.target.files);e.target.value=''});
    const dz=$(which+'Dropzone');
    dz.addEventListener('dragover',e=>{e.preventDefault();dz.classList.add('dragover')});
    dz.addEventListener('dragleave',e=>{e.preventDefault();if(!dz.contains(e.relatedTarget))dz.classList.remove('dragover')});
    dz.addEventListener('drop',e=>{e.preventDefault();dz.classList.remove('dragover');addPhotos(which,e.dataTransfer.files)});
    $(which+'AvatarInput').addEventListener('change',async e=>{
      const file=e.target.files[0];e.target.value='';if(!file)return;
      const version=++avatarVersions[which];
      try{const item=await loadImageFile(file);if(version!==avatarVersions[which]){deleteLoaded(item);return}
        deleteLoaded(avatars[which]);avatars[which]=item;
        $(cap==='Outer'?'clearOuterAvatar':'clearInnerAvatar').classList.remove('hide');render();notice('Profile photo added.');
      }catch(err){notice(err.message)}
    });
    $(cap==='Outer'?'clearOuterAvatar':'clearInnerAvatar').onclick=()=>clearAvatar(which);
  }
  registerPhotoInputs('outer');registerPhotoInputs('inner');
  $('moveMediaToQuote').onclick=()=>{
    if(!isQuote || !photos.outer.length || photos.inner.length+photos.outer.length>4)return;
    photos.inner.push(...photos.outer);photos.outer=[];
    photoVersions.outer++;paintPhotos('outer');paintPhotos('inner');
    notice('Moved media into the quoted post.');
  };
  function val(id){return $(id).value}
  // Display X-style compact metrics while preserving the exact amount the user typed.
  // Examples: 24,532 → 24.5K, 1,283 → 1.3K, 1,250,000 → 1.3M.
  function compactEngagement(raw){
    const original=String(raw??'').trim();
    if(!original)return '';
    const match=original.replace(/\s/g,'').match(/^(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)([kmb])?$/i);
    if(!match)return original;
    const units={k:1e3,m:1e6,b:1e9};
    const value=Number(match[1].replace(/,/g,''))*(units[(match[2]||'').toLowerCase()]||1);
    if(!Number.isFinite(value))return original;
    return new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1}).format(value);
  }
  function data(){return {quote:isQuote,thread:threadMode,threadReplies,light,outer:{name:val('outerName')||'Someone',handle:val('outerHandle')||'@username',verified:$('outerVerified').checked,text:val('outerText'),photos:photos.outer,avatar:avatars.outer},inner:{name:val('innerName')||'Someone',handle:val('innerHandle')||'@username',age:val('innerAge'),verified:$('innerVerified').checked,text:val('innerText'),photos:photos.inner,avatar:avatars.inner},likes:compactEngagement(val('likes')),reposts:compactEngagement(val('reposts')),replies:compactEngagement(val('replies')),views:compactEngagement(val('views')),bookmarks:compactEngagement(val('bookmarks')),when:val('postTime')+' · '+val('postDate')}}
  function render(){const d=data();
    $('outerPreviewName').textContent=d.outer.name;
    $('outerPreviewHandle').textContent=d.outer.handle;
    $('outerPreviewText').textContent=d.outer.text||' ';
    $('innerPreviewName').textContent=d.inner.name;
    $('innerPreviewHandle').textContent=d.inner.handle;
    $('innerPreviewText').textContent=d.inner.text||' ';
    $('outerBadge').classList.toggle('hide',!d.outer.verified);
    $('innerBadge').classList.toggle('hide',!d.inner.verified);
    $('innerPreviewAge').textContent=d.inner.age?'· '+d.inner.age:'';
    for(const which of ['outer','inner']){
      const node=$(which+'Avatar'),p=d[which];
      node.textContent=p.avatar?'':initials(p.name);
      node.style.background=p.avatar?`center / cover no-repeat url("${p.avatar.url}")`:colorFor(p.name);
    }
    $('quoteEmbed').classList.toggle('hide',!d.quote);
    renderReplyPreview();
    $('originalSection').classList.toggle('hide',!d.quote);
    $('outerMediaGuide').classList.toggle('hide',!d.quote);
    $('moveMediaToQuote').classList.toggle('hide',!d.quote || !photos.outer.length || photos.inner.length+photos.outer.length>4);
    $('socialOuter').classList.toggle('light',d.light);
    $('previewDate').replaceChildren(document.createTextNode(d.when+' · '));const boldViews=document.createElement('strong');boldViews.textContent=d.views; $('previewDate').append(boldViews,document.createTextNode(' Views'));
    ['Likes','Reposts','Replies','Bookmarks'].forEach(field=>$('preview'+field).textContent=d[field.toLowerCase()]);updateAnimationTools();
  }
  function setMode(quote,thread=false){isQuote=quote;threadMode=thread;if(!quote)$('innerMediaPreview').querySelectorAll('video').forEach(video=>video.pause());
    $('regularBtn').classList.toggle('active',!quote&&!thread);$('quoteBtn').classList.toggle('active',quote);$('threadBtn').classList.toggle('active',thread);
    $('threadSection').classList.toggle('hide',!thread);render()}

  inputIds.forEach(id=>$(id).addEventListener('input',render));
  $('regularBtn').onclick=()=>setMode(false);$('quoteBtn').onclick=()=>setMode(true);$('threadBtn').onclick=()=>setMode(false,true);
  function populate(which){const a=makeAccount();$(which+'Name').value=a.name;$(which+'Handle').value=a.handle;render()}
  $('generateOuter').onclick=()=>populate('outer');$('generateInner').onclick=()=>populate('inner');
  const randomWhole=(low,high)=>Math.floor(low+Math.random()*(high-low+1));
  function readableCount(value){
    if(value>=1000000){const n=value/1000000;return (n>=10?n.toFixed(0):n.toFixed(1)).replace(/\.0$/,'')+'M'}
    if(value>=10000){const n=value/1000;return (n>=100?n.toFixed(0):n.toFixed(1)).replace(/\.0$/,'')+'K'}
    return Math.round(value).toLocaleString('en-US');
  }
  function randomizePostDetails(){
    // Keep counts plausible: views exceed likes, and replies / reposts / bookmarks scale with reach.
    const type=Math.random();
    let views;
    if(type<.53)views=randomWhole(300,17000);
    else if(type<.88)views=randomWhole(17001,680000);
    else views=randomWhole(680001,22000000);
    const likes=Math.max(0,Math.round(views*(.008+Math.random()*.115)));
    const reposts=Math.round(likes*(.015+Math.random()*.29));
    const replies=Math.round(likes*(.008+Math.random()*.17));
    const bookmarks=Math.round(likes*(.005+Math.random()*.21));
    const counts={likes,reposts,replies,views,bookmarks};
    Object.entries(counts).forEach(([field,value])=>$(field).value=readableCount(value));
    // Only the five engagement values change. Preserve the user's date and time exactly.
    render();
    notice('Likes, reposts, replies, bookmarks, and views randomized. Date and time unchanged.');
  }
  $('randomizeDetails').onclick=randomizePostDetails;
  $('themeToggle').onclick=()=>{light=!light;$('themeToggle').classList.toggle('on',light);$('themeToggle').setAttribute('aria-checked',String(light));render()};
  const defaults=Object.fromEntries(inputIds.map(id=>[id,val(id)]));const verifyDefaults={outer:$('outerVerified').checked,inner:$('innerVerified').checked};
  ['outerVerified','innerVerified'].forEach(id=>$(id).addEventListener('change',render));
  $('resetBtn').onclick=()=>{inputIds.forEach(id=>$(id).value=defaults[id]);$('outerVerified').checked=verifyDefaults.outer;$('innerVerified').checked=verifyDefaults.inner;clearPhotos('outer');clearPhotos('inner');clearAvatar('outer');clearAvatar('inner');clearThreadReplies();currentProjectId=null;$('projectName').value='My tweet draft';isQuote=false;threadMode=false;light=false;$('themeToggle').classList.remove('on');$('themeToggle').setAttribute('aria-checked','false');setMode(false);notice('Reset to the original example.')};
  function notice(s){$('notice').textContent=s;setTimeout(()=>{if($('notice').textContent===s)$('notice').textContent=''},3600)}
  function route(view){const project=view==='projects',generator=view===true;if(project||generator)$('socialOuter').querySelectorAll('video').forEach(video=>video.pause());
    $('workspace').classList.toggle('hide',generator||project);$('generatorView').classList.toggle('show',generator);$('projectsView').classList.toggle('show',project);
    $('modebuttons').classList.toggle('hide',generator||project);$('navCreate').classList.toggle('selected',!generator&&!project);
    $('navRandom').classList.toggle('selected',generator);$('navProjects').classList.toggle('selected',project);
    $('pagetitle').textContent=generator?'Make a new identity.':project?'Your saved creations.':'Create a post.';
    $('pagesubtitle').textContent=generator?'One click for a fictional name and username.':project?'Pick up where you left off, or import a backup.':'Make it look like a moment worth sharing.';
    if(generator)genRender();if(project)showProjects()}

  $('navCreate').onclick=()=>route(false);$('navRandom').onclick=()=>route(true);$('navProjects').onclick=()=>route('projects');
  function genRender(){$('genName').textContent=genAccount.name;$('genHandle').textContent=genAccount.handle}
  $('genNew').onclick=()=>{genAccount=makeAccount();genRender()};
  $('genCopy').onclick=async()=>{try{await navigator.clipboard.writeText(genAccount.name+'\n'+genAccount.handle);$('genCopy').textContent='Copied!';setTimeout(()=>$('genCopy').textContent='Copy name + username',1500)}catch(e){$('genCopy').textContent='Select and copy the names above'}};
  $('genUse').onclick=()=>{$('outerName').value=genAccount.name;$('outerHandle').value=genAccount.handle;route(false);render();notice('New account applied to post.')};

  // Reply thread editor and preview. Account labels are always inserted as text, never HTML.
  function newReply(){const a=makeAccount();return {id:nextReplyId++,name:a.name,handle:a.handle,age:'1h',text:'',verified:false,likes:'12',reposts:'2',replies:'1',avatar:null}}
  const replySVG={chat:'<svg viewBox="0 0 24 24"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 10 10 0 0 1-4-.8L3 21l1.8-5a9 9 0 1 1 16.2-4.5Z"/></svg>',repost:'<svg viewBox="0 0 24 24"><path d="m16 3 4 4-4 4M20 7H7a4 4 0 0 0-4 4v1M8 21l-4-4 4-4M4 17h13a4 4 0 0 0 4-4v-1"/></svg>',like:'<svg viewBox="0 0 24 24"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg>'};
  function clearThreadReplies(){threadReplies.forEach(r=>deleteLoaded(r.avatar));threadReplies=[];drawReplyEditors();renderReplyPreview()}
  function drawReplyEditors(){const host=$('replyEditors');host.replaceChildren();$('threadCountLabel').textContent=threadReplies.length+' '+(threadReplies.length===1?'reply':'replies');
    threadReplies.forEach((r,index)=>{
      const card=document.createElement('div');card.className='thread-edit';card.dataset.id=r.id;
      card.innerHTML=`<div class="thread-edit-heading"><span class="reply-number"></span><div class="actions"><button type="button" class="action-btn ghost" data-action="up" aria-label="Move reply up">↑</button><button type="button" class="action-btn ghost" data-action="down" aria-label="Move reply down">↓</button><button type="button" class="action-btn ghost" data-action="remove">Remove</button></div></div><div class="row"><div class="field"><label>Display name</label><input data-key="name" maxlength="55"/></div><div class="field"><label>Username</label><input data-key="handle" maxlength="35"/></div></div><div class="row"><div class="field"><label>Reply age</label><input data-key="age" maxlength="25"/></div><div class="field"><label>Blue badge</label><label class="checkfield"><input data-key="verified" type="checkbox"/> Verified</label></div></div><div class="field"><label>Reply text</label><textarea data-key="text" placeholder="Write a reply..."></textarea></div><div class="row"><div class="field"><label>Likes</label><input data-key="likes"/></div><div class="field"><label>Reposts</label><input data-key="reposts"/></div></div><div class="field"><label>Replies</label><input data-key="replies"/></div><div class="reply-pfp"><label class="action-btn ghost photo-picker">Upload profile photo<input class="native-photo-input" type="file" accept="image/*" data-action="avatar"/></label><button type="button" class="action-btn ghost" data-action="clearAvatar">Clear picture</button><img class="reply-photo hide" alt="Reply profile picture"/></div><div class="reply-actions"><button type="button" class="action-btn" data-action="randomAccount">Random account</button><button type="button" class="action-btn" data-action="randomStats">Random engagement</button></div>`;
      card.querySelector('.reply-number').textContent='REPLY '+(index+1);
      card.querySelectorAll('[data-key]').forEach(el=>{const key=el.dataset.key;if(el.type==='checkbox')el.checked=r[key];else el.value=r[key];el.addEventListener('input',()=>{r[key]=el.type==='checkbox'?el.checked:el.value;renderReplyPreview()});el.addEventListener('change',()=>{r[key]=el.type==='checkbox'?el.checked:el.value;renderReplyPreview()})});
      const pic=card.querySelector('.reply-photo');if(r.avatar){pic.src=r.avatar.url;pic.classList.remove('hide')}
      card.addEventListener('click',async e=>{const btn=e.target.closest('button[data-action]');if(!btn)return;const action=btn.dataset.action;
        if(action==='remove'){deleteLoaded(r.avatar);threadReplies=threadReplies.filter(z=>z!==r);drawReplyEditors();renderReplyPreview()}
        else if(action==='up'||action==='down'){const i=threadReplies.indexOf(r),j=i+(action==='up'?-1:1);if(j>=0&&j<threadReplies.length){[threadReplies[i],threadReplies[j]]=[threadReplies[j],threadReplies[i]];drawReplyEditors();renderReplyPreview()}}
        else if(action==='randomAccount'){Object.assign(r,makeAccount());drawReplyEditors();renderReplyPreview()}
        else if(action==='randomStats'){const n=randomWhole(5,10000);r.likes=readableCount(n);r.reposts=readableCount(Math.floor(n*(.02+Math.random()*.3)));r.replies=readableCount(Math.floor(n*(.01+Math.random()*.1)));drawReplyEditors();renderReplyPreview()}
        else if(action==='clearAvatar'){deleteLoaded(r.avatar);r.avatar=null;drawReplyEditors();renderReplyPreview()}
      });
      card.querySelector('[data-action="avatar"]').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{const obj=await loadImageFile(file);if(!threadReplies.includes(r)){deleteLoaded(obj);return}deleteLoaded(r.avatar);r.avatar=obj;drawReplyEditors();renderReplyPreview()}catch(err){notice(err.message)}});
      host.append(card);
    });
  }
  function renderReplyPreview(){const host=$('threadPreview');host.replaceChildren();host.classList.toggle('hide',!threadMode||threadReplies.length===0);
    if(!threadMode)return;
    threadReplies.forEach(r=>{
      const node=document.createElement('div');node.className='thread-reply';
      const head=document.createElement('div');head.className='reply-profile';
      const pic=document.createElement('div');pic.className='avatar';pic.textContent=r.avatar?'':initials(r.name);pic.style.background=r.avatar?`center / cover no-repeat url("${r.avatar.url}")`:colorFor(r.name);
      const desc=document.createElement('div');desc.className='thread-reply-name';const name=document.createElement('strong');name.textContent=r.name||'Someone';desc.append(name);
      if(r.verified){const verified=document.createElement('span');verified.className='verify-badge';verified.title='Verified';verified.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.4 14.65 3l3.07.04 1.59 2.64 2.66 1.56-.02 3.1L23.5 13l-1.55 2.7.02 3.05-2.66 1.57-1.59 2.65-3.07.04L12 24.5l-2.65-1.49-3.07-.04-1.59-2.65-2.66-1.57.02-3.05L.5 13l1.55-2.66-.02-3.1 2.66-1.56 1.59-2.64L9.35 3z"/><path d="m7 12.5 3.5 3.5 6.5-7"/></svg>';desc.append(verified)}
      const handle=document.createElement('span');handle.textContent=(r.handle||'@username')+(r.age?' · '+r.age:'');desc.append(handle);head.append(pic,desc);
      const body=document.createElement('div');body.className='reply-content';body.textContent=r.text||' ';
      const stats=document.createElement('div');stats.className='reply-metrics';for(const [key,svg] of [['replies',replySVG.chat],['reposts',replySVG.repost],['likes',replySVG.like]]){const stat=document.createElement('span');stat.innerHTML=svg;const count=document.createElement('span');count.textContent=compactEngagement(r[key]||'0');stat.append(count);stats.append(stat)}
      node.append(head,body,stats);host.append(node);
    });
  }
  $('addReply').onclick=()=>{if(threadReplies.length>=12){notice('You can add up to 12 replies per thread.');return}const r=newReply();r.text=rand(['this is actually so real','wait because I was thinking the same thing','not everyone is ready for that conversation','the replies are about to be interesting','exactly what I was saying']);threadReplies.push(r);drawReplyEditors();renderReplyPreview();notice('Reply added. Edit its text or generate another account.')};

  // IndexedDB stores the full draft and media blobs, even after the browser closes.
  function openProjectDB(){return new Promise((resolve,reject)=>{
    if(!('indexedDB'in window))return reject(new Error('Browser storage is not available'));
    const request=indexedDB.open('threadstudio-projects-v1',1);
    request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('projects'))request.result.createObjectStore('projects',{keyPath:'id'})};
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error('Unable to open browser storage'));
  })}
  async function projectTransaction(mode,callback){const db=await openProjectDB();return new Promise((resolve,reject)=>{const tx=db.transaction('projects',mode),store=tx.objectStore('projects');let result;
    tx.oncomplete=()=>{db.close();resolve(result)};tx.onerror=()=>{db.close();reject(tx.error||new Error('Browser storage failed'))};tx.onabort=()=>{db.close();reject(tx.error||new Error('Browser storage was interrupted'))};
    try{const req=callback(store);if(req){req.onsuccess=()=>{result=req.result};req.onerror=()=>{reject(req.error||new Error('Project request failed'))}}}catch(err){tx.abort();reject(err)}
  })}
  function getSnapshot(){return {version:2,fields:Object.fromEntries(inputIds.map(k=>[k,$(k).value])),verified:{outer:$('outerVerified').checked,inner:$('innerVerified').checked},quote:isQuote,thread:threadMode,light,
    images:{outer:photos.outer.map(p=>({name:p.name,file:p.file})),inner:photos.inner.map(p=>({name:p.name,file:p.file}))},
    avatars:{outer:avatars.outer?{name:avatars.outer.name,file:avatars.outer.file}:null,inner:avatars.inner?{name:avatars.inner.name,file:avatars.inner.file}:null},
    threadReplies:threadReplies.map(r=>({...r,avatar:r.avatar?{name:r.avatar.name,file:r.avatar.file}:null}))};}
  async function importImage(entry,allowVideo=false){if(!entry||!entry.file)return null;let file=entry.file;
    if(!(file instanceof Blob))throw new Error('A saved image could not be restored');
    if(!file.name)file=new File([file],entry.name||'saved-photo.png',{type:file.type||'image/png'});
    return allowVideo?loadMediaFile(file):loadImageFile(file);
  }
  async function applySnapshot(snap){if(!snap||!snap.fields)throw new Error('This is not a valid ThreadStudio project.');
    clearPhotos('outer');clearPhotos('inner');clearAvatar('outer');clearAvatar('inner');clearThreadReplies();
    for(const id of inputIds)if(typeof snap.fields[id]==='string')$(id).value=snap.fields[id];
    $('outerVerified').checked=!!snap.verified?.outer;$('innerVerified').checked=!!snap.verified?.inner;
    light=!!snap.light;$('themeToggle').classList.toggle('on',light);$('themeToggle').setAttribute('aria-checked',String(light));
    for(const which of ['outer','inner']){
      for(const entry of (snap.images?.[which]||[]).slice(0,4))photos[which].push(await importImage(entry,true));
      avatars[which]=await importImage(snap.avatars?.[which]);paintPhotos(which);
      $(which==='outer'?'clearOuterAvatar':'clearInnerAvatar').classList.toggle('hide',!avatars[which]);
    }
    threadReplies=[];
    for(const entry of (snap.threadReplies||[]).slice(0,12)){
      const r={...entry,id:nextReplyId++};r.avatar=await importImage(entry.avatar);threadReplies.push(r);
    }
    drawReplyEditors();setMode(!!snap.quote,!!snap.thread);route(false);render();
  }
  async function saveProject(forceNew=false){const name=$('projectName').value.trim()||'Untitled project';$('saveStatus').textContent='Saving your draft and media...';
    const id=forceNew||!currentProjectId?'project-'+Date.now()+'-'+Math.random().toString(36).slice(2,8):currentProjectId;
    try{await projectTransaction('readwrite',store=>store.put({id,name,updatedAt:Date.now(),snapshot:getSnapshot()}));
      currentProjectId=id;$('saveStatus').textContent='Saved “'+name+'” on this browser.';notice('Project saved. Open Saved Projects to load it later.');
    }catch(err){console.error(err);$('saveStatus').textContent='Could not save: '+err.message+'. You can download a project backup instead.';notice('Save failed. Check browser storage permissions or available space.')}
  }
  $('saveProject').onclick=()=>saveProject(false);$('saveProjectCopy').onclick=()=>saveProject(true);
  async function showProjects(){const host=$('projectsList');host.replaceChildren();try{const list=await projectTransaction('readonly',store=>store.getAll());
    list.sort((a,b)=>b.updatedAt-a.updatedAt);if(!list.length){const p=document.createElement('p');p.className='small';p.textContent='No saved projects yet. Create a post, then select Save project.';host.append(p);return}
    for(const project of list){const item=document.createElement('div');item.className='project-item';const info=document.createElement('div');const title=document.createElement('strong');title.textContent=project.name;
      const date=document.createElement('small');date.textContent='Edited '+new Date(project.updatedAt).toLocaleString()+(project.snapshot?.thread?' · Reply thread':project.snapshot?.quote?' · Quote post':' · Regular post');info.append(title,date);
      const actions=document.createElement('div');actions.className='actions';const load=document.createElement('button');load.className='action-btn primary';load.textContent='Open';load.onclick=async()=>{load.disabled=true;try{await applySnapshot(project.snapshot);currentProjectId=project.id;$('projectName').value=project.name;notice('Opened saved project.')}catch(e){console.error(e);$('projectNotice').textContent='Could not open this project: '+e.message}finally{load.disabled=false}};
      const remove=document.createElement('button');remove.className='action-btn ghost';remove.textContent='Delete';remove.onclick=async()=>{if(!confirm('Delete “'+project.name+'” from this browser?'))return;try{await projectTransaction('readwrite',store=>store.delete(project.id));if(currentProjectId===project.id)currentProjectId=null;showProjects()}catch(e){$('projectNotice').textContent='Could not delete: '+e.message}};
      actions.append(load,remove);item.append(info,actions);host.append(item)}
  }catch(e){console.error(e);const p=document.createElement('p');p.className='small';p.textContent='Saved projects unavailable in this browser: '+e.message+'. You can still use project backup files.';host.append(p)}}
  $('newProject').onclick=()=>{$('resetBtn').click();route(false)};
  function fileToDataURL(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file)})}
  async function downloadProjectFile(){try{const snap=getSnapshot();$('projectNotice').textContent='Building portable backup...';
    const serialize=async obj=>obj?{name:obj.name,data:await fileToDataURL(obj.file)}:null;
    for(const which of ['outer','inner']){snap.images[which]=await Promise.all(snap.images[which].map(serialize));snap.avatars[which]=await serialize(snap.avatars[which])}
    for(const r of snap.threadReplies)r.avatar=await serialize(r.avatar);
    const blob=new Blob([JSON.stringify({kind:'threadstudio-project',name:$('projectName').value||'Untitled project',snapshot:snap})],{type:'application/json'});
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='threadstudio-'+Date.now()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),120000);
    $('projectNotice').textContent='Backup downloaded. Import this JSON file later to continue editing.';
  }catch(err){console.error(err);$('projectNotice').textContent='Backup failed: '+err.message}}
  $('exportProject').onclick=downloadProjectFile;
  async function decodePortable(obj){if(!obj)return null;if(typeof obj.data!=='string'||!/^data:(image|video)\/[a-z0-9.+-]+;base64,/i.test(obj.data))throw new Error('Project contains invalid media');
    const response=await fetch(obj.data),blob=await response.blob();return {name:obj.name||'imported-image.png',file:new File([blob],obj.name||'imported-image.png',{type:blob.type})}}
  $('importProject').addEventListener('change',async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;
    try{const doc=JSON.parse(await file.text());if(doc.kind!=='threadstudio-project'||!doc.snapshot)throw new Error('Not a ThreadStudio backup file');
      const snap=doc.snapshot;for(const which of ['outer','inner']){snap.images[which]=await Promise.all((snap.images?.[which]||[]).map(decodePortable));snap.avatars[which]=await decodePortable(snap.avatars?.[which])}
      for(const r of snap.threadReplies||[])r.avatar=await decodePortable(r.avatar);
      await applySnapshot(snap);currentProjectId=null;$('projectName').value=doc.name||'Imported project';notice('Portable project imported. Save it to add it to your library.');
    }catch(err){console.error(err);$('projectNotice').textContent='Import failed: '+err.message}
  });

  // The exported image is drawn locally on canvas, without external dependencies.
  // Export icons use the exact SVG path definitions already used by the live preview.
  // Image crop helpers used by the live-preview capture.
  function drawCover(ctx,img,x,y,w,h){
    const sw=img.naturalWidth||img.videoWidth||img.displayWidth||img.width,sh=img.naturalHeight||img.videoHeight||img.displayHeight||img.height;
    if(!sw||!sh)return;const scale=Math.max(w/sw,h/sh),cropW=w/scale,cropH=h/scale;
    ctx.drawImage(img,(sw-cropW)/2,(sh-cropH)/2,cropW,cropH,x,y,w,h);
  }
  function drawContain(ctx,img,x,y,w,h){
    const sw=img.naturalWidth||img.videoWidth||img.displayWidth||img.width,sh=img.naturalHeight||img.videoHeight||img.displayHeight||img.height;
    if(!sw||!sh)return;
    const scale=Math.min(w/sw,h/sh);
    const displayW=sw*scale,displayH=sh*scale;
    ctx.drawImage(img,x+(w-displayW)/2,y+(h-displayH)/2,displayW,displayH);
  }
  // Automatic export layout. Choose a standard rectangle or square based on
  // the rendered post's actual aspect ratio; keep long reply threads legible.
  // This is internal behavior, not a user-facing setting.
  function chooseExportShape(source){
    const ratio=source.height/source.width;
    if(ratio<=.79)return {name:'landscape',width:1200,height:900};
    if(ratio<=1.11)return {name:'square',width:1080,height:1080};
    if(ratio<=1.48)return {name:'portrait',width:1080,height:1350};
    if(ratio<=1.97)return {name:'tall',width:1080,height:1920};
    // Fit lengthy threads into a taller rectangle rather than shrinking text
    // to fit a fixed-size square. Cap height for browser canvas compatibility.
    const width=1080,margin=40;
    const idealHeight=Math.ceil((source.height/source.width)*(width-2*margin)+2*margin);
    return {name:'thread',width,height:Math.min(16000,Math.max(1920,idealHeight))};
  }
  function composeExportCanvas(source,bg){
    const chosen=chooseExportShape(source);
    const {width,height}=chosen;
    const framed=document.createElement('canvas');framed.width=width;framed.height=height;
    const g=framed.getContext('2d',{alpha:false});
    if(!g)throw new Error('Cannot render the export canvas');
    g.fillStyle=bg;g.fillRect(0,0,width,height);
    const margin=chosen.name==='landscape'?34:40;
    const scale=Math.min((width-margin*2)/source.width,(height-margin*2)/source.height);
    const drawWidth=source.width*scale,drawHeight=source.height*scale;
    const x=(width-drawWidth)/2,y=(height-drawHeight)/2;
    g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
    g.drawImage(source,0,0,source.width,source.height,x,y,drawWidth,drawHeight);
    return {canvas:framed,name:chosen.name};
  }
  // Capture the actual preview only once. Moving attachments are composited on
  // top of that snapshot using the same media grid geometry as the live editor.
  let exportController=null,exportLocked=false,lastExportFormat=null;
  const availableFormats=()=>{
    const formats=[{id:'gif',label:'Animated GIF',mime:'image/gif',ext:'gif',max:15}];
    if(typeof MediaRecorder==='undefined'||typeof HTMLCanvasElement.prototype.captureStream!=='function')return formats;
    const support=(mime)=>{try{return MediaRecorder.isTypeSupported(mime)}catch{return false}};
    for(const [id,label,variants] of [
      ['mp4','MP4 video',['video/mp4','video/mp4;codecs=avc1.640028,mp4a.40.2']],
      ['webm','WebM video',['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm']]
    ]){const mime=variants.find(support);if(mime)formats.push({id,label,mime,ext:id,max:300})}
    return formats;
  };
  function visibleAnimated(){return [...photos.outer,...(isQuote?photos.inner:[])].filter(item=>item.kind==='gif'||item.kind==='video')}
  function selectedFormat(){
    const moving=visibleAnimated(),formats=availableFormats();
    if(moving.some(m=>m.kind==='video'))return formats.find(f=>f.id==='mp4')||formats.find(f=>f.id==='webm')||{id:'unavailable',label:'Video export unavailable'};
    if(moving.some(m=>m.kind==='gif'))return formats[0];
    return {id:'png',label:'PNG image',mime:'image/png',ext:'png'};
  }
  function updateAnimationTools(){
    if(!$('downloadBtn'))return;
    const f=selectedFormat(),loading=mediaBusy.outer||mediaBusy.inner,button=$('downloadBtn');
    if(lastExportFormat!==null&&lastExportFormat!==f.id&&!exportLocked)$('animationStatus').textContent='';
    lastExportFormat=f.id;button.dataset.format=f.id;
    button.disabled=exportLocked||loading||f.id==='unavailable';
    $('downloadLabel').textContent=exportLocked?'Exporting…':loading?'Loading media…':f.id==='unavailable'?'Video export unavailable':'Download '+f.id.toUpperCase();
    $('animationHelp').textContent=f.id==='png'?'Photo and text posts download as PNG.':
      f.id==='gif'?'Detected animated media. The full post downloads as a looping GIF (up to 15 seconds).':
      f.id==='unavailable'?'This browser cannot record video. Open the project in a browser with MP4 or WebM recording support.':
      'Detected video. The full post downloads as '+f.id.toUpperCase()+' with source audio when supported (up to 5 minutes). Keep this tab open while recording.';
  }
  function abortCheck(signal){if(signal?.aborted)throw new DOMException('Export cancelled','AbortError')}
  function animationStatus(text,progress){
    $('animationStatus').textContent=text;
    if(progress!==undefined)$('animationProgress').value=Math.max(0,Math.min(1,progress));
  }
  function lockExport(locked,animated=false){
    exportLocked=locked;$('resetBtn').disabled=locked;updateAnimationTools();
    document.querySelector('#workspace .editor').inert=locked;
    $('modebuttons').inert=locked;document.querySelector('aside').inert=locked;
    $('animationCancel').classList.toggle('hide',!locked||!animated);
    $('animationProgress').classList.toggle('hide',!locked||!animated);
    if(locked&&animated)$('animationProgress').value=0;
  }
  function downloadBlob(blob,name){
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  function rectCopy(r,origin){return {x:r.left-origin.left,y:r.top-origin.top,w:r.width,h:r.height}}
  async function capturePost(animated=false,signal){
    const capture=$('socialOuter'),bg=getComputedStyle(capture).backgroundColor;
    if(document.fonts)await document.fonts.ready;
    abortCheck(signal);
    const nodes=Array.from(capture.querySelectorAll('.media-grid .media-item > img,.media-grid .media-item > video')).filter(el=>el.getBoundingClientRect().width>0);
    await Promise.all(nodes.map(el=>el.tagName==='VIDEO'?mediaReady(el):el.decode()));
    abortCheck(signal);const origin=capture.getBoundingClientRect();
    // html2canvas cannot reliably reproduce video elements or object-fit.
    // Replace media with rasterized frames in the clone, leaving the live view untouched.
    const media=nodes.map(el=>{
      const item=el.parentElement,grid=item.parentElement,idx=Array.from(grid.children).indexOf(item),rect=el.getBoundingClientRect(),style=getComputedStyle(el),gridStyle=getComputedStyle(grid);
      const photo=photos[grid.id==='outerMediaPreview'?'outer':'inner'][idx];
      const dynamic=animated&&(photo?.kind==='video'||photo?.kind==='gif');
      const c=document.createElement('canvas'),scale=Math.min(2,4096/Math.max(rect.width,rect.height));
      c.width=Math.max(1,Math.round(rect.width*scale));c.height=Math.max(1,Math.round(rect.height*scale));
      const g=c.getContext('2d');g.scale(c.width/rect.width,c.height/rect.height);
      const backdrop=getComputedStyle(item).backgroundColor;
      g.fillStyle=backdrop;g.fillRect(0,0,rect.width,rect.height);
      if(!dynamic)(style.objectFit==='cover'?drawCover:drawContain)(g,el,0,0,rect.width,rect.height);
      const border=parseFloat(gridStyle.borderLeftWidth)||0;
      const gr=rectCopy(grid.getBoundingClientRect(),origin);
      return {id:grid.id,index:idx,photo,dynamic,src:c.toDataURL('image/png'),rect:rectCopy(rect,origin),grid:{x:gr.x+border,y:gr.y+border,w:gr.w-2*border,h:gr.h-2*border,r:Math.max(0,(parseFloat(gridStyle.borderTopLeftRadius)||0)-border)},cover:style.objectFit==='cover',backdrop};
    });
    const svgs=Array.from(capture.querySelectorAll('svg')).map(svg=>({
      width:svg.getBoundingClientRect().width,height:svg.getBoundingClientRect().height,
      paths:Array.from(svg.querySelectorAll('path')).map(p=>{const st=getComputedStyle(p);return {fill:st.fill,stroke:st.stroke,strokeWidth:st.strokeWidth,strokeLinecap:st.strokeLinecap,strokeLinejoin:st.strokeLinejoin}})
    }));
    const source=await html2canvas(capture,{
      backgroundColor:bg,scale:2,logging:false,allowTaint:false,useCORS:false,windowWidth:window.innerWidth,windowHeight:window.innerHeight,
      onclone:async doc=>{
        const clone=doc.getElementById('socialOuter');clone.style.borderColor='transparent';
        Array.from(clone.querySelectorAll('svg')).forEach((svg,i)=>{const item=svgs[i];if(!item||!item.width||!item.height)return;
          svg.setAttribute('width',item.width);svg.setAttribute('height',item.height);
          Array.from(svg.querySelectorAll('path')).forEach((p,j)=>{const st=item.paths[j];if(st)for(const [key,value] of Object.entries(st))p.style[key]=value;});
        });
        await Promise.all(media.map(async m=>{
          const cell=doc.getElementById(m.id)?.children[m.index],old=cell?.querySelector('img,video,canvas');if(!old)return;
          const im=doc.createElement('img');im.style.cssText='display:block;object-fit:fill;max-height:none;max-width:none;margin:0';
          im.style.width=m.rect.w+'px';im.style.height=m.rect.h+'px';im.src=m.src;old.replaceWith(im);await im.decode();
        }));
      }
    });
    abortCheck(signal);
    return {source,bg,media:media.filter(m=>m.dynamic),origin:{width:origin.width,height:origin.height}};
  }
  function roundedPath(ctx,x,y,w,h,r){
    r=Math.max(0,Math.min(r,w/2,h/2));ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();
  }
  function animatedCanvas(snapshot,format){
    const {source,bg,origin}=snapshot,shape=chooseExportShape(source),limit=format.id==='gif'?1080:1920;
    const shrink=Math.min(1,limit/Math.max(shape.width,shape.height));
    // Video codecs generally require even dimensions.
    const width=Math.max(2,Math.floor(shape.width*shrink/2)*2),height=Math.max(2,Math.floor(shape.height*shrink/2)*2);
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:format.id==='gif'}),margin=(shape.name==='landscape'?34:40)*shrink,scale=Math.min((width-margin*2)/source.width,(height-margin*2)/source.height);
    const drawWidth=source.width*scale,drawHeight=source.height*scale,x=(width-drawWidth)/2,y=(height-drawHeight)/2,sx=drawWidth/origin.width,sy=drawHeight/origin.height;
    function draw(attachments,ms){
      ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);ctx.drawImage(source,x,y,drawWidth,drawHeight);
      ctx.save();ctx.translate(x,y);ctx.scale(sx,sy);
      for(const m of attachments){
        const {rect,grid,cover,backdrop}=m;const frame=m.getFrame(ms);if(!frame)continue;
        ctx.save();roundedPath(ctx,grid.x,grid.y,grid.w,grid.h,grid.r);ctx.clip();ctx.beginPath();ctx.rect(rect.x,rect.y,rect.w,rect.h);ctx.clip();
        ctx.fillStyle=backdrop;ctx.fillRect(rect.x,rect.y,rect.w,rect.h);
        (cover?drawCover:drawContain)(ctx,frame,rect.x,rect.y,rect.w,rect.h);
        ctx.restore();
      }ctx.restore();
    }
    return {canvas,ctx,draw,shape:shape.name};
  }
  function seekVideo(video,time,signal){
    abortCheck(signal);
    const target=Math.max(0,Math.min(time,Math.max(0,video.duration-.04)));
    if(Math.abs(video.currentTime-target)<.005&&video.readyState>=2)return Promise.resolve();
    return new Promise((resolve,reject)=>{
      const finish=err=>{clearTimeout(timer);video.removeEventListener('seeked',ready);video.removeEventListener('error',fail);signal?.removeEventListener('abort',abort);err?reject(err):resolve()};
      const ready=()=>finish(),fail=()=>finish(new Error('The browser could not decode a frame from this video.')),abort=()=>finish(new DOMException('Export cancelled','AbortError'));
      const timer=setTimeout(()=>finish(new Error('Video frame seek timed out.')),10000);
      video.addEventListener('seeked',ready,{once:true});video.addEventListener('error',fail,{once:true});signal?.addEventListener('abort',abort,{once:true});
      video.currentTime=target;
    });
  }
  async function nativeAnimation(m,bytes,gif,signal,maxSeconds){
    const type=m.photo.sourceType||m.photo.file.type;
    if(typeof ImageDecoder==='undefined'||!await ImageDecoder.isTypeSupported(type))throw new Error('This browser cannot decode this animation. Try a GIF file or a newer browser.');
    const decoder=new ImageDecoder({data:bytes,type,preferAnimation:true});let current=null,last=-1;
    try{
      await decoder.tracks.ready;abortCheck(signal);
      const count=decoder.tracks.selectedTrack?.frameCount||0;
      if(!count)throw new Error('No animation frames could be decoded.');
      let frameStarts=[],duration=0;
      if(gif&&gif.frames.length===count){frameStarts=gif.frames.map(f=>f.start);duration=gif.duration}
      else{
        for(let i=0;i<count&&duration<maxSeconds*1000;i++){
          abortCheck(signal);const {image}=await decoder.decode({frameIndex:i});
          frameStarts.push(duration);duration+=Math.max(20,Math.round((image.duration||100000)/1000));image.close();
        }
      }
      const entry={...m,frameStarts,seconds:duration/1000,async prepareFrame(ms){
        abortCheck(signal);const time=ms%duration;let lo=0,hi=frameStarts.length-1;
        while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(frameStarts[mid]<=time)lo=mid;else hi=mid-1}
        if(lo!==last){const {image}=await decoder.decode({frameIndex:lo});current?.close();current=image;last=lo}
      },getFrame(){return current},dispose(){current?.close();decoder.close()}};
      await entry.prepareFrame(0);return entry;
    }catch(err){current?.close();decoder.close();throw err}
  }
  async function prepareMoving(snapshot,signal,maxSeconds){
    const attachments=[];
    try{
      for(const m of snapshot.media){
        abortCheck(signal);
        if(m.photo.kind==='gif'){
          const bytes=await m.photo.file.arrayBuffer();abortCheck(signal);let gif=null;
          if((m.photo.sourceType||m.photo.file.type)==='image/gif'){
            try{gif=ThreadStudioGIF.parseGIF(bytes)}catch(err){console.warn('Using browser animation decoder',err)}
          }
          try{attachments.push(await nativeAnimation(m,bytes,gif,signal,maxSeconds));continue}
          catch(err){abortCheck(signal);if(!gif)throw err}
          const player=new ThreadStudioGIF.GIFPlayer(gif),canvas=document.createElement('canvas');canvas.width=gif.width;canvas.height=gif.height;const g=canvas.getContext('2d'),buffer=g.createImageData(gif.width,gif.height);let last=-1;
          attachments.push({...m,seconds:gif.duration/1000,frameStarts:gif.frames.map(f=>f.start),getFrame(ms){const pixels=player.seek(ms);if(player.index!==last){buffer.data.set(pixels);g.putImageData(buffer,0,0);last=player.index;}return canvas},dispose(){canvas.width=canvas.height=1}});
        }else{
          const video=makeVideo(m.photo.url);video.muted=true;
          const entry={...m,video,seconds:m.photo.duration,getFrame(){return video.readyState>=2?video:null},dispose(){disposeVideo(video)}};
          attachments.push(entry);await mediaReady(video);await seekVideo(video,0,signal);
        }
      }
      return attachments;
    }catch(err){attachments.forEach(m=>m.dispose());throw err}
  }
  function pausePreviewVideos(){
    const playing=Array.from($('socialOuter').querySelectorAll('video')).filter(v=>!v.paused&&!v.ended);playing.forEach(v=>v.pause());return ()=>playing.forEach(v=>{if(v.isConnected)v.play().catch(()=>{})});
  }
  async function exportPNG(){
    if($('downloadBtn').disabled)return;if(mediaBusy.outer||mediaBusy.inner){notice('Wait for your media to finish loading.');return}lockExport(true);
    const resume=pausePreviewVideos();
    try{
      notice('Rendering your live preview…');const d=data(),mode=threadMode?'thread':d.quote?'quote':'post';
      const snapshot=await capturePost(false),composed=composeExportCanvas(snapshot.source,snapshot.bg),finished=composed.canvas;
      const blob=await new Promise((resolve,reject)=>finished.toBlob(b=>b?resolve(b):reject(new Error('PNG encoding failed')),'image/png'));
      downloadBlob(blob,'threadstudio-'+mode+'-'+composed.name+'-'+Date.now()+'.png');
      notice('PNG downloaded at '+finished.width+' × '+finished.height+' from your live preview.');
    }catch(err){console.error(err);notice('Could not export this image: '+(err.message||'Unknown rendering error'))}
    finally{resume();lockExport(false)}
  }
  function makeGifSchedule(attachments,seconds){
    const total=Math.max(20,Math.round(seconds*100)*10),boundaries=new Set([0,total]);
    for(const a of attachments){
      const period=Math.max(20,a.seconds*1000),starts=a.frameStarts||[0];
      for(let cycle=0;cycle<total;cycle+=period){
        for(const start of starts){
          const t=Math.round((cycle+start)/10)*10;
          if(t>0&&t<total)boundaries.add(t);
        }
      }
    }
    const sorted=[...boundaries].sort((a,b)=>a-b),frames=[0];
    for(const t of sorted.slice(1,-1))if(t-frames.at(-1)>=20&&total-t>=20)frames.push(t);
    frames.push(total);
    return frames.slice(0,-1).map((ms,i)=>({ms,delay:frames[i+1]-ms}));
  }
  async function encodeGIF(composition,attachments,seconds,signal){
    const {canvas,ctx,draw}=composition,encoder=new ThreadStudioGIF.GIFEncoder(canvas.width,canvas.height),schedule=makeGifSchedule(attachments,seconds);
    for(let i=0;i<schedule.length;i++){
      abortCheck(signal);const {ms,delay}=schedule[i];
      await Promise.all(attachments.map(a=>a.prepareFrame?.(ms)));
      draw(attachments,ms);encoder.addFrame(ctx.getImageData(0,0,canvas.width,canvas.height).data,delay);
      animationStatus('Encoding GIF frame '+(i+1)+' of '+schedule.length,(i+1)/schedule.length);
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    abortCheck(signal);return encoder.finish();
  }
  async function recordVideo(composition,attachments,seconds,format,signal,audioContext){
    const {canvas,draw}=composition,stream=canvas.captureStream(30),videoSources=attachments.filter(m=>m.video);let recorder,dest,connections=[],audioAvailable=false;
    const dispose=()=>{connections.forEach(n=>{try{n.disconnect()}catch{}});stream.getTracks().forEach(t=>t.stop());dest?.stream.getTracks().forEach(t=>t.stop());videoSources.forEach(m=>m.video.pause())};
    try{
      if(videoSources.length&&audioContext&&audioContext.state==='running'){
        try{
          dest=audioContext.createMediaStreamDestination();
          for(const item of videoSources){
            const node=audioContext.createMediaElementSource(item.video);node.connect(dest);connections.push(node);item.video.muted=false;
          }
          dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t));audioAvailable=true;
        }catch(err){connections.forEach(n=>{try{n.disconnect()}catch{}});videoSources.forEach(m=>m.video.muted=true);console.warn('Audio recording unavailable',err)}
      }
      if(videoSources.length&&!audioAvailable)animationStatus('Recording video without sound: audio capture is unavailable in this browser.',0);
      await Promise.all(attachments.map(a=>a.prepareFrame?.(0)));draw(attachments,0);abortCheck(signal);
      const options={mimeType:format.mime,videoBitsPerSecond:5000000,audioBitsPerSecond:128000};
      try{recorder=new MediaRecorder(stream,options)}catch(err){
        const fallback=availableFormats().find(f=>f.id==='webm');
        if(format.id!=='mp4'||!fallback)throw err;
        options.mimeType=fallback.mime;recorder=new MediaRecorder(stream,options);
      }
      const chunks=[],outcome=new Promise((resolve,reject)=>{
        recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
        recorder.onerror=e=>reject(e.error||new Error('Video encoder failed'));
        recorder.onstop=()=>{if(!chunks.length)reject(new Error('Video encoder returned no data'));else resolve(new Blob(chunks,{type:recorder.mimeType||options.mimeType}))};
      });
      // Attach a rejection handler immediately, even while frames are being rendered.
      outcome.catch(()=>{});
      recorder.start(1000);
      await Promise.all(videoSources.map(item=>item.video.play()));
      const start=performance.now();
      await new Promise((resolve,reject)=>{
        async function frame(now){
          if(signal.aborted){reject(new DOMException('Export cancelled','AbortError'));return}
          if(document.visibilityState==='hidden'){reject(new Error('Keep this tab visible while recording video.'));return}
          if(recorder.state==='inactive'){reject(new Error('Video recorder stopped unexpectedly'));return}
          const elapsed=Math.min(seconds,(now-start)/1000);
          try{await Promise.all(attachments.map(a=>a.prepareFrame?.(elapsed*1000)));abortCheck(signal);draw(attachments,elapsed*1000);animationStatus('Recording '+elapsed.toFixed(1)+' / '+seconds.toFixed(1)+' seconds'+(videoSources.length&&!audioAvailable?' (silent)':''),elapsed/seconds)}
          catch(err){reject(err);return}
          if(elapsed>=seconds)resolve();else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
      recorder.stop();const blob=await outcome;abortCheck(signal);return {blob,audioAvailable};
    }finally{
      if(recorder&&recorder.state!=='inactive')try{recorder.stop()}catch{}
      dispose();
    }
  }
  async function exportAnimation(format){
    if(exportController||exportLocked||$('downloadBtn').disabled||!visibleAnimated().length)return;
    if(mediaBusy.outer||mediaBusy.inner){animationStatus('Wait for your media to finish loading.');return}
    const controller=new AbortController(),{signal}=controller;exportController=controller;
    const resume=pausePreviewVideos();lockExport(true,true);animationStatus('Preparing the full post…',0);
    let attachments=[],audioContext=null;
    try{
      // Resume AudioContext during the click event, before asynchronous rendering.
      if(format.id!=='gif'&&visibleAnimated().some(m=>m.kind==='video')){
        const Context=window.AudioContext||window.webkitAudioContext;
        if(Context)try{audioContext=new Context();await audioContext.resume()}catch(err){console.warn('Audio context unavailable',err)}
      }
      const snapshot=await capturePost(true,signal);
      if(!snapshot.media.length)throw new Error('Add an animated GIF or video first.');
      attachments=await prepareMoving(snapshot,signal,format.max);abortCheck(signal);
      const longest=Math.max(...attachments.map(a=>a.seconds));
      const seconds=Math.max(format.id==='gif'?.02:.1,Math.min(longest,format.max)),composition=animatedCanvas(snapshot,format);
      animationStatus('Exporting '+seconds.toFixed(1)+' seconds'+(longest>format.max?' (format length limit)':''),0);
      let blob,audioAvailable=true;
      if(format.id==='gif')blob=await encodeGIF(composition,attachments,seconds,signal);
      else{const result=await recordVideo(composition,attachments,seconds,format,signal,audioContext);blob=result.blob;audioAvailable=result.audioAvailable||!attachments.some(m=>m.video)}
      abortCheck(signal);const mode=threadMode?'thread':isQuote?'quote':'post';
      // Use the actual recorded container, never rename WebM bytes to MP4.
      const ext=format.id==='gif'?'gif':blob.type.toLowerCase().startsWith('video/mp4')?'mp4':blob.type.toLowerCase().startsWith('video/webm')?'webm':null;
      if(!ext)throw new Error('The browser returned an unsupported video container.');
      downloadBlob(blob,'threadstudio-'+mode+'-'+Date.now()+'.'+ext);
      animationStatus(ext.toUpperCase()+' downloaded • '+composition.canvas.width+' × '+composition.canvas.height+' • '+seconds.toFixed(1)+'s'+(!audioAvailable?' • silent (browser audio unavailable)':'')+(longest>format.max?' • length limited to '+format.max+'s':''),1);
    }catch(err){if(err.name==='AbortError')animationStatus('Export cancelled.',0);else{console.error(err);animationStatus('Could not export: '+(err.message||'Unknown error'),0)}}
    finally{attachments.forEach(m=>m.dispose());if(audioContext)audioContext.close().catch(()=>{});resume();exportController=null;lockExport(false)}
  }
  $('downloadBtn').onclick=()=>{
    const format=selectedFormat();
    if(format.id==='png')return exportPNG();
    if(format.id!=='unavailable')return exportAnimation(format);
  };
  $('animationCancel').onclick=()=>exportController?.abort();
  // Start on quote posts to showcase the requested feature.
  setMode(true);render();genRender();drawReplyEditors();
})();
