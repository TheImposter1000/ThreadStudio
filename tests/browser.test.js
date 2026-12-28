const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),{spawnSync}=require('node:child_process');
const {chromium}=require('playwright');
require('../media-codecs.js');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'threadstudio-browser-')),root=path.resolve(__dirname,'..');
function command(program,args){const r=spawnSync(program,args,{encoding:'utf8'});if(r.status!==0)throw Error(program+' failed: '+r.stderr);return r.stdout}
function ffprobe(file){return JSON.parse(command('ffprobe',['-v','error','-show_streams','-show_format','-of','json',file]))}
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+(req.url==='/'?'/index.html':req.url));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(file))});
(async()=>{
  const gif=new global.ThreadStudioGIF.GIFEncoder(120,90);
  for(const rgb of [[255,30,40],[20,180,240],[30,210,50]]){const rgba=new Uint8Array(120*90*4);for(let i=0;i<rgba.length;i+=4)rgba.set([...rgb,255],i);gif.addFrame(rgba,200)}
  const gifFile=path.join(tmp,'test.gif');fs.writeFileSync(gifFile,Buffer.from(await gif.finish().arrayBuffer()));
  const clip=path.join(tmp,'test.webm');
  command('ffmpeg',['-y','-v','error','-f','lavfi','-i','testsrc2=size=320x180:rate=20','-t','1.2','-c:v','libvpx-vp9','-pix_fmt','yuv420p',clip]);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']});
  const page=await browser.newPage({viewport:{width:1400,height:1100},acceptDownloads:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
    await page.goto('http://127.0.0.1:'+server.address().port);
    await page.locator('#regularBtn').click();
    await page.locator('#outerMediaInput').setInputFiles(gifFile);
    await page.locator('#outerMediaPreview img').waitFor();
    assert.equal(await page.locator('#animationTools').isVisible(),true);
    async function download(button,file){const [d]=await Promise.all([page.waitForEvent('download',{timeout:120000}),page.locator(button).click()]);await d.saveAs(file);return file}
    const png=await download('#downloadBtn',path.join(tmp,'still.png'));assert.ok(fs.statSync(png).size>1000);
    await page.locator('#animationFormat').selectOption('gif');await page.locator('#animationDuration').fill('0.4');
    const moving=await download('#animationDownload',path.join(tmp,'post.gif'));
    const gifInfo=ffprobe(moving);assert.equal(gifInfo.streams[0].codec_name,'gif');assert.ok(Number(gifInfo.streams[0].width)>320);
    const frames=command('ffmpeg',['-v','error','-i',moving,'-f','framemd5','-']).split('\n').filter(s=>s&&!s.startsWith('#')).map(s=>s.split(',').at(-1).trim());
    assert.ok(new Set(frames).size>1,'GIF post must contain changing frames');
    await page.locator('#outerMediaThumbs .photo-remove').click();
    await page.locator('#outerMediaInput').setInputFiles(clip);
    const video=page.locator('#outerMediaPreview video');await video.waitFor();
    await page.waitForFunction(()=>document.querySelector('#outerMediaPreview video')?.readyState>=2);
    assert.equal(await video.evaluate(el=>el.controls),true);
    await page.locator('#animationDuration').fill('0.8');
    const options=await page.locator('#animationFormat option').evaluateAll(nodes=>nodes.map(n=>n.value));
    assert.ok(options.includes('webm')||options.includes('mp4'),'Chromium video export should be supported');
    const format=options.includes('webm')?'webm':'mp4';
    await page.locator('#animationFormat').selectOption(format);
    const movie=await download('#animationDownload',path.join(tmp,'post.'+format));
    const movieInfo=ffprobe(movie);const v=movieInfo.streams.find(s=>s.codec_type==='video');assert.ok(v&&Number(v.width)>320&&Number(v.height)>180);
    assert.ok(Number(movieInfo.format.duration)>0.3||Number(v.duration)>0.3||fs.statSync(movie).size>5000);
    const still=await download('#downloadBtn',path.join(tmp,'video-still.png'));assert.ok(fs.statSync(still).size>1000);
    await page.locator('#quoteBtn').click();await page.locator('#innerMediaInput').setInputFiles(gifFile);await page.locator('#innerMediaPreview img').waitFor();
    await page.locator('#saveProject').click();await page.waitForFunction(()=>document.querySelector('#saveStatus').textContent.includes('Saved'));
    await page.locator('#navProjects').click();await page.getByRole('button',{name:'Open',exact:true}).first().click();
    await page.locator('#outerMediaPreview video').waitFor();await page.locator('#innerMediaPreview img').waitFor();
    await page.setViewportSize({width:390,height:844});
    assert.ok(await page.locator('#animationDownload').isVisible());
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'Mobile layout must not overflow horizontally');
    assert.deepEqual(errors,[]);console.log('Browser tests passed: PNG, animated GIF, real '+format.toUpperCase()+' video export, quote media, saved project restore, mobile layout.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{server.close();fs.rmSync(tmp,{recursive:true,force:true})});
