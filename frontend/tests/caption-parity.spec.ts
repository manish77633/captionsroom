import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { defaultStyle, type Editor } from '../../shared/editor';
import { captionPresentation, subtitleFile } from '../../shared/subtitles';
import { copyCaptionFonts } from '../../worker/src/caption-fonts';
import { renderArguments, runMedia } from '../../worker/src/media';

const ffmpeg=process.env.TEST_FFMPEG_PATH;
const width=360, height=640;
const editor:Editor={style:{...defaultStyle,outline:0,shadow:0},
  captions:[
    {id:'english',start:0,end:2,text:'The quick brown fox jumps over the lazy dog and takes the scenic route.',style:{x:.46,y:.35,font:'DejaVu Serif'}},
    {id:'hindi',start:2,end:4,text:'यह खूबसूरत नज़ारा याद रहेगा। हम कल फिर मिलेंगे।',style:{x:.58,y:.53}},
    {id:'hinglish',start:4,end:6,text:'यह scenic route Friday ko try करते हैं, फिर साथ चलेंगे।',style:{x:.52,y:.72,font:'DejaVu Sans'}},
  ]};

function visibleBounds(pixels:Buffer,w:number,h:number){
  let left=w,right=0,top=h,bottom=0;
  for(let i=0;i<pixels.length;i++) if(pixels[i]>150){
    const x=i%w,y=Math.floor(i/w);
    left=Math.min(left,x);right=Math.max(right,x);
    top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  expect(right).toBeGreaterThan(left);
  expect(bottom).toBeGreaterThan(top);
  return {x:(left+right)/2/w,y:(top+bottom)/2/h,width:(right-left)/w,height:(bottom-top)/h};
}

test('English, Hindi and Hinglish browser captions track the rendered MP4',async({page},testInfo)=>{
  test.skip(!ffmpeg,'Set TEST_FFMPEG_PATH to run the pixel comparison');
  const directory=await mkdtemp(join(tmpdir(),'captionroom-parity-'));
  const signal=AbortSignal.timeout(30000);
  const ff=(args:string[])=>runMedia(ffmpeg!,['-nostdin','-hide_banner','-loglevel','error','-y',...args],directory,signal);
  try {
    await writeFile(join(directory,'captions.ass'),subtitleFile('ass',editor,width,height));
    await copyCaptionFonts(directory);
    await ff(['-f','lavfi','-i',`color=black:size=${width}x${height}:rate=8`,'-t','6','-c:v','libx264','source.mp4']);
    await ff(renderArguments('source.mp4',width,height,'high',true));
    await page.addInitScript(value=>localStorage.setItem('captionroom-editor-mr-finance-demo-v2',JSON.stringify(value)),editor);
    await page.goto('/preview');
    const frame=page.locator('.monitor .frame');
    await page.addStyleTag({content:'.monitor .frame { background: black !important } .monitor .frame video { visibility: hidden !important }'});
    const video=frame.locator('video');
    await video.evaluate((element:HTMLVideoElement)=>element.readyState ? undefined :
      new Promise<void>((resolve,reject)=>{
        element.addEventListener('loadedmetadata',()=>resolve(),{once:true});
        element.addEventListener('error',()=>reject(new Error('Preview video metadata could not load')),{once:true});
      }));
    for(const caption of editor.captions){
      const position=caption.start+1;
      await video.evaluate((element:HTMLVideoElement,value)=>{element.currentTime=value;},position);
      const lines=frame.locator('.caption-copy-line');
      const presentation=captionPresentation(editor.style,caption,width,height);
      await expect(lines).toHaveText(presentation.lines.map(line=>line.map(word=>word.text).join(' ')));
      await page.evaluate(()=>document.fonts.ready.then(()=>true));
      const screenshot=await frame.screenshot();
      const imageWidth=screenshot.readUInt32BE(16), imageHeight=screenshot.readUInt32BE(20);
      await writeFile(join(directory,'browser.png'),screenshot);
      await ff(['-i','browser.png','-frames:v','1','-f','rawvideo','-pix_fmt','gray','browser.raw']);
      await ff(['-ss',String(position),'-i','render.mp4','-frames:v','1','-f','rawvideo','-pix_fmt','gray','render.raw']);
      const browser=visibleBounds(await readFile(join(directory,'browser.raw')),imageWidth,imageHeight);
      const render=visibleBounds(await readFile(join(directory,'render.raw')),width,height);
      await ff(['-ss',String(position),'-i','render.mp4','-frames:v','1','render.png']);
      await testInfo.attach(caption.id+' browser',{body:screenshot,contentType:'image/png'});
      await testInfo.attach(caption.id+' MP4',{path:join(directory,'render.png'),contentType:'image/png'});
      for(const axis of ['x','y','width','height'] as const){
        expect(Math.abs(browser[axis]-render[axis]),caption.id+' '+axis+' '+JSON.stringify({browser,render})).toBeLessThan(.025);
      }
    }
  } finally {await rm(directory,{recursive:true,force:true});}
});
