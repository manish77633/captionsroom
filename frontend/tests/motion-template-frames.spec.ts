import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {expect,test} from '@playwright/test';
import {defaultStyle,type Caption} from '../../shared/editor';
import {subtitleFile} from '../../shared/subtitles';
import {templateCatalog} from '../../shared/templates';
import {copyCaptionFonts} from '../../worker/src/caption-fonts';
import {renderArguments,runMedia} from '../../worker/src/media';

const width=360,height=640;
const cue:Caption={id:'sample',text:'Demo क्षेत्र शब्द',start:.1,end:1.3,timingSource:'manual',tag:'callout',words:[
  {text:'Demo',start:.2,end:.5},{text:'क्षेत्र',start:.5,end:.8,emphasis:'soft'},{text:'शब्द',start:.8,end:1.2,emphasis:'strong'},
]};

for(const spec of templateCatalog){
  test(spec.name+' records three browser and 30 fps libass frame pairs',async({page},info)=>{
    const ffmpeg=process.env.TEST_FFMPEG_PATH;
    test.skip(!ffmpeg,'TEST_FFMPEG_PATH is required');
    test.setTimeout(90000);
    const folder=await mkdtemp(join(tmpdir(),'captionroom-motion-'));
    const target=resolve(info.config.rootDir,'../../audit/templates',spec.id);
    const signal=AbortSignal.timeout(75000);
    const ff=(args:string[])=>runMedia(ffmpeg!,['-nostdin','-hide_banner','-loglevel','error','-y',...args],folder,signal);
    const editor={style:{...defaultStyle,templateId:spec.id},captions:[cue]};
    try {
      await mkdir(target,{recursive:true});
      await writeFile(join(folder,'captions.ass'),subtitleFile('ass',editor,width,height));
      await copyCaptionFonts(folder);
      await ff(['-f','lavfi','-i',`color=black:size=${width}x${height}:rate=30`,'-t','1.5','-c:v','libx264','source.mp4']);
      await ff(renderArguments('source.mp4',width,height,'high',true));
      await page.addInitScript(value=>localStorage.setItem('captionroom-editor-mr-finance-demo-v2',JSON.stringify(value)),editor);
      await page.goto('/preview');
      const frame=page.locator('.monitor .frame');
      await page.addStyleTag({content:'.monitor .frame { background:black !important } .monitor .frame video { visibility:hidden !important }'});
      await page.evaluate(()=>document.fonts.ready);
      for(const [index,at] of [.3,.6,.9].entries()){
        await frame.locator('video').evaluate(async(video:HTMLVideoElement,time)=>{
          if(!video.readyState) await new Promise<void>(resolve=>video.addEventListener('loadedmetadata',()=>resolve(),{once:true}));
          video.currentTime=time;
        },at);
        const expected=spec.textCase==='uppercase'?cue.words![index].text.toUpperCase():cue.words![index].text;
        await expect(frame.locator('.caption-preview-word.is-current')).toHaveText(expected);
        await writeFile(join(folder,'browser.png'),await frame.screenshot());
        await ff(['-ss',String(at),'-i','render.mp4','-frames:v','1','export.png']);
        await ff(['-i','export.png','-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','export.raw']);
        const pixels=await readFile(join(folder,'export.raw'));
        const color=spec.colors.active.slice(1).match(/../g)!.map(channel=>parseInt(channel,16));
        let matching=0;
        for(let i=0;i<pixels.length;i+=3){
          if(color.every((value,j)=>Math.abs(pixels[i+j]-value)<32)) matching++;
        }
        expect(matching,'sample contains pixels near declared active color').toBeGreaterThan(5);
        await ff(['-i','browser.png','-i','export.png','-filter_complex',
          '[0:v]scale=360:640,setsar=1[b];[1:v]setsar=1[a];[b][a]hstack','-frames:v','1',join(target,'sample-'+(index+1)+'.png')]);
      }
    } finally {await rm(folder,{recursive:true,force:true});}
  });
}

test('gallery switching, keyboard navigation, seek and playback keep caption timestamps intact',async({page})=>{
  const editor={style:defaultStyle,captions:[cue]};
  await page.addInitScript(value=>localStorage.setItem('captionroom-editor-mr-finance-demo-v2',JSON.stringify(value)),editor);
  await page.goto('/preview');
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  const gallery=page.getByRole('region',{name:'Motion templates'});
  const first=gallery.getByRole('button',{name:'Pop Single',exact:true});
  await first.focus();
  await first.press('ArrowRight');
  await expect(gallery.getByRole('button',{name:'Karaoke Sweep',exact:true})).toBeFocused();
  for(let i=0;i<50;i++){
    await gallery.getByRole('button',{name:templateCatalog[i%10].name,exact:true}).click();
  }
  const stage=page.locator('.monitor .frame');
  const video=stage.locator('video');
  for(const rate of [1,1.5,2]){
    await video.evaluate(async(video:HTMLVideoElement,speed)=>{
      if(!video.readyState) await new Promise<void>(resolve=>video.addEventListener('loadedmetadata',()=>resolve(),{once:true}));
      video.playbackRate=speed;
      video.currentTime=.55;
    },rate);
    await expect(stage.locator('.caption-preview-word.is-current')).toHaveText('क्षेत्र');
    await video.evaluate((element:HTMLVideoElement)=>element.play());
    await gallery.getByRole('button',{name:'Karaoke Sweep',exact:true}).click();
    await video.evaluate((element:HTMLVideoElement)=>{element.pause();element.currentTime=.85;});
    await expect(stage.locator('.caption-preview-word.is-current')).toHaveText('शब्द');
  }
  await gallery.getByRole('button',{name:'Original grouping'}).click();
  await expect.poll(()=>page.evaluate(()=>{
    const value=localStorage.getItem('captionroom-editor-mr-finance-demo-v2');
    return value?JSON.parse(value).captions:null;
  })).toEqual([cue]);
});
