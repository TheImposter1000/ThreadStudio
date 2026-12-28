const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
require('../media-codecs.js');
const {GIFEncoder,parseGIF,GIFPlayer}=global.ThreadStudioGIF;
(async()=>{
  const w=160,h=120,encoder=new GIFEncoder(w,h);
  for(let frame=0;frame<4;frame++){
    const rgba=new Uint8Array(w*h*4);for(let i=0;i<w*h;i++){rgba[4*i]=(i*29+frame*60)%256;rgba[4*i+1]=(i*37+frame*100)%256;rgba[4*i+2]=(i*11+frame*45)%256;rgba[4*i+3]=255}
    encoder.addFrame(rgba,100+frame*20);
  }
  const bytes=new Uint8Array(await encoder.finish().arrayBuffer());
  const gif=parseGIF(bytes);assert.equal(gif.width,w);assert.equal(gif.height,h);assert.equal(gif.frames.length,4);assert.equal(gif.duration,520);
  const player=new GIFPlayer(gif);const first=player.seek(0).slice(),third=player.seek(230).slice();assert.notDeepEqual(first,third);assert.deepEqual(player.seek(520),first);
  const out=path.join(os.tmpdir(),'threadstudio-codec-test.gif');fs.writeFileSync(out,bytes);console.log('GIF codec round trip passed:',out);
  if(process.argv[2]){const gif2=parseGIF(fs.readFileSync(process.argv[2]));const p=new GIFPlayer(gif2);for(const f of gif2.frames)p.seek(f.start);console.log('External GIF decode passed:',gif2.frames.length)}
})().catch(e=>{console.error(e);process.exitCode=1});
