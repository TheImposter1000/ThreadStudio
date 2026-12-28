/* ThreadStudio's local GIF codec. No network or third-party dependencies. */
(function(root){
  'use strict';
  const MAX_PIXELS=16000000;
  class Reader {
    constructor(bytes){this.b=bytes;this.i=0}
    byte(){if(this.i>=this.b.length)throw Error('Unexpected end of GIF');return this.b[this.i++]}
    word(){return this.byte()|this.byte()<<8}
    take(n){if(n<0||this.i+n>this.b.length)throw Error('Truncated GIF');const a=this.b.subarray(this.i,this.i+n);this.i+=n;return a}
    blocks(){const list=[];let total=0;for(let n=this.byte();n;n=this.byte()){list.push(this.take(n));total+=n}const a=new Uint8Array(total);let p=0;for(const x of list){a.set(x,p);p+=x.length}return a}
  }
  function decodeLZW(data,min,count){
    if(min<2||min>8)throw Error('Invalid GIF LZW code size');
    const clear=1<<min,end=clear+1,pre=new Uint16Array(4096),suffix=new Uint8Array(4096),stack=new Uint8Array(4097),out=new Uint8Array(count);
    let bits=min+1,next=end+1,old=-1,first=0,bit=0,pos=0;
    const code=()=>{if(bit+bits>data.length*8)return -1;const i=bit>>>3,shift=bit&7,v=(data[i]|((data[i+1]||0)<<8)|((data[i+2]||0)<<16))>>>shift;bit+=bits;return v&((1<<bits)-1)};
    for(let n=0;n<clear;n++)suffix[n]=n;
    while(pos<count){
      let c=code();if(c<0||c===end)break;
      if(c===clear){bits=min+1;next=end+1;old=-1;continue}
      if(old<0){if(c>=clear)throw Error('Invalid GIF code');out[pos++]=first=c;old=c;continue}
      const input=c;let top=0;
      if(c===next){stack[top++]=first;c=old}else if(c>next)throw Error('Invalid GIF dictionary reference');
      while(c>=clear){if(c>=next||top>=4096)throw Error('Invalid GIF dictionary');stack[top++]=suffix[c];c=pre[c]}
      first=suffix[c];stack[top++]=first;
      while(top&&pos<count)out[pos++]=stack[--top];
      if(next<4096){pre[next]=old;suffix[next++]=first;if(next===(1<<bits)&&bits<12)bits++}
      old=input;
    }
    if(pos!==count)throw Error('Incomplete GIF frame');return out;
  }
  function parseGIF(bytes){
    const r=new Reader(bytes instanceof Uint8Array?bytes:new Uint8Array(bytes));
    const signature=String.fromCharCode(...r.take(6));
    if(signature!=='GIF87a'&&signature!=='GIF89a')throw Error('Not a valid GIF image');
    const width=r.word(),height=r.word(),packed=r.byte(),bgIndex=r.byte();r.byte();
    if(!width||!height||width*height>MAX_PIXELS)throw Error('GIF dimensions exceed the animation export limit');
    const table=p=>r.take(3*(1<<((p&7)+1)));
    const global=packed&128?table(packed):null,frames=[];
    let gce={delay:100,disposal:0,transparent:-1},duration=0,loop=true;
    while(r.i<r.b.length){
      const kind=r.byte();if(kind===0x3b)break;
      if(kind===0x21){
        const label=r.byte();
        if(label===0xf9){const n=r.byte();if(n!==4)throw Error('Invalid GIF control block');const flags=r.byte(),delay=r.word(),transparent=r.byte();if(r.byte()!==0)throw Error('Invalid GIF extension');gce={delay:delay<2?100:delay*10,disposal:(flags>>>2)&7,transparent:flags&1?transparent:-1}}
        else if(label===0xff){const size=r.byte(),name=String.fromCharCode(...r.take(size)),data=r.blocks();if(name.startsWith('NETSCAPE')&&data.length>=3){loop=(data[1]|data[2]<<8)!==1}}
        else r.blocks();
      }else if(kind===0x2c){
        const x=r.word(),y=r.word(),w=r.word(),h=r.word(),flags=r.byte();
        if(!w||!h||w*h>MAX_PIXELS||x+w>width||y+h>height)throw Error('Invalid GIF frame dimensions');
        const colors=flags&128?table(flags):global;if(!colors)throw Error('GIF is missing a color palette');
        const min=r.byte(),data=r.blocks();
        frames.push({x,y,w,h,interlace:!!(flags&64),colors,min,data,...gce,start:duration});
        duration+=gce.delay;
        gce={delay:100,disposal:0,transparent:-1};
        // Guard against pathological files while retaining the normal 200 MB upload limit.
        if(frames.length>20000)throw Error('GIF contains too many frames for browser animation export');
      }else throw Error('Unsupported GIF block');
    }
    if(!frames.length)throw Error('GIF has no image frames');
    const background=global&&bgIndex*3+2<global.length?[global[bgIndex*3],global[bgIndex*3+1],global[bgIndex*3+2],255]:[0,0,0,0];
    return {width,height,frames,duration,loop,background,bgIndex};
  }
  class GIFPlayer {
    constructor(gif){this.gif=gif;this.pixels=new Uint8ClampedArray(gif.width*gif.height*4);this.index=-1;this.backup=null;this.reset()}
    reset(){this.index=-1;this.backup=null;const g=this.gif,first=g.frames[0];this.pixels.fill(0);if(first.transparent<0&&g.background[3])this.fill(0,0,g.width,g.height,g.background)}
    fill(x,y,w,h,color){const width=this.gif.width,p=this.pixels;for(let row=y;row<y+h;row++)for(let col=x;col<x+w;col++){let i=(row*width+col)*4;p[i]=color[0];p[i+1]=color[1];p[i+2]=color[2];p[i+3]=color[3]}}
    step(){
      const g=this.gif;
      if(this.index>=0){const old=g.frames[this.index];if(old.disposal===2)this.fill(old.x,old.y,old.w,old.h,old.transparent>=0?[0,0,0,0]:g.background);else if(old.disposal===3&&this.backup)this.pixels.set(this.backup)}
      const f=g.frames[++this.index];if(!f)return;
      this.backup=f.disposal===3?this.pixels.slice():null;
      const decoded=decodeLZW(f.data,f.min,f.w*f.h),p=this.pixels,colors=f.colors;
      let n=0;const paint=row=>{for(let col=0;col<f.w;col++){const k=decoded[n++];if(k===f.transparent)continue;const ci=k*3;if(ci+2>=colors.length)throw Error('GIF color index out of range');const i=((f.y+row)*g.width+f.x+col)*4;p[i]=colors[ci];p[i+1]=colors[ci+1];p[i+2]=colors[ci+2];p[i+3]=255}};
      if(f.interlace){for(const [start,skip] of [[0,8],[4,8],[2,4],[1,2]])for(let row=start;row<f.h;row+=skip)paint(row)}
      else for(let row=0;row<f.h;row++)paint(row);
    }
    seek(ms){
      const {duration,frames}=this.gif;let time=((ms%duration)+duration)%duration;
      let low=0,high=frames.length-1;while(low<high){const mid=(low+high+1)>>1;if(frames[mid].start<=time)low=mid;else high=mid-1}
      if(low<this.index)this.reset();
      while(this.index<low)this.step();
      return this.pixels;
    }
  }
  // GIF writer with a local adaptive palette for each frame. Palette quantization
  // uses a 5-bit histogram and weighted median cuts, followed by LZW encoding.
  function quantize(rgba){
    const counts=new Uint32Array(32768),rs=new Uint32Array(32768),gs=new Uint32Array(32768),bs=new Uint32Array(32768);
    for(let p=0;p<rgba.length;p+=4){const r=rgba[p],g=rgba[p+1],b=rgba[p+2],j=(r>>3)<<10|(g>>3)<<5|(b>>3);counts[j]++;rs[j]+=r;gs[j]+=g;bs[j]+=b}
    let cells=[];for(let j=0;j<counts.length;j++)if(counts[j])cells.push({j,n:counts[j],r:rs[j]/counts[j],g:gs[j]/counts[j],b:bs[j]/counts[j]});
    function box(items){let min=[255,255,255],max=[0,0,0],weight=0;for(const c of items){let rgb=[c.r,c.g,c.b];for(let k=0;k<3;k++){min[k]=Math.min(min[k],rgb[k]);max[k]=Math.max(max[k],rgb[k])}weight+=c.n}const spans=max.map((v,i)=>v-min[i]);const axis=spans.indexOf(Math.max(...spans));return {items,weight,axis,score:spans[axis]*Math.sqrt(weight)}}
    let boxes=[box(cells)],axes=['r','g','b'];
    while(boxes.length<256){let best=-1,score=-1;for(let i=0;i<boxes.length;i++){const b=boxes[i];if(b.items.length>1&&b.score>score){score=b.score;best=i}}if(best<0)break;
      const b=boxes[best],axis=axes[b.axis];b.items.sort((a,c)=>a[axis]-c[axis]);let sum=0,cut=0;while(cut<b.items.length-1&&sum<b.weight/2){sum+=b.items[cut++].n}cut=Math.min(b.items.length-1,Math.max(1,cut));boxes.splice(best,1,box(b.items.slice(0,cut)),box(b.items.slice(cut)))}
    const colors=new Uint8Array(768),lookup=new Uint8Array(32768);
    boxes.forEach((b,i)=>{let r=0,g=0,bl=0,n=0;for(const c of b.items){r+=c.r*c.n;g+=c.g*c.n;bl+=c.b*c.n;n+=c.n}colors.set([Math.round(r/n),Math.round(g/n),Math.round(bl/n)],i*3)});
    for(const c of cells){let best=0,dmin=Infinity;for(let i=0;i<boxes.length;i++){let k=i*3,d=(c.r-colors[k])**2+(c.g-colors[k+1])**2+(c.b-colors[k+2])**2;if(d<dmin){dmin=d;best=i}}lookup[c.j]=best}
    const indices=new Uint8Array(rgba.length/4);for(let p=0,i=0;p<rgba.length;p+=4,i++)indices[i]=lookup[(rgba[p]>>3)<<10|(rgba[p+1]>>3)<<5|(rgba[p+2]>>3)];
    return {colors,indices};
  }
  function encodeLZW(indices){
    const clear=256,end=257,dict=new Map(),out=[];let bits=9,next=258,acc=0,used=0;
    function put(c){acc|=c<<used;used+=bits;while(used>=8){out.push(acc&255);acc>>>=8;used-=8}}
    function reset(){dict.clear();bits=9;next=258}
    put(clear);let prefix=indices[0];
    for(let i=1;i<indices.length;i++){let suffix=indices[i],key=prefix*256+suffix,found=dict.get(key);if(found!==undefined){prefix=found;continue}
      put(prefix);
      if(next<4096){dict.set(key,next++);if(next>(1<<bits)&&bits<12)bits++}
      else {put(clear);reset()}
      prefix=suffix;
    }
    put(prefix);
    // Decoder grows its code width after reading the last data code.
    if(next===(1<<bits)&&bits<12)bits++;
    put(end);if(used)out.push(acc&255);return Uint8Array.from(out);
  }
  class GIFEncoder {
    constructor(width,height){if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>65535||height>65535)throw Error('Invalid GIF dimensions');this.width=width;this.height=height;this.parts=[];this.frames=0;this.push([...Array.from('GIF89a',x=>x.charCodeAt(0)),...this.word(width),...this.word(height),0x70,0,0]);this.push([0x21,0xff,11,...Array.from('NETSCAPE2.0',x=>x.charCodeAt(0)),3,1,0,0,0])}
    word(v){return [v&255,(v>>>8)&255]}
    push(bytes){this.parts.push(bytes instanceof Uint8Array?bytes:Uint8Array.from(bytes))}
    addFrame(rgba,delayMs){if(rgba.length!==this.width*this.height*4)throw Error('Invalid GIF frame');const {colors,indices}=quantize(rgba),delay=Math.max(2,Math.min(65535,Math.round(delayMs/10)));
      this.push([0x21,0xf9,4,0x04,...this.word(delay),0,0,0x2c,0,0,0,0,...this.word(this.width),...this.word(this.height),0x87]);this.push(colors);this.push([8]);const coded=encodeLZW(indices);for(let i=0;i<coded.length;i+=255){const b=coded.subarray(i,i+255);this.push([b.length]);this.push(b)}this.push([0]);this.frames++}
    finish(){if(!this.frames)throw Error('No GIF frames were rendered');return new Blob([...this.parts,Uint8Array.of(0x3b)],{type:'image/gif'})}
  }
  root.ThreadStudioGIF={parseGIF, GIFPlayer, GIFEncoder,decodeLZW,encodeLZW};
})(typeof globalThis!=='undefined'?globalThis:window);
