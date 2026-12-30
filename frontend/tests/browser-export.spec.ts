import {execFile} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {mkdir, readdir, copyFile, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {promisify} from 'node:util';
import {expect, test, type Page} from '@playwright/test';
import {defaultStyle, editorSchema, templates} from '../../shared/editor';
import {renderArguments, writeCaptionRenderFiles} from '../../worker/src/media';
import {BufferSource, Input, OGG} from 'mediabunny';
import {fixtureProjectId, openAccountPreview} from './account-preview-fixture';

const ffmpeg=process.env.TEST_FFMPEG_PATH;
const ffprobe=process.env.TEST_FFPROBE_PATH;
const source=resolve('public/mr-finance-demo.mp4');
const demoCaptions=editorSchema.shape.captions.parse(JSON.parse(readFileSync(new URL('../app/preview/demo-captions.json',import.meta.url),'utf8')));
const execute=promisify(execFile);
const media=(binary:string,args:string[],cwd?:string)=>execute(binary,args,{cwd,encoding:'buffer',maxBuffer:24*1024*1024}).then(r=>r.stdout);
const ff=(args:string[],cwd?:string)=>media(ffmpeg!,['-hide_banner','-loglevel','error','-y',...args],cwd);
const fps=30;
const account={mediaLimits:{tier:'web-studio',clipSeconds:900}};

test.skip(process.env.TEST_BROWSER_EXPORT!=='1' || !ffmpeg || !ffprobe,'Requires the opt-in local dev server, Edge and FFmpeg tools.');

async function fixture(directory:string,seconds:30|60|150,marks:number[]){
  const longer=seconds!==30;
  const offset=longer?.18:0;
  const pulses=(shift:number)=>marks.map(t=>`between(t,${t-shift},${t-shift+.12})`).join('+');
  const raw=join(directory,longer?'unrotated.mp4':'source.mp4');
  await ff(['-stream_loop','-1','-i',source,'-f','lavfi','-i',`aevalsrc='0.65*sin(2*PI*3700*t)*(${pulses(offset)})':s=48000`,
    '-filter_complex',`[0:v]scale=480:854,setsar=1,drawbox=x=0:y=0:w=80:h=80:color=magenta:t=fill:enable='${pulses(0)}'${longer?",select='not(eq(mod(n,7),3))',transpose=clock":''}[v];`+
    `[0:a]volume='if(lt(t,0.65),0,.30)':eval=frame[a];[a][1:a]amix=normalize=0,asetpts=PTS+${offset}/TB[out]`,
    '-map','[v]','-map','[out]','-t',String(longer?seconds-.02:seconds),'-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p','-fps_mode','vfr',
    '-c:a','aac','-b:a','192k',raw]);
  if(!longer) return raw;
  const rotated=join(directory,'source.mp4');
  await ff(['-display_rotation','90','-i',raw,'-map','0','-c','copy',rotated]);
  return rotated;
}

async function inspect(file:string,marks:number[]){
  const probe=async(args:string[])=>JSON.parse((await media(ffprobe!,['-v','error',...args,'-of','json',file])).toString());
  const [info,frames,pixels,pcm]=await Promise.all([
    probe(['-show_streams']),probe(['-select_streams','v','-show_frames','-show_entries','frame=best_effort_timestamp_time']),
    ff(['-i',file,'-an','-vf','crop=12:12:12:12,scale=1:1,format=rgb24','-fps_mode','passthrough','-f','rawvideo','pipe:1']),
    ff(['-i',file,'-vn','-af','aresample=48000:async=1:first_pts=0,bandpass=f=3700:width_type=h:w=200',
      '-ac','1','-ar','48000','-f','s16le','pipe:1']),
  ]);
  expect(info.streams.map((track:{codec_name:string})=>track.codec_name)).toEqual(['h264','aac']);
  expect(pixels.length/3).toBe(frames.frames.length);
  const videoTimes=frames.frames.flatMap((frame:{best_effort_timestamp_time:string},i:number)=>
    pixels[i*3]>180 && pixels[i*3+1]<55 && pixels[i*3+2]>160?[Number(frame.best_effort_timestamp_time)]:[]);
  const timing=marks.map(mark=>{
    const video=videoTimes.find((time:number)=>Math.abs(time-mark)<.1);
    let audio:number|undefined;
    for(let sample=Math.floor((mark-.08)*48000);sample<Math.floor((mark+.12)*48000);sample+=48){
      let power=0;
      for(let i=sample;i<sample+48;i++) power+=(pcm.readInt16LE(i*2)/32768)**2;
      if(power/48>.02){audio=sample/48000;break;}
    }
    expect(video,`visual marker at ${mark}`).toBeDefined();
    expect(audio,`audio marker at ${mark}`).toBeDefined();
    return {video:video!,audio:audio!,skewMs:Math.round((audio!-video!)*1000)};
  });
  return {tracks:info.streams.map((track:{start_time:string;duration:string;width?:number;height?:number;avg_frame_rate:string})=>
    ({start:Number(track.start_time),duration:Number(track.duration),width:track.width,height:track.height,fps:track.avg_frame_rate})),timing};
}

async function exportControls(page:Page,resolution='720',fps='30',quality='standard'){
  await page.getByRole('button',{name:'Export',exact:true}).click();
  const panel=page.getByRole('region',{name:'Export video'});
  const resolutionLabel=resolution==='original'?/^Match source/:resolution==='4k'?'4K':resolution+'p';
  const fpsLabel=fps==='source'?/^Match source/:fps+' fps';
  for(const [label,option] of [
    ['Resolution',resolutionLabel],['Frame rate',fpsLabel],['Quality',quality[0].toUpperCase()+quality.slice(1)],
  ] as const){
    await panel.getByRole('button',{name:label,exact:true}).click();
    await page.locator('.editor-select-options').getByRole('button',{name:option,exact:true}).click();
  }
  return page.getByRole('button',{name:'Download captioned MP4'});
}

async function expectSpeechUpload(page:Page,seconds:number,fixtureCaptions=demoCaptions.slice(0,1)){
  let uploaded=false;
  await page.route(`**/api/tab/*/projects/${fixtureProjectId}/local-transcribe?*`,async route=>{
    expect(route.request().headers()['content-type']).toBe('audio/ogg');
    const payload=route.request().postDataBuffer();
    expect(payload).toBeTruthy();
    using speech=new Input({source:new BufferSource(payload!),formats:[OGG]});
    expect(await (await speech.getPrimaryAudioTrack())?.getCodec()).toBe('opus');
    expect(await speech.computeDuration()).toBeCloseTo(seconds,1);
    expect(payload!.byteLength).toBeLessThan(seconds*6500);
    await test.info().attach('browser-speech.ogg',{body:payload!,contentType:'audio/ogg'});
    uploaded=true;
    if(process.env.TEST_BROWSER_LIVE_SPEECH==='1'){
      const port=process.env.LOCAL_PREVIEW_PORT??'5001';
      const token=readFileSync(new URL(`../../storage/local-render-access-${port}`,import.meta.url),'utf8');
      const target=new URL(route.request().url());
      target.pathname='/api/local-preview/transcribe';
      const response=await route.fetch({url:target.href,headers:{...route.request().headers(),'x-captionroom-render-access':token},postData:payload!});
      expect(response.ok(),response.ok()?'Speech provider response':await response.text()).toBeTruthy();
      await route.fulfill({response});
    } else await route.fulfill({json:{captions:fixtureCaptions}});
  });
  return ()=>expect(uploaded).toBe(true);
}

for(const seconds of [30,60,150] as const){
  test(`${seconds}s Hindi browser MP4 against FFmpeg`,async({page},testInfo)=>{
    test.setTimeout(seconds===150?420_000:180_000);
    const directory=testInfo.outputPath();
    await mkdir(directory,{recursive:true});
    // The first flash is on a real 24 fps source frame, including the VFR variant.
    const marks=[1.04,seconds/2,seconds===150?149.45:seconds-.6];
    const input=await fixture(directory,seconds,marks);
    const captions=editorSchema.parse({style:templates['Shadow plate'],captions:demoCaptions.filter(cue=>cue.end<30)}).captions;
    if(seconds>30){
      // The source loops at the demo's actual duration. Keep saved timestamps as full-precision seconds.
      const loop=1055/24;
      const firstSegment=[...captions];
      for(let start=loop;start<seconds;start+=loop){
        captions.push(...firstSegment.filter(cue=>cue.end+start<seconds).map(cue=>({...cue,id:`${start}-${cue.id}`,
          start:cue.start+start,end:cue.end+start,words:cue.words?.map(word=>({...word,start:word.start+start,end:word.end+start}))})));
      }
    }
    await page.route('**/api/account',route=>route.fulfill({json:account}));
    const snapshot=await openAccountPreview(page,captions);
    await page.getByLabel('Choose local video').setInputFiles(input);
    await expect(page.locator('.frame video')).toHaveAttribute('src',/^blob:/);
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    await page.getByRole('button',{name:'Shadow plate',exact:true}).click();
    let ffmpegRequests=0;
    await page.route('**/api/**/local-exports?*',route=>{ffmpegRequests++;return route.abort();});
    const fps=seconds===150?60:30;
    const button=await exportControls(page,'720',String(fps));
    if(seconds===30){
      const canceled=page.waitForEvent('worker',{timeout:12_000});
      await button.click();
      const worker=await canceled;
      const closed=worker.waitForEvent('close');
      await expect(page.getByRole('heading',{name:'Rendering captions'})).toBeVisible({timeout:12_000});
      await page.getByRole('button',{name:'Cancel export'}).click();
      await closed;
      await expect(button).toBeEnabled();
      await expect(page.getByText('MP4 ready')).toHaveCount(0);
    }
    const pending=page.waitForEvent('download',{timeout:seconds===150?240_000:120_000});
    const started=Date.now();
    await button.click();
    const download=await pending;
    const browserMs=Date.now()-started;
    const rendered=join(directory,'browser.mp4');
    await download.saveAs(rendered);
    expect(ffmpegRequests).toBe(0);
    expect(snapshot().captions).toEqual(captions);
    await page.reload();
    await expect(page.locator('.compact-caption').first()).toHaveAttribute('data-caption-text',captions[0].text);
    expect(snapshot().captions).toEqual(captions);

    await page.route('**/phase-one-output.mp4',route=>route.fulfill({path:rendered,contentType:'video/mp4'}));
    const playback=await page.evaluate(async()=>{
      const video=document.createElement('video');
      video.muted=true;
      video.src='/phase-one-output.mp4';
      await video.play();
      const frameTime=()=>new Promise<number>(resolve=>video.requestVideoFrameCallback((_,frame)=>resolve(frame.mediaTime)));
      const first=await frameTime();
      const advanced=await frameTime()>first;
      video.pause();
      return {advanced,width:video.videoWidth,height:video.videoHeight,error:video.error?.code};
    });
    expect(playback).toEqual({advanced:true,width:720,height:1282,error:undefined});

    await mkdir(join(directory,'caption-fonts'),{recursive:true});
    for(const font of await readdir(resolve('public/caption-fonts'))){
      if(font.endsWith('.ttf')) await copyFile(resolve('public/caption-fonts',font),join(directory,'caption-fonts',font));
    }
    await writeCaptionRenderFiles(directory,snapshot(),720,1282);
    const referenceStart=Date.now();
    await ff(renderArguments(input,720,1282,'standard',true,false,false,undefined,1,[],undefined,fps),directory);
    const ffmpegMs=Date.now()-referenceStart;
    const reference=join(directory,'render.mp4');
    const measured=await Promise.all([input,rendered,reference].map(file=>inspect(file,marks)));
    console.info(JSON.stringify({seconds,browserMs,ffmpegMs,source:measured[0],browser:measured[1],ffmpeg:measured[2]}));
    if(seconds>30){
      expect(measured[0].tracks[0].fps).not.toBe('24/1');
      expect(measured[0].tracks[1].start).toBeGreaterThan(.14);
      expect(measured[1].tracks[1].start).toBeCloseTo(measured[0].tracks[1].start,3);
    }
    for(const [index,mark] of measured[1].timing.entries()){
      if(seconds!==150) expect(Math.abs(mark.skewMs)).toBeLessThanOrEqual(34);
      // The longer VFR source itself has late flashes where source frames were dropped.
      expect(Math.abs(mark.skewMs-measured[0].timing[index].skewMs)).toBeLessThanOrEqual(Math.ceil(1000/fps));
    }
    if(seconds===30){
      // First word changes to the second at .46s. Decode the caption area at neighboring output frames.
      for(const [name,file] of [['browser',rendered],['ffmpeg',reference]]){
        const centers=[];
        for(const time of [.433,name==='browser'?.466:.5,.7,3.2,16.65]){
          const output=join(directory,`${name}-${time}.png`);
          await ff(['-ss',String(time),'-i',file,'-frames:v','1','-vf','crop=720:320:0:850',output]);
          const rgb=await ff(['-i',output,'-pix_fmt','rgb24','-f','rawvideo','pipe:1']);
          let pixels=0, sumX=0;
          for(let i=0;i<rgb.length;i+=3){
            const [r,g,b]=rgb.subarray(i,i+3);
            if(r>165 && g>200 && b>55 && b<165 && g-r>10){pixels++;sumX+=(i/3)%720;}
          }
          if(time===3.2) expect(pixels,`${name} at ${time}s`).toBeLessThan(10);
          else expect(pixels,`${name} at ${time}s`).toBeGreaterThan(30);
          centers.push(sumX/pixels);
        }
        expect(centers[1]-centers[0]).toBeGreaterThan(15);
        expect(Math.abs(centers[2]-centers[1])).toBeLessThan(6);
      }
    }
  });
}

test('Liquid Glass, stable thumbnails and timed video effects survive browser export',async({page},testInfo)=>{
  await mkdir(testInfo.outputDir,{recursive:true});
  const input=testInfo.outputPath('red.mp4');
  await ff(['-f','lavfi','-i','color=c=red:s=640x360:r=30:d=2','-c:v','libx264',input]);
  await page.route('**/api/account',route=>route.fulfill({json:account}));
  const captions=[{id:'glass',text:'A new look',start:0,end:1.8}];
  const saved=await openAccountPreview(page,captions,{style:templates['Liquid Glass'],builtInTemplate:'Liquid Glass',captions});
  await page.getByLabel('Choose local video').setInputFiles(input);
  await expect(page.locator('.frame video')).toHaveAttribute('src',/^blob:/);
  await page.getByRole('button',{name:'Filters',exact:true}).click();
  await page.getByRole('group',{name:'Filter categories'}).getByRole('button',{name:'Mono',exact:true}).click();
  const looks=page.getByRole('group',{name:'Filter looks'});
  const monochrome=looks.getByRole('button',{name:'Black & white',exact:true});
  await expect(monochrome.locator('img')).toHaveAttribute('src',/^data:image\/jpeg/);
  const thumb=await monochrome.locator('img').getAttribute('src');
  await expect(looks.getByRole('button',{name:'Noir',exact:true}).locator('img')).toHaveAttribute('src',thumb!);
  await monochrome.click();
  await expect(page.locator('.video-picture')).toHaveCSS('filter',/saturate\(0\)/);
  await expect.poll(()=>saved().video?.grade?.look).toBe('Black & white');
  const player=page.locator('.frame video');
  await player.evaluate((video:HTMLVideoElement)=>{video.pause();video.currentTime=.2;});
  await expect(looks.getByRole('button',{name:'Noir',exact:true}).locator('img')).toHaveAttribute('src',thumb!);
  await page.getByRole('button',{name:'Effects',exact:true}).click();
  await page.getByRole('group',{name:'Effect categories'}).getByRole('button',{name:'Light',exact:true}).click();
  const dim=page.getByRole('button',{name:'Soft dim',exact:true});
  await expect(dim.locator('img')).toHaveAttribute('src',thumb!);
  const effectImages=page.getByRole('group',{name:'Effect presets'}).locator('img');
  await expect.poll(()=>effectImages.evaluateAll(images=>images.length>0 && images.every(image=>
    image.getAnimations().some(animation=>animation.playState==='running' &&
      Number(animation.currentTime)>0 && animation.effect?.getTiming().iterations===Infinity)))).toBe(true);
  await dim.click();
  await expect(page.getByLabel('Effects track')).toContainText('Soft dim');
  await expect.poll(()=>saved().video?.effects?.[0]?.kind).toBe('dim');
  await player.evaluate((video:HTMLVideoElement)=>{video.currentTime=.8;});
  await expect(page.locator('.video-picture')).toHaveCSS('filter',/brightness\(0\./);
  await player.evaluate((video:HTMLVideoElement)=>{video.currentTime=1.75;});
  await expect(page.locator('.video-picture')).toHaveCSS('filter','brightness(1.03) contrast(1.15) saturate(0) brightness(1)');
  const button=await exportControls(page);
  const pending=page.waitForEvent('download',{timeout:30000});
  await button.click();
  const rendered=testInfo.outputPath('glass.mp4');
  await (await pending).saveAs(rendered);
  const frame=await ff(['-ss','1','-i',rendered,'-frames:v','1','-vf','scale=320:180','-pix_fmt','rgb24','-f','rawvideo','pipe:1']);
  expect(Math.abs(frame[0]-frame[1])).toBeLessThan(6);
  const after=await ff(['-ss','1.75','-i',rendered,'-frames:v','1','-vf','scale=320:180','-pix_fmt','rgb24','-f','rawvideo','pipe:1']);
  expect(after[0]-frame[0]).toBeGreaterThan(10);
  const lower=frame.subarray(320*140*3);
  expect(lower.some(value=>value>200)).toBeTruthy();
  expect(lower.filter(value=>value>frame[0]+15).length).toBeGreaterThan(2400);
  const mobileTools=page.getByRole('group',{name:'Mobile editor tools'});
  await page.setViewportSize({width:390,height:844});
  for(const [tool,categories,gallery] of [
    ['Filters','Filter categories','Filter looks'],['Effects','Effect categories','Effect presets'],
  ]){
    await mobileTools.getByRole('button',{name:tool,exact:true}).click();
    const rail=page.getByRole('group',{name:categories});
    const first=rail.getByRole('button').first();
    const second=rail.getByRole('button').nth(1);
    await expect(first.locator('svg')).toBeVisible();
    const firstBox=(await first.boundingBox())!;
    const secondBox=(await second.boundingBox())!;
    const galleryBox=(await page.getByRole('group',{name:gallery}).boundingBox())!;
    expect(secondBox.x).toBe(firstBox.x);
    expect(secondBox.y).toBeGreaterThan(firstBox.y);
    expect(galleryBox.x).toBeGreaterThan(firstBox.x+firstBox.width);
    await second.click();
    await expect(second).toHaveAttribute('aria-pressed','true');
    await expect(second).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await expect(second).toHaveCSS('box-shadow','none');
    await expect(second).toHaveCSS('min-height','46px');
  }
});

test('advanced templates, ink loop, word pill, per-word styles and emojis export directly in browser',async({page},testInfo)=>{
  test.setTimeout(90_000);
  const captions=editorSchema.parse({style:templates.Afterlight,captions:demoCaptions.slice(0,1)}).captions.map((cue,idx)=>idx===0?{
    ...cue,
    words:cue.words?.map((word,wi)=>wi===0?{...word,style:{color:'#ff4466',emoji:'🔥',scale:1.15}}:word),
  }:cue);
  await page.route('**/api/account',route=>route.fulfill({json:account}));
  await mkdir(testInfo.outputDir,{recursive:true});
  const file=testInfo.outputPath('advanced-captions.mp4');
  await ff(['-i',source,'-t','3','-vf','scale=360:-2','-c:v','libx264','-preset','ultrafast','-c:a','aac',file]);
  for(const preset of ['Afterlight','Emerald bubbles','Editorial Word Rise'] as const){
    await openAccountPreview(page,captions,{style:templates[preset],builtInTemplate:preset,captions});
    await page.getByLabel('Choose local video').setInputFiles(file);
    await expect(page.locator('.frame video')).toHaveAttribute('src',/^blob:/);
    const exportBtn=await exportControls(page);
    const pending=page.waitForEvent('download',{timeout:45_000});
    await exportBtn.click();
    const result=await pending;
    expect(result.suggestedFilename(),preset).toMatch(/\.mp4$/);
    expect(await result.failure(),preset).toBeNull();
    await expect(page.getByRole('button',{name:'Download MP4 with basic captions'})).toHaveCount(0);
    const outPath=testInfo.outputPath(`${preset.replaceAll(' ','-').toLowerCase()}.mp4`);
    await result.saveAs(outPath);
    const info=JSON.parse((await media(ffprobe!,['-v','error','-show_entries','stream=codec_name','-of','json',outPath])).toString());
    expect(info.streams.map((s:{codec_name:string})=>s.codec_name),preset).toEqual(['h264','aac']);
  }
});

test('clip transforms, audio volume, cleanup, and pitch-safe speed export directly in browser',async({page},testInfo)=>{
  test.setTimeout(90_000);
  const captions=demoCaptions.slice(0,1);
  const video={zoomX:115,zoomY:115,x:2,y:-2,rotation:0,flipX:true,flipY:false,left:2,right:2,top:0,bottom:0,softness:1,rounded:4,opacity:95,volume:65,muted:false};
  await page.route('**/api/account',route=>route.fulfill({json:account}));
  await openAccountPreview(page,captions,{style:templates['Shadow plate'],builtInTemplate:'Shadow plate',video,captions});
  await mkdir(testInfo.outputDir,{recursive:true});
  const file=testInfo.outputPath('transform-source.mp4');
  await ff(['-i',source,'-t','3','-vf','scale=360:-2','-c:v','libx264','-preset','ultrafast','-c:a','aac',file]);
  await page.getByLabel('Choose local video').setInputFiles(file);
  await expect(page.locator('.frame video')).toHaveAttribute('src',/^blob:/);
  await page.getByRole('button',{name:'Playback speed',exact:true}).click();
  await page.locator('.editor-select-options').getByRole('button',{name:'1.5×',exact:true}).click();
  const exportBtn=await exportControls(page);
  await page.getByLabel(/Export MP4 at 1.5× playback speed/).check();
  const pending=page.waitForEvent('download',{timeout:60_000});
  await exportBtn.click();
  const result=await pending;
  expect(result.suggestedFilename()).toMatch(/\.mp4$/);
  expect(await result.failure()).toBeNull();
  const outPath=testInfo.outputPath('transformed-15x.mp4');
  await result.saveAs(outPath);
  const info=JSON.parse((await media(ffprobe!,['-v','error','-show_entries','format=duration:stream=codec_name','-of','json',outPath])).toString());
  expect(info.streams.map((s:{codec_name:string})=>s.codec_name)).toEqual(['h264','aac']);
  expect(Number(info.format.duration)).toBeGreaterThan(1.5);
  expect(Number(info.format.duration)).toBeLessThan(2.5);
});

test('basic browser export keeps the original advanced caption draft',async({page},testInfo)=>{
  const captions=demoCaptions.slice(0,1).map(cue=>({...cue,broll:{id:'vid-1',name:'clip.mp4',kind:'video' as const,mode:'cutaway' as const,start:cue.start,end:cue.end}}));
  const saved=await openAccountPreview(page,captions,{style:templates.Afterlight,builtInTemplate:'Afterlight',captions});
  await page.route('**/api/account',route=>route.fulfill({json:account}));
  await mkdir(testInfo.outputDir,{recursive:true});
  const file=testInfo.outputPath('basic-captions.mp4');
  await ff(['-i',source,'-t','3','-vf','scale=360:-2','-c:v','libx264','-preset','ultrafast','-c:a','aac',file]);
  await page.getByLabel('Choose local video').setInputFiles(file);
  await expect(page.locator('.frame video')).toHaveAttribute('src',/^blob:/);
  const normal=await exportControls(page);
  await normal.click();
  const basic=page.getByRole('button',{name:'Download MP4 with basic captions'});
  await expect(basic).toBeVisible();
  const pending=page.waitForEvent('download');
  await basic.click();
  const result=await pending;
  expect(result.suggestedFilename()).toMatch(/\.mp4$/);
  expect(await result.failure()).toBeNull();
  expect(saved().builtInTemplate).toBe('Afterlight');
  expect(saved().captions.map(({text,start,end})=>({text,start,end})))
    .toEqual(captions.map(({text,start,end})=>({text,start,end})));
});

test('unsupported caption effects fail without an FFmpeg request',async({page},testInfo)=>{
  test.setTimeout(60_000);
  const captions=editorSchema.parse({style:templates['Shadow plate'],captions:demoCaptions.slice(0,1)}).captions.map(cue=>({
    ...cue,broll:{id:'vid-2',name:'clip.mp4',kind:'video' as const,mode:'cutaway' as const,start:cue.start,end:cue.end},
  }));
  await page.route('**/api/account',route=>route.fulfill({json:account}));
  await openAccountPreview(page,captions,{style:templates['Shadow plate'],builtInTemplate:'Shadow plate',captions});
  const path=testInfo.outputPath('local.mp4');
  await mkdir(testInfo.outputDir,{recursive:true});
  await ff(['-i',source,'-t','3','-vf','scale=360:-2','-c:v','libx264','-preset','ultrafast','-c:a','aac',path]);
  await page.getByLabel('Choose local video').setInputFiles(path);
  await expect(page.locator('.frame video')).toHaveAttribute('src',/^blob:/);
  const ffmpegRequests:string[]=[];
  page.on('request',request=>{if(request.method()==='POST' && /local-exports|local-preview\/render/.test(request.url())) ffmpegRequests.push(request.url());});
  const button=await exportControls(page);
  await button.click();
  await expect(page.getByRole('alert').filter({hasText:/Re-attach/i})).toBeVisible();
  expect(ffmpegRequests).toEqual([]);
  await expect(page.getByRole('button',{name:'Open separate FFmpeg editor'})).toHaveCount(0);
  await page.goto('/editor/'+fixtureProjectId+'?renderer=ffmpeg');
  await expect(page.locator('.frame video')).toHaveAttribute('src',/^blob:/);
  await (await exportControls(page)).click();
  await expect(page.getByRole('alert').filter({hasText:/Re-attach/i})).toBeVisible();
  expect(ffmpegRequests).toEqual([]);
});

test('preview proxy, browser speech encoding and 4K 60 fps export',async({page},testInfo)=>{
  test.setTimeout(180_000);
  await mkdir(testInfo.outputDir,{recursive:true});
  const input=testInfo.outputPath('source.mp4');
  await ff(['-f','lavfi','-i','testsrc2=size=3840x2160:rate=60','-i',source,'-map','0:v:0','-map','1:a:0',
    '-t','3','-c:v','libx264','-threads','4','-preset','ultrafast','-c:a','aac',input]);
  await page.route('**/api/account',route=>route.fulfill({json:account}));
  const draft=await openAccountPreview(page);
  const verifyUpload=await expectSpeechUpload(page,3);
  await page.getByLabel('Choose local video').setInputFiles(input);
  await page.waitForFunction(()=>document.querySelector<HTMLVideoElement>('.frame video')?.videoWidth===640,{},{timeout:60_000});
  await page.getByRole('button',{name:'Generate',exact:true}).click();
  await page.getByRole('button',{name:'Generate subtitles',exact:true}).click();
  await expect(page.locator('.compact-caption').first()).toBeVisible({timeout:100_000});
  verifyUpload();
  await expect.poll(()=>draft().captions[0]?.words?.length??0).toBeGreaterThan(0);
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  await page.getByRole('button',{name:'Speech highlight',exact:true}).click();
  const mp4=await exportControls(page,'4k','60','high');
  const pending=page.waitForEvent('download',{timeout:100_000});
  await mp4.click();
  const rendered=testInfo.outputPath('4k60.mp4');
  await (await pending).saveAs(rendered);
  const tracks=JSON.parse((await media(ffprobe!,['-v','error','-show_entries','stream=codec_name,width,height,avg_frame_rate',
    '-of','json',rendered])).toString()).streams;
  expect(tracks[0]).toMatchObject({codec_name:'h264',width:3840,height:2160,avg_frame_rate:'60/1'});
  expect(tracks[1].codec_name).toBe('aac');
});

test('150s Hindi speech uses browser audio for Generate and Sync',async({page},testInfo)=>{
  test.setTimeout(360_000);
  await mkdir(testInfo.outputDir,{recursive:true});
  const input=testInfo.outputPath('speech-source.mp4');
  await ff(['-stream_loop','-1','-i',source,'-t','150','-vf','scale=320:568,setsar=1',
    '-c:v','libx264','-preset','ultrafast','-c:a','aac',input]);
  await page.route('**/api/account',route=>route.fulfill({json:account}));
  const draft=await openAccountPreview(page);
  const verifyUpload=await expectSpeechUpload(page,150);
  await page.getByLabel('Choose local video').setInputFiles(input);
  await page.getByRole('button',{name:'Generate',exact:true}).click();
  await page.locator('#caption-generation-options select').first().selectOption('Hindi');
  await page.getByRole('button',{name:'Generate subtitles',exact:true}).click();
  await expect(page.locator('.compact-caption').first()).toBeVisible({timeout:150_000});
  verifyUpload();
  await expect.poll(()=>draft().captions[0]?.words?.length??0).toBeGreaterThan(0);
  if(process.env.TEST_BROWSER_LIVE_SPEECH==='1') expect(draft().captions.at(-1)?.end).toBeGreaterThan(120);
  if(process.env.TEST_BROWSER_LIVE_SYNC!=='1') return;
  const response=page.waitForResponse(r=>r.url().endsWith('/api/local-preview/align'),{timeout:150_000});
  await page.getByRole('button',{name:'Fix sync with audio'}).click();
  const aligned=await response;
  expect(aligned.ok(),aligned.ok()?'Alignment response':await aligned.text()).toBeTruthy();
  const {captions}=await aligned.json();
  expect(captions.some((caption:{timingSource?:string;timingReview?:boolean})=>caption.timingSource==='aligned' && !caption.timingReview)).toBeTruthy();
  await expect(page.getByText(/caption[s]? aligned\./)).toBeVisible();
  if(process.env.TEST_BROWSER_LIVE_SPEECH!=='1') return;
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  await page.getByRole('button',{name:'Speech highlight',exact:true}).click();
  await expect.poll(()=>draft().captions).toEqual(captions);
  await expect.poll(()=>draft().builtInTemplate).toBe('Speech highlight');
  await expect(page.locator('.editor-nav-actions .save')).toContainText('Saved on this device');
  const saved=draft();
  await page.reload();
  await expect(page.locator('.frame video')).toHaveAttribute('src',/^blob:/);
  await expect(page.locator('.compact-caption').first()).toHaveAttribute('data-caption-text',saved.captions[0].text);
  expect(draft().captions).toEqual(saved.captions);
  const mp4=await exportControls(page);
  const pending=page.waitForEvent('download',{timeout:150_000});
  await mp4.click();
  const output=testInfo.outputPath('generated-and-aligned.mp4');
  await (await pending).saveAs(output);
  expect(draft().captions).toEqual(captions);
  const result=JSON.parse((await media(ffprobe!,['-v','error','-show_entries','format=duration:stream=codec_name,avg_frame_rate',
    '-of','json',output])).toString());
  expect(Number(result.format.duration)).toBeCloseTo(150,1);
  expect(result.streams).toEqual([{codec_name:'h264',avg_frame_rate:'30/1'},{codec_name:'aac',avg_frame_rate:'0/0'}]);
});

test('native 150s 4K 60 fps browser export preserves timing',async({page},testInfo)=>{
  test.skip(process.env.TEST_BROWSER_NATIVE_4K!=='1','Run the long native-resolution acceptance check explicitly.');
  test.setTimeout(1_200_000);
  const directory=testInfo.outputPath();
  await mkdir(directory,{recursive:true});
  const input=join(directory,'native-4k.mp4');
  const rendered=join(directory,'browser-4k.mp4');
  const marks=[1,75,149];
  const pulses=marks.map(time=>`between(t,${time},${time+.12})`).join('+');
  // Encode native 4K frames once, then concatenate full-resolution one-second segments.
  // This keeps fixture creation quick while export must still decode and render all 9,000 frames.
  for(const marker of [false,true]){
    const filter='drawbox=x=0:y=ih*0.55:w=iw:h=ih*0.45:color=black:t=fill'+
      (marker?",drawbox=x=0:y=0:w=80:h=80:color=magenta:t=fill:enable='between(t,0,0.12)'":'');
    await ff(['-f','lavfi','-i','testsrc2=size=3840x2160:rate=60','-vf',filter,'-t','1',
      '-c:v','libx264','-threads','4','-preset','ultrafast','-crf','28','-pix_fmt','yuv420p',
      join(directory,marker?'marked.mp4':'plain.mp4')]);
  }
  const segments=Array.from({length:150},(_,time)=>`file '${marks.includes(time)?'marked':'plain'}.mp4'`).join('\n');
  await writeFile(join(directory,'segments.txt'),segments);
  await ff(['-f','concat','-safe','0','-i','segments.txt','-f','lavfi','-i',
    `aevalsrc='0.65*sin(2*PI*3700*t)*(${pulses})':s=48000`,
    '-t','150','-c:v','copy','-c:a','aac',input],directory);
  const captions=marks.map((start,index)=>({id:`native-${index}`,start,end:start+.8,
    text:'Caption timing',timingSource:'aligned' as const,
    words:[{text:'Caption',start,end:start+.4},{text:'timing',start:start+.4,end:start+.8}]}));
  await page.route('**/api/account',route=>route.fulfill({json:account}));
  const draft=await openAccountPreview(page,editorSchema.shape.captions.parse(captions));
  await page.getByLabel('Choose local video').setInputFiles(input);
  // The original is immediately playable. The background proxy must not gate export.
  await page.waitForFunction(()=>[3840,640].includes(document.querySelector<HTMLVideoElement>('.frame video')?.videoWidth??0),{},{timeout:60_000});
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  await page.getByRole('button',{name:'Speech highlight',exact:true}).click();
  const button=await exportControls(page,'4k','60','high');
  let ffmpegRequests=0;
  await page.route('**/api/**/local-exports?*',route=>{ffmpegRequests++;return route.abort();});
  const pending=page.waitForEvent('download',{timeout:900_000});
  await button.click();
  await (await pending).saveAs(rendered);
  expect(ffmpegRequests).toBe(0);
  expect(draft().captions).toEqual(editorSchema.shape.captions.parse(captions));
  const [sourceTiming,browserTiming]=await Promise.all([inspect(input,marks),inspect(rendered,marks)]);
  for(const result of [sourceTiming,browserTiming]){
    expect(result.tracks[0]).toMatchObject({width:3840,height:2160,fps:'60/1'});
    expect(result.tracks[0].duration).toBeCloseTo(150,1);
  }
  for(const [index,mark] of browserTiming.timing.entries()){
    expect(Math.abs(mark.skewMs-sourceTiming.timing[index].skewMs)).toBeLessThanOrEqual(17);
  }
  for(const mark of marks){
    const centers=[];
    for(const offset of [.2,.6,.9]){
      const rgb=await ff(['-ss',String(mark+offset),'-i',rendered,'-frames:v','1','-vf',
        'crop=3840:960:0:1200,scale=960:240','-pix_fmt','rgb24','-f','rawvideo','pipe:1']);
      let pixels=0,sumX=0;
      for(let index=0;index<rgb.length;index+=3){
        const [r,g,b]=rgb.subarray(index,index+3);
        if(r>180 && g>140 && b<150 && r-g>15){
          pixels++;
          sumX+=(index/3)%960;
        }
      }
      if(offset===.9) expect(pixels).toBeLessThan(10);
      else {
        expect(pixels).toBeGreaterThan(20);
        centers.push(sumX/pixels);
      }
    }
    expect(centers[1]-centers[0]).toBeGreaterThan(15);
  }
  console.info(JSON.stringify({source:sourceTiming,browser:browserTiming}));
  await page.evaluate(()=>{
    const file=document.createElement('input');
    file.type='file';
    file.id='native-4k-playback';
    file.hidden=true;
    document.body.append(file);
  });
  await page.locator('#native-4k-playback').setInputFiles(rendered);
  const playback=await page.evaluate(async positions=>{
    const video=document.createElement('video');
    video.muted=true;
    video.preload='metadata';
    const input=document.querySelector<HTMLInputElement>('#native-4k-playback')!;
    const url=URL.createObjectURL(input.files![0]);
    video.src=url;
    await new Promise<void>((resolve,reject)=>{video.onloadedmetadata=()=>resolve();video.onerror=()=>reject(new Error('Export playback failed'));});
    const checks=[];
    for(const position of positions){
      const seeked=new Promise<void>(resolve=>{video.onseeked=()=>resolve();});
      video.currentTime=position;
      await seeked;
      await video.play();
      const frameTime=()=>new Promise<number>(resolve=>video.requestVideoFrameCallback((_,frame)=>resolve(frame.mediaTime)));
      const first=await frameTime();
      const second=await frameTime();
      video.pause();
      checks.push({position,first,second});
    }
    const result={width:video.videoWidth,height:video.videoHeight,checks};
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
    input.remove();
    return result;
  },marks);
  expect(playback).toMatchObject({width:3840,height:2160});
  for(const check of playback.checks){
    expect(Math.abs(check.first-check.position)).toBeLessThan(.15);
    expect(check.second).toBeGreaterThan(check.first);
  }
});

test('browser editor previews word color and shows generation and export progress',async({page},testInfo)=>{
  test.setTimeout(90_000);
  await mkdir(testInfo.outputDir,{recursive:true});
  const input=testInfo.outputPath('source.mp4');
  await ff(['-f','lavfi','-i','color=c=black:s=360x640:r=30','-i',source,'-map','0:v','-map','1:a','-t','3',
    '-c:v','libx264','-preset','ultrafast','-c:a','aac',input]);
  const captions=editorSchema.shape.captions.parse([{
    id:'progress-caption',start:.2,end:2.7,text:'Preview this word',timingSource:'aligned',
    words:[{text:'Preview',start:.2,end:.8},{text:'this',start:.8,end:1.3,emphasis:'soft'},{text:'word',start:1.3,end:2.7}],
  }]);
  await page.route('**/api/account',route=>route.fulfill({json:account}));
  const draft=await openAccountPreview(page,[],{style:{...defaultStyle,appearance:'wordPop'},captions:[]},true);
  let finishTranscription!:()=>void;
  const transcription=new Promise<void>(resolve=>{finishTranscription=resolve;});
  await page.route(`**/api/projects/${fixtureProjectId}/local-transcribe?*`,async route=>{
    await transcription;
    await route.fulfill({json:{captions}});
  });
  await page.getByLabel('Choose local video').setInputFiles(input,{timeout:12_000});
  await page.getByRole('button',{name:'Generate',exact:true}).click();
  await page.getByRole('button',{name:'Generate subtitles',exact:true}).click();
  const generation=page.getByRole('dialog',{name:'Generating subtitles'});
  try {
    await expect(generation.getByRole('status')).toContainText('timing the subtitles');
    await expect(generation.getByLabel('Spoken language')).toHaveCount(0);
    await expect(generation.getByRole('timer')).toHaveCount(0);
    await expect(generation.locator('.generation-wave i').first()).toHaveCSS('animation-name','generation-wave');
    await page.emulateMedia({reducedMotion:'reduce'});
    await expect(generation.locator('.generation-wave i').first()).toHaveCSS('animation-name','none');
    await page.emulateMedia({reducedMotion:'no-preference'});
  } finally {finishTranscription();}
  await expect(generation).toHaveCount(0);
  await page.getByTitle('Edit word: this',{exact:true}).click({timeout:10_000});
  const picker=page.getByLabel('Word color',{exact:true});
  const word=page.locator('.frame .caption-preview-word[data-word-text="this"]');
  await picker.evaluate((input:HTMLInputElement)=>{
    input.value='#e65afe';
    input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await expect(word).toBeVisible();
  await expect(word).toHaveCSS('color','rgb(230, 90, 254)');
  await expect.poll(()=>draft().captions[0]?.words?.[1]?.style?.color).toBe('#e65afe');

  // The browser writes one OPFS destination per new encode.
  const renderedFiles=()=>page.evaluate(async()=>{
    const directory=await navigator.storage.getDirectory();
    const names:string[]=[];
    for await (const name of (directory as FileSystemDirectoryHandle & {keys:()=>AsyncIterable<string>}).keys()){
      if(name.startsWith('captionroom-render-')) names.push(name);
    }
    return names.sort();
  });
  const button=await exportControls(page,'original','30','standard');
  const start=Date.now();
  const pending=page.waitForEvent('download');
  await button.click();
  const exporting=page.getByRole('dialog',{name:'Exporting video'});
  await expect(exporting.getByRole('progressbar',{name:'Export progress'})).toBeVisible();
  expect(await page.locator('.media-progress-overlay').evaluate(overlay=>{
    const bounds=overlay.getBoundingClientRect();
    return bounds.width===innerWidth && bounds.height===innerHeight;
  })).toBe(true);
  const download=await pending;
  console.info(`3-second captioned MP4 download started in ${Date.now()-start} ms`);
  const rendered=testInfo.outputPath('rendered.mp4');
  await download.saveAs(rendered);
  const {streams}=JSON.parse((await media(ffprobe!,['-v','error','-show_entries','stream=codec_name','-of','json',rendered])).toString());
  expect(streams.map((track:{codec_name:string})=>track.codec_name)).toEqual(['h264','aac']);
  await expect(exporting).toHaveCount(0);
  const frame=await ff(['-ss','1.20','-i',rendered,'-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1']);
  let coloredPixels=0;
  for(let i=0;i<frame.length;i+=3){
    if(frame[i]>170 && frame[i+1]<145 && frame[i+2]>180) coloredPixels++;
  }
  expect(coloredPixels).toBeGreaterThan(10);

  const files=await renderedFiles();
  expect(files).toHaveLength(1);
  const repeatPending=page.waitForEvent('download');
  const repeatStart=Date.now();
  await button.click();
  const repeated=await repeatPending;
  console.info(`Unchanged MP4 download started in ${Date.now()-repeatStart} ms`);
  const repeatedFile=testInfo.outputPath('repeated.mp4');
  await repeated.saveAs(repeatedFile);
  expect(await renderedFiles()).toEqual(files);
  expect(readFileSync(repeatedFile).equals(readFileSync(rendered))).toBe(true);

  await page.getByRole('button',{name:'Close export'}).click();
  await page.getByTitle('Edit word: this',{exact:true}).click();
  await picker.evaluate((input:HTMLInputElement)=>{
    input.value='#44ff11';
    input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await expect.poll(()=>draft().captions[0]?.words?.[1]?.style?.color).toBe('#44ff11');
  await page.getByRole('button',{name:'Export',exact:true}).click();
  const changedPending=page.waitForEvent('download');
  await button.click();
  const changedFile=testInfo.outputPath('changed.mp4');
  await (await changedPending).saveAs(changedFile);
  expect((await renderedFiles()).some(name=>!files.includes(name))).toBe(true);
  expect(readFileSync(changedFile).equals(readFileSync(rendered))).toBe(false);
  const changedFrame=await ff(['-ss','1.20','-i',changedFile,'-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1']);
  let greenPixels=0;
  for(let i=0;i<changedFrame.length;i+=3){
    if(changedFrame[i]<125 && changedFrame[i+1]>185 && changedFrame[i+2]<90) greenPixels++;
  }
  expect(greenPixels).toBeGreaterThan(10);
});

test('Hero Type preview matches browser MP4 during Latin and Hindi reveals',async({page},testInfo)=>{
  test.setTimeout(90_000);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.route('**/api/account',route=>route.fulfill({json:account}));
  await mkdir(testInfo.outputDir,{recursive:true});
  const input=testInfo.outputPath('hero-source.mp4');
  await ff(['-f','lavfi','-i','color=black:s=360x640:r=30:d=3','-c:v','libx264','-pix_fmt','yuv420p',input]);
  const captions=editorSchema.shape.captions.parse([
    {id:'latin',text:'Try AVATAR today',start:0,end:1.4,timingSource:'manual',heroWord:1,words:[
      {text:'Try',start:0,end:.2},{text:'AVATAR',start:.2,end:.88},{text:'today',start:.88,end:1.4},
    ]},
    {id:'hindi',text:'try \u092A\u094D\u0930\u0924\u093F\u0937\u094D\u0920\u093E today',start:1.5,end:2.8,timingSource:'manual',heroWord:1,words:[
      {text:'try',start:1.5,end:1.7},{text:'\u092A\u094D\u0930\u0924\u093F\u0937\u094D\u0920\u093E',start:1.7,end:2.2},{text:'today',start:2.2,end:2.8},
    ]},
  ]);
  const times=[10,16,28,52,60,86].map(frame=>frame/30);
  const width=180;
  const height=320;
  const previews: number[][]=[];
  const elapsed: Record<string,number>={};
  await openAccountPreview(page,captions,{style:templates['Hero Stack'],builtInTemplate:'Hero Stack',captions});
  await page.getByLabel('Choose local video').setInputFiles(input);
  await expect(page.locator('.frame video')).toHaveAttribute('src',/^blob:/,{timeout:15_000});
  await page.getByRole('button',{name:'Repeat playback',pressed:true}).click();
  for(const preset of ['Hero Stack','Hero Type'] as const){
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    await page.getByRole('button',{name:preset,exact:true}).click();
    if(preset==='Hero Type'){
      await page.evaluate(()=>Promise.all([document.fonts.load('900 48px Inter'),document.fonts.load('700 48px "Noto Sans Devanagari"')]));
      for(const time of times){
        const mask=await page.locator('.frame video').evaluate(async(video:HTMLVideoElement,{time,width,height})=>{
          video.pause();
          if(Math.abs(video.currentTime-time)>.001) await new Promise<void>((resolve,reject)=>{
            const timer=setTimeout(()=>reject(new Error(`Video did not seek to ${time}`)),5000);
            video.addEventListener('seeked',()=>{clearTimeout(timer);resolve();},{once:true});
            video.currentTime=time;
          });
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          const target=document.createElement('canvas');
          target.width=width;
          target.height=height;
          const ctx=target.getContext('2d')!;
          ctx.fillStyle='black';
          ctx.fillRect(0,0,width,height);
          const overlay=document.querySelector<HTMLCanvasElement>('.frame .hero-stack-canvas');
          if(overlay) ctx.drawImage(overlay,0,0,width,height);
          const rgba=ctx.getImageData(0,0,width,height).data;
          const red=[];
          for(let i=0;i<rgba.length;i+=4) if(rgba[i]>110 && rgba[i]-rgba[i+1]>55) red.push(i/4);
          return red;
        },{time,width,height});
        previews.push(mask);
      }
    }
    const button=await exportControls(page,'720');
    const pending=page.waitForEvent('download',{timeout:45_000});
    const start=performance.now();
    await button.click();
    const download=await pending;
    elapsed[preset]=Math.round(performance.now()-start);
    expect(await download.failure()).toBeNull();
    const output=testInfo.outputPath(preset.replace(' ','-')+'.mp4');
    await download.saveAs(output);
    if(preset==='Hero Stack'){
      await page.getByRole('button',{name:'Close export'}).click();
      continue;
    }
    for(const [index,time] of times.entries()){
      const rgb=await ff(['-ss',String(time-.0001),'-i',output,'-frames:v','1','-vf',`scale=${width}:${height}`,'-pix_fmt','rgb24','-f','rawvideo','pipe:1']);
      expect(rgb.length).toBe(width*height*3);
      const exported=new Set<number>();
      for(let i=0;i<rgb.length;i+=3) if(rgb[i]>110 && rgb[i]-rgb[i+1]>55) exported.add(i/3);
      const preview=previews[index];
      if(index===times.length-1){
        expect(preview.length).toBe(0);
        expect(exported.size).toBe(0);
        continue;
      }
      expect(preview.length,`preview hero pixels at ${time}s`).toBeGreaterThan(10);
      const near=preview.filter(pixel=>[-1,0,1].some(y=>[-1,0,1].some(x=>exported.has(pixel+y*width+x))));
      expect(near.length/preview.length,`preview pixels near export hero at ${time}s`).toBeGreaterThan(.83);
      expect(exported.size/preview.length,`export to preview hero area at ${time}s`).toBeGreaterThan(.78);
      expect(exported.size/preview.length,`export to preview hero area at ${time}s`).toBeLessThan(1.25);
    }
  }
  expect(previews[0].length).toBeLessThan(previews[1].length);
  expect(previews[3].length).toBeLessThan(previews[4].length);
  console.info(JSON.stringify({heroExportWallMs:elapsed}));
});

test('Hero tier presets match their 60 fps browser exports',async({page},testInfo)=>{
  test.setTimeout(120_000);
  await page.route('**/api/account',route=>route.fulfill({json:account}));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await mkdir(testInfo.outputDir,{recursive:true});
  const input=testInfo.outputPath('hero-tiers-source.mp4');
  await ff(['-f','lavfi','-i','color=black:s=360x640:r=60:d=2.5','-c:v','libx264','-pix_fmt','yuv420p',input]);
  const makeCue=(id:string,start:number,tokens:string[])=>({
    id,start,end:start+1,text:tokens.join(' '),timingSource:'manual',heroWord:1,
    words:tokens.map((text,index)=>({text,start:start+index*.14,end:start+(index+1)*.14})),
  });
  const d='\u092A\u094D\u0930\u0924\u093F\u0937\u094D\u0920\u093E';
  const captions=editorSchema.shape.captions.parse([
    makeCue('latin-hero',0,['We','BUILD','great','videos,','together','now']),
    makeCue('hindi-hero',1.25,['Hi',d,'today']),
  ]);
  const width=180,height=320,times=[21/60,43/60,55/60,91/60,115/60,145/60];
  await openAccountPreview(page,captions);
  await page.getByLabel('Choose local video').setInputFiles(input);
  await expect(page.locator('.frame video')).toHaveAttribute('src',/^blob:/,{timeout:15_000});
  await page.getByRole('button',{name:'Repeat playback',pressed:true}).click();
  const results:Record<string,number>={};

  for(const preset of ['Hero Clean','Neon Two-Tier','Purple Shimmer','Fire Burn','Bounce Wave'] as const){
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    await page.getByRole('button',{name:preset,exact:true}).click();
    if(preset==='Hero Clean'){
      await page.getByRole('button',{name:'Text',exact:true}).click();
      await page.getByRole('group',{name:'Text categories'}).getByRole('button',{name:'Colors',exact:true}).click();
      await page.getByRole('group',{name:'Gradient palettes'}).getByRole('button',{name:'Lagoon'}).click();
      await expect(page.getByRole('button',{name:'Lagoon'})).toHaveAttribute('aria-pressed','true');
    }
    await page.evaluate(()=>Promise.all([
      document.fonts.load('900 48px Archivo'),document.fonts.load('500 24px Inter'),
      document.fonts.load('400 48px Anton'),document.fonts.load('italic 900 24px Poppins'),
      document.fonts.load('700 48px "Noto Sans Devanagari"'),
    ]));
    const previewMasks=[];
    for(const time of times){
      const mask=await page.locator('.frame video').evaluate(async(video:HTMLVideoElement,{time,width,height})=>{
        video.pause();
        if(Math.abs(video.currentTime-time)>.001) await new Promise<void>((resolve,reject)=>{
          const timer=setTimeout(()=>reject(new Error('Preview seek timed out')),5000);
          video.addEventListener('seeked',()=>{clearTimeout(timer);resolve();},{once:true});
          video.currentTime=time;
        });
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const target=document.createElement('canvas');
        target.width=width;target.height=height;
        const ctx=target.getContext('2d')!;
        ctx.fillStyle='black';
        ctx.fillRect(0,0,width,height);
        const overlay=document.querySelector<HTMLCanvasElement>('.frame .hero-stack-canvas');
        if(overlay) ctx.drawImage(overlay,0,0,width,height);
        const pixels=ctx.getImageData(0,0,width,height).data;
        const mask=[];
        for(let i=0;i<pixels.length;i+=4) if(Math.max(pixels[i],pixels[i+1],pixels[i+2])>135) mask.push(i/4);
        return mask;
      },{time,width,height});
      previewMasks.push(mask);
    }
    const button=await exportControls(page,'720','60');
    const pending=page.waitForEvent('download',{timeout:45_000});
    const start=performance.now();
    await button.click();
    const download=await pending;
    results[preset]=Math.round(performance.now()-start);
    const output=testInfo.outputPath(preset.replaceAll(' ','-')+'.mp4');
    expect(await download.failure()).toBeNull();
    await download.saveAs(output);
    const info=JSON.parse((await media(ffprobe!,['-v','error','-select_streams','v:0','-show_entries','stream=width,height,r_frame_rate','-of','json',output])).toString());
    expect(info.streams[0]).toEqual({width:720,height:1280,r_frame_rate:'60/1'});
    for(const [index,time] of times.entries()){
      const rgb=await ff(['-ss',String(time-.0001),'-i',output,'-frames:v','1','-vf',`scale=${width}:${height}`,'-pix_fmt','rgb24','-f','rawvideo','pipe:1']);
      expect(rgb.length).toBe(width*height*3);
      const decoded=new Set<number>();
      for(let i=0;i<rgb.length;i+=3) if(Math.max(rgb[i],rgb[i+1],rgb[i+2])>135) decoded.add(i/3);
      const preview=previewMasks[index];
      if(index===times.length-1){
        expect(preview.length).toBe(0);
        expect(decoded.size).toBe(0);
        continue;
      }
      const label=`${preset} at ${time.toFixed(3)}s`;
      expect(preview.length,label).toBeGreaterThan(4);
      const near=preview.filter(pixel=>[-2,-1,0,1,2].some(y=>[-2,-1,0,1,2].some(x=>decoded.has(pixel+y*width+x))));
      expect(near.length/preview.length,label).toBeGreaterThan(.8);
      expect(decoded.size/preview.length,label).toBeGreaterThan(.65);
      expect(decoded.size/preview.length,label).toBeLessThan(1.4);
    }
    await page.getByRole('button',{name:'Close export'}).click();
  }
  console.info(JSON.stringify({hero60FpsExportMs:results}));
});

test('Fire Burn exports a native 4K portrait cue',async({page},testInfo)=>{
  test.setTimeout(90_000);
  await page.route('**/api/account',route=>route.fulfill({json:account}));
  await mkdir(testInfo.outputDir,{recursive:true});
  const input=testInfo.outputPath('4k-source.mp4');
  await ff(['-f','lavfi','-i','color=black:s=2160x3840:r=30:d=0.7','-pix_fmt','yuv420p',
    '-c:v','libx264','-threads','2','-preset','ultrafast',input]);
  const hindi='\u092A\u094D\u0930\u0924\u093F\u0937\u094D\u0920\u093E';
  const captions=editorSchema.shape.captions.parse([{
    id:'fire-4k',text:'Now '+hindi,start:0,end:.65,timingSource:'manual',heroSplit:1,
    words:[{text:'Now',start:0,end:.14},{text:hindi,start:.14,end:.65}],
  }]);
  await openAccountPreview(page,captions);
  await page.getByLabel('Choose local video').setInputFiles(input);
  await expect(page.locator('.frame video')).toHaveAttribute('src',/^blob:/,{timeout:15_000});
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  await page.getByRole('button',{name:'Fire Burn',exact:true}).click();
  const button=await exportControls(page,'original','30');
  const pending=page.waitForEvent('download',{timeout:60_000});
  const start=performance.now();
  await button.click();
  const download=await pending;
  const exportMs=Math.round(performance.now()-start);
  expect(await download.failure()).toBeNull();
  const output=testInfo.outputPath('fire-4k.mp4');
  await download.saveAs(output);
  const info=JSON.parse((await media(ffprobe!,['-v','error','-select_streams','v:0','-show_entries',
    'stream=width,height,r_frame_rate','-of','json',output])).toString());
  expect(info.streams[0]).toEqual({width:2160,height:3840,r_frame_rate:'30/1'});
  const firePixels=async(time:number)=>{
    const bytes=await ff(['-ss',String(time),'-i',output,'-frames:v','1','-vf','scale=180:320',
      '-pix_fmt','rgb24','-f','rawvideo','pipe:1']);
    let count=0;
    for(let i=0;i<bytes.length;i+=3) if(bytes[i]>135 && bytes[i+1]>65) count++;
    return count;
  };
  const [settled,burning]=await Promise.all([firePixels(.3),firePixels(.55)]);
  expect(settled).toBeGreaterThan(10);
  expect(burning).toBeGreaterThan(0);
  expect(burning).toBeLessThan(settled);
  console.info(JSON.stringify({fire4kExportMs:exportMs}));
});
