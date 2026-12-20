import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { defaultStyle, templates, type Caption } from '../../shared/editor.js';
import { subtitleFile } from '../../shared/subtitles.js';
import { copyCaptionFonts } from './caption-fonts.js';
import { renderArguments, runMedia, videoInputOptions, writeCaptionRenderFiles } from './media.js';

const ffmpeg=process.env.TEST_FFMPEG_PATH;
const ffprobe=process.env.TEST_FFPROBE_PATH;

it.skipIf(!ffmpeg)('keeps a long uppercase Liquid Glass caption inside its exported pill',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'captionroom-glass-width-'));
  const controller=new AbortController();
  const ff=(args:string[])=>runMedia(ffmpeg!,['-nostdin','-v','error','-y',...args],dir,controller.signal);
  const width=360,height=640;
  const preset=templates['Liquid Glass'];
  try{
    await copyCaptionFonts(dir);
    await ff(['-f','lavfi','-i',`color=black:s=${width}x${height}:r=25`,'-t','2.5','-c:v','libx264','source.mp4']);
    for(const {fontWeight,size} of [{fontWeight:500,size:5.2},{fontWeight:700,size:5.2},{fontWeight:700,size:14}] as const){
      const blur=await writeCaptionRenderFiles(dir,{style:{...preset,size,fontWeight,bold:fontWeight===700,textCase:'uppercase',
        glass:{...preset.glass,color:'#b00000',opacity:1,sheen:false,shadow:false,edge:0}},
        captions:[{id:'glass',start:0,end:2.5,text:'age jo batane vala hoon woh'}]},width,height);
      await ff(renderArguments('source.mp4',width,height,'high',true,false,false,undefined,1,blur));
      await ff(['-ss','1.84','-i','render.mp4','-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','frame.raw']);
      const pixels=await readFile(join(dir,'frame.raw'));
      const text:number[]=[],box:number[]=[];
      for(let y=550;y<602;y++){
        for(let x=0;x<width;x++){
          const offset=(y*width+x)*3;
          const [r,g,b]=pixels.subarray(offset,offset+3);
          if(Math.min(r,g,b)>150) text.push(x);
          if(r>110 && g<35 && b<35) box.push(x);
        }
      }
      expect(text.length).toBeGreaterThan(30);
      expect(box.length).toBeGreaterThan(300);
      expect(Math.min(...text)-Math.min(...box)).toBeGreaterThanOrEqual(8);
      expect(Math.max(...box)-Math.max(...text)).toBeGreaterThanOrEqual(8);
    }
  } finally {
    controller.abort();
    await rm(dir,{recursive:true,force:true});
  }
},30000);

it.skipIf(!ffmpeg || !ffprobe)('burns visible captions into an MP4 and preserves an audio stream',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'captionroom-media-test-'));
  const controller=new AbortController();
  const ff=(args:string[])=>runMedia(ffmpeg!,['-nostdin','-hide_banner','-loglevel','error','-y',...args],dir,controller.signal);
  try {
    await ff(['-f','lavfi','-i','color=black:size=180x320:rate=25','-f','lavfi','-i','sine=frequency=440',
      '-t','2','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','source.mp4']);
    const captions:Caption[]=[{id:'hello',start:.25,end:1.25,text:'Hello नमस्ते',timingSource:'manual',
      words:[{text:'Hello',start:.25,end:.6},{text:'नमस्ते',start:.75,end:1.15}],
      style:{highlightColor:'#00ff00',font:'DejaVu Serif'}}];
    await copyCaptionFonts(dir);
    await writeFile(join(dir,'captions.ass'),subtitleFile('ass',{captions,style:defaultStyle},180,320));
    await ff([...videoInputOptions,...renderArguments('source.mp4',180,320,'high',true)]);
    const output=JSON.parse(await runMedia(ffprobe!,['-v','error',...videoInputOptions,'-show_streams','-of','json','render.mp4'],dir,controller.signal));
    expect(output.streams).toEqual(expect.arrayContaining([
      expect.objectContaining({codec_name:'h264',codec_type:'video',width:180,height:320}),
      expect.objectContaining({codec_name:'aac',codec_type:'audio'}),
    ]));
    await ff(['-ss','0.5','-i','render.mp4','-frames:v','1','-f','rawvideo','-pix_fmt','gray','captioned.raw']);
    await ff(['-ss','1.5','-i','render.mp4','-frames:v','1','-f','rawvideo','-pix_fmt','gray','plain.raw']);
    const [captioned,plain]=await Promise.all(['captioned.raw','plain.raw'].map(file=>readFile(join(dir,file))));
    expect(captioned.some(pixel=>pixel>120)).toBe(true);
    expect(plain.some(pixel=>pixel>120)).toBe(false);
    const highlighted=async (time:string)=>{
      await ff(['-ss',time,'-i','render.mp4','-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','highlight.raw']);
      const pixels=await readFile(join(dir,'highlight.raw'));
      return Array.from({length:pixels.length/3},(_,i)=>i).filter(i=>pixels[i*3+1]>120 &&
        pixels[i*3+1]-Math.max(pixels[i*3],pixels[i*3+2])>35);
    };
    const english=await highlighted('0.4'), hindi=await highlighted('0.9');
    expect(english.length).toBeGreaterThan(10);
    expect(hindi.length).toBeGreaterThan(10);
    expect(await highlighted('0.65')).toHaveLength(0);
    expect(await highlighted('0.72')).toHaveLength(0);
    expect((await highlighted('0.76')).length).toBeGreaterThan(10);
    expect(english).not.toEqual(hindi);
    await ff([...videoInputOptions,...renderArguments('source.mp4',180,320,'high',true,false,false,undefined,2)]);
    const speedOutput=JSON.parse(await runMedia(ffprobe!,['-v','error',...videoInputOptions,
      '-show_entries','format=duration:stream=codec_type,duration','-of','json','render.mp4'],dir,controller.signal));
    expect(Number(speedOutput.format.duration)).toBeCloseTo(1,1);
    expect(speedOutput.streams.map((stream:{codec_type:string})=>stream.codec_type)).toEqual(['video','audio']);
    expect(await highlighted('0.36')).toHaveLength(0);
    expect((await highlighted('0.38')).length).toBeGreaterThan(10);
  } finally {
    controller.abort();
    await rm(dir,{recursive:true,force:true});
  }
},30000);

it.skipIf(!ffmpeg)('renders word and entrance animations at the expected media times',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'captionroom-appearance-test-'));
  const controller=new AbortController();
  const ff=(args:string[])=>runMedia(ffmpeg!,['-nostdin','-v','error','-y',...args],dir,controller.signal);
  const width=180,height=320;
  const captions:Caption[]=[
    {id:'reveal',start:0,end:1,text:'Amber Silk',timingSource:'manual',
      words:[{text:'Amber',start:.12,end:.4},{text:'Silk',start:.56,end:.95}],style:{appearance:'reveal'}},
    {id:'word',start:1,end:2,text:'Amber Silk',timingSource:'manual',
      words:[{text:'Amber',start:1.12,end:1.4},{text:'Silk',start:1.56,end:1.95}],style:{appearance:'word'}},
    {id:'fade',start:2,end:3,text:'Fade in',style:{appearance:'fade'}},
    {id:'rise',start:3,end:4,text:'Rise in',style:{appearance:'rise'}},
    {id:'drop',start:4,end:5,text:'Drop in',style:{appearance:'drop'}},
    {id:'float',start:5,end:6,text:'Fade and rise',style:{appearance:'float'}},
    {id:'pop',start:6,end:7,text:'Pop again',style:{appearance:'wordPop'}},
    {id:'spotlight',start:7,end:8,text:'Glow again',style:{appearance:'wordSpotlight',background:'#a8ffcf',backgroundOpacity:1}},
    {id:'pill',start:8,end:9,text:'Pill word',timingSource:'manual',
      words:[{text:'Pill',start:8.1,end:8.45},{text:'word',start:8.55,end:8.95}],
      style:{appearance:'wordPill',background:'#48a680',backgroundOpacity:.96}},
    {id:'zoom',start:9,end:10,text:'Zoom word',timingSource:'manual',
      words:[{text:'Zoom',start:9.1,end:9.45},{text:'word',start:9.55,end:9.95}],
      style:{appearance:'wordZoom'}},
    {id:'editorial',start:10,end:12,text:'Amber Silk',timingSource:'manual',
      words:[{text:'Amber',start:10.12,end:10.4},{text:'Silk',start:10.56,end:11}],
      style:templates['Editorial Word Rise']},
  ];
  try {
    await copyCaptionFonts(dir);
    await writeFile(join(dir,'captions.ass'),subtitleFile('ass',{captions,style:defaultStyle},width,height));
    await ff(['-f','lavfi','-i',`color=black:size=${width}x${height}:rate=25`,'-t','12',
      '-vf','ass=captions.ass:fontsdir=caption-fonts','-c:v','libx264','render.mp4']);
    const frame=async(time:string)=>{
      await ff(['-ss',time,'-i','render.mp4','-frames:v','1','-f','rawvideo','-pix_fmt','gray','frame.raw']);
      const pixels=await readFile(join(dir,'frame.raw'));
      let ink=0,top=height;
      for(let i=0;i<pixels.length;i++) if(pixels[i]>100){ink++;top=Math.min(top,Math.floor(i/width));}
      return {ink,top};
    };
    expect((await frame('0.04')).ink).toBe(0);
    const first=await frame('0.24');
    expect(first.ink).toBeGreaterThan(20);
    expect((await frame('0.72')).ink).toBeGreaterThan(first.ink+25);
    expect((await frame('1.48')).ink).toBe(0);
    expect((await frame('1.72')).ink).toBeGreaterThan(20);
    expect((await frame('2.04')).ink).toBeLessThan((await frame('2.28')).ink);
    expect((await frame('3.04')).top).toBeGreaterThan((await frame('3.28')).top+3);
    expect((await frame('4.04')).top).toBeLessThan((await frame('4.28')).top-3);
    expect((await frame('5.04')).ink).toBeLessThan((await frame('5.28')).ink);
    expect((await frame('6.52')).top).toBeGreaterThan((await frame('6.68')).top+3);
    const spotlightOnset=(await frame('7.52')).ink;
    expect(spotlightOnset).toBeGreaterThan(20);
    expect(spotlightOnset).toBe((await frame('7.68')).ink);
    expect((await frame('8.24')).ink).toBeGreaterThan(20);
    expect((await frame('9.12')).ink).toBeLessThan((await frame('9.32')).ink);
    expect((await frame('10.08')).ink).toBe(0);
    const editorialFirst=await frame('10.52');
    expect(editorialFirst.ink).toBeGreaterThan(15);
    expect((await frame('10.96')).ink).toBeGreaterThan(editorialFirst.ink+10);
    expect((await frame('11.72')).ink).toBe(0);
  } finally {
    controller.abort();
    await rm(dir,{recursive:true,force:true});
  }
},30000);

it.skipIf(!ffmpeg)('composites behind-subject captions with alphamerge and overlays emoji + b-roll media',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'captionroom-mask-test-'));
  const controller=new AbortController();
  const ff=(args:string[])=>runMedia(ffmpeg!,['-nostdin','-v','error','-y',...args],dir,controller.signal);
  const width=360,height=640;
  try{
    await copyCaptionFonts(dir);
    // Source: solid dark green/teal background so white behind-subject text clearly stands out
    await ff(['-f','lavfi','-i',`color=c=#082028:s=${width}x${height}:r=25`,'-t','2','-c:v','libx264','-pix_fmt','yuv420p','source.mp4']);
    // Mask: solid white bar in center (subject) and black on left/right (background)
    await ff(['-f','lavfi','-i',`color=c=black:s=${width}x${height}:r=25`,'-vf',`drawbox=x=120:y=0:w=120:h=${height}:color=white:t=fill`,'-t','2','-c:v','libx264','-pix_fmt','yuv420p','mask.mp4']);
    // Tiny solid red B-Roll image overlay placed in top-right corner
    await ff(['-f','lavfi','-i','color=c=#e01010:s=120x120','-frames:v','1','broll.png']);
    // Tiny solid yellow emoji stand-in PNG placed near top-center
    await ff(['-f','lavfi','-i','color=c=#ffaa00:s=64x64','-frames:v','1','emoji.png']);
    const editor={
      style:{...templates['Behind Subject'],size:13,y:.5},
      captions:[{id:'m1',start:0,end:2,text:'HELLO WORLD',style:{color:'#ffffff',highlightColor:'#ffffff'}}],
    };
    await writeCaptionRenderFiles(dir,editor,width,height);
    const args=renderArguments('source.mp4',width,height,'high',true,true,false,undefined,1,[],undefined,undefined,false,{
      subjectMask:'mask.mp4',
      hasBehind:true,
      overlays:[
        {file:'broll.png',start:0,end:2,x:220,y:20,width:100,height:100,kind:'image'},
        {file:'emoji.png',start:0.5,end:1.5,x:148,y:200,width:64,height:64,kind:'emoji'},
      ],
    });
    await ff(args);
    await ff(['-ss','1.0','-i','render.mp4','-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','frame.raw']);
    const pixels=await readFile(join(dir,'frame.raw'));
    const px=(x:number,y:number)=>{const o=(y*width+x)*3;return [pixels[o],pixels[o+1],pixels[o+2]];};
    // Center band (x in 135..225, y in 270..370) is masked as foreground -> NO bright white caption pixels
    let centerWhite=0,sideWhite=0;
    for(let y=270;y<370;y++){
      for(let x=135;x<225;x++){const [r,g,b]=px(x,y);if(r>180&&g>180&&b>180) centerWhite++;}
      for(let x=20;x<115;x++){const [r,g,b]=px(x,y);if(r>180&&g>180&&b>180) sideWhite++;}
      for(let x=245;x<340;x++){const [r,g,b]=px(x,y);if(r>180&&g>180&&b>180) sideWhite++;}
    }
    expect(centerWhite).toBe(0);
    expect(sideWhite).toBeGreaterThan(20);
    // B-roll red square visible at (270, 70)
    const [br,bg,bb]=px(270,70);
    expect(br).toBeGreaterThan(180);
    expect(bg).toBeLessThan(60);
    expect(bb).toBeLessThan(60);
    // Emoji yellow square visible at (180, 232)
    const [er,eg,eb]=px(180,232);
    expect(er).toBeGreaterThan(180);
    expect(eg).toBeGreaterThan(120);
    expect(eb).toBeLessThan(60);
  } finally {
    controller.abort();
    await rm(dir,{recursive:true,force:true});
  }
},30000);


