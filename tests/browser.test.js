const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),{spawnSync}=require('node:child_process');
const {chromium}=require('playwright');
require('../media-codecs.js');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'threadstudio-browser-')),root=path.resolve(__dirname,'..');
function command(program,args){const r=spawnSync(program,args,{encoding:'utf8'});if(r.status!==0)throw Error(program+' failed: '+r.stderr);return r.stdout}
function ffprobe(file){return JSON.parse(command('ffprobe',['-v','error','-show_streams','-show_format','-of','json',file]))}
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+(new URL(req.url,'http://localhost').pathname==='/'?'/index.html':new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(file))});
(async()=>{
  const gif=new global.ThreadStudioGIF.GIFEncoder(120,90);
  for(const rgb of [[255,30,40],[20,180,240],[255,30,40],[20,180,240]]){const rgba=new Uint8Array(120*90*4);for(let i=0;i<rgba.length;i+=4)rgba.set([...rgb,255],i);gif.addFrame(rgba,50)}
  const gifFile=path.join(tmp,'test.gif');fs.writeFileSync(gifFile,Buffer.from(await gif.finish().arrayBuffer()));
  const clip=path.join(tmp,'test.webm');
  command('ffmpeg',['-y','-v','error','-f','lavfi','-i','testsrc2=size=320x180:rate=20','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','1.2','-c:v','libvpx-vp9','-c:a','libopus','-pix_fmt','yuv420p',clip]);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']});
  const page=await browser.newPage({viewport:{width:1400,height:1100},acceptDownloads:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
    await page.goto('http://127.0.0.1:'+server.address().port);
    await page.locator('#regularBtn').click();
    const button=page.locator('#downloadBtn');
    async function waitFormat(format){await page.waitForFunction(f=>document.querySelector('#downloadBtn').dataset.format===f&&!document.querySelector('#downloadBtn').disabled,format)}
    async function download(ext,name){const [d]=await Promise.all([page.waitForEvent('download',{timeout:120000}),button.click()]);assert.ok(d.suggestedFilename().endsWith('.'+ext),d.suggestedFilename());const file=path.join(tmp,name+'.'+ext);await d.saveAs(file);return file}
    await waitFormat('png');assert.equal(await button.innerText(),'Download PNG');
    const png=await download('png','still');assert.ok(fs.statSync(png).size>1000);
    await page.locator('#outerMediaInput').setInputFiles({name:'mislabel.png',mimeType:'image/png',buffer:fs.readFileSync(gifFile)});
    await page.locator('#outerMediaPreview img').waitFor();await waitFormat('gif');
    assert.equal(await button.innerText(),'Download GIF');
    assert.equal(await page.locator('#animationFormat,#animationDownload').count(),0);
    const moving=await download('gif','post');
    const gifInfo=ffprobe(moving);assert.equal(gifInfo.streams[0].codec_name,'gif');assert.ok(Number(gifInfo.streams[0].width)>320);
    const frames=command('ffmpeg',['-v','error','-i',moving,'-f','framemd5','-']).split('\n').filter(s=>s&&!s.startsWith('#')).map(s=>s.split(',').at(-1).trim());
    assert.ok(new Set(frames).size>1,'GIF post must contain changing frames even when alternating every 50ms');
    assert.ok(Math.abs(Number(gifInfo.format.duration)-.2)<.08,'GIF frame timing should be preserved');
    await page.locator('#outerMediaThumbs .photo-remove').click();await waitFormat('png');
    await page.locator('#quoteBtn').click();await page.locator('#innerMediaInput').setInputFiles(gifFile);await waitFormat('gif');
    await page.locator('#regularBtn').click();await waitFormat('png');
    await page.locator('#quoteBtn').click();await waitFormat('gif');
    await page.locator('#outerMediaInput').setInputFiles(clip);
    const video=page.locator('#outerMediaPreview video');await video.waitFor();
    await page.waitForFunction(()=>document.querySelector('#outerMediaPreview video')?.readyState>=2&&!document.querySelector('#downloadBtn').disabled);
    assert.equal(await video.evaluate(el=>el.controls),true);
    const format=await button.getAttribute('data-format');
    assert.ok(['mp4','webm'].includes(format),'Video must override GIF automatically');
    const supportsMP4=await page.evaluate(()=>MediaRecorder.isTypeSupported('video/mp4')||MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.640028,mp4a.40.2'));
    if(supportsMP4)assert.equal(format,'mp4');
    const movie=await download(format,'post');
    const movieInfo=ffprobe(movie);const v=movieInfo.streams.find(s=>s.codec_type==='video');assert.ok(v&&Number(v.width)>320&&Number(v.height)>180);
    assert.ok(Number(movieInfo.format.duration)>0.3||Number(v.duration)>0.3||fs.statSync(movie).size>5000);
    assert.ok(movieInfo.streams.some(s=>s.codec_type==='audio'),'The source video audio track should be present');
    const volume=spawnSync('ffmpeg',['-v','info','-i',movie,'-vn','-af','volumedetect','-f','null','-'],{encoding:'utf8'});
    const maxVolume=Number(volume.stderr.match(/max_volume:\s*(-?[\d.]+) dB/)?.[1]);
    assert.ok(Number.isFinite(maxVolume)&&maxVolume>-50,'Exported video should contain audible source audio');
    const clipFrames=command('ffmpeg',['-v','error','-i',movie,'-an','-f','framemd5','-']).split('\n').filter(s=>s&&!s.startsWith('#')).map(s=>s.split(',').at(-1).trim());
    assert.ok(new Set(clipFrames).size>2,'Video should have changing frames');
    // Force a browser that only supports WebM to exercise automatic fallback.
    if(format==='mp4'){
      await page.evaluate(()=>{const original=MediaRecorder.isTypeSupported.bind(MediaRecorder);MediaRecorder.isTypeSupported=m=>!m.startsWith('video/mp4')&&original(m)});
      await page.locator('#outerText').fill('Testing WebM fallback');await waitFormat('webm');
      const webm=await download('webm','fallback');assert.ok(ffprobe(webm).format.format_name.includes('webm'));
    }
    await page.locator('#saveProject').click();await page.waitForFunction(()=>document.querySelector('#saveStatus').textContent.includes('Saved'));
    await page.locator('#navProjects').click();await page.getByRole('button',{name:'Open',exact:true}).first().click();
    await page.locator('#outerMediaPreview video').waitFor();await page.locator('#innerMediaPreview img').waitFor();
    await page.setViewportSize({width:390,height:844});
    assert.ok(await button.isVisible());
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'Mobile layout must not overflow horizontally');
    assert.deepEqual(errors,[]);console.log('Browser tests passed: automatic PNG, correctly timed GIF, mislabeled GIF, source audio, real '+format.toUpperCase()+' video export, quote media, saved project restore, mobile layout.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{server.close();fs.rmSync(tmp,{recursive:true,force:true})});
