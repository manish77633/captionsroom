import {readFileSync} from 'node:fs';
import { expect,test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {fixtureProjectId,openAccountPreview} from './account-preview-fixture';

const probe=process.env.TEST_FFPROBE_PATH;
const ffmpeg=process.env.TEST_FFMPEG_PATH;
const speechSample=fileURLToPath(new URL('../public/videos/finance-0.mp4',import.meta.url));

test('a saved draft accepts a replacement video and retains its timed subtitles',async({page})=>{
  const id='0123456789abcdef01234567';
  const cue={id:'original',start:1,end:4,text:'Keep these draft subtitles'};
  let draft={revision:2,localMediaKey:id+':v1:'+'a'.repeat(64),
    editor:{style:{font:'Figtree',size:5,color:'#ffffff',outlineColor:'#111111',background:'#111111',backgroundOpacity:0,
      opacity:1,x:.5,y:.9,outline:0,shadow:0,bold:false,italic:false,alignment:'center'},captions:[cue]}};
  await page.route('**/api/tab/*/projects/'+id,route=>route.fulfill({json:{
    id,name:'Saved draft',accountPreview:true,previewOwner:id,uploaded:false,video:null,...draft,
  }}));
  await page.route('**/api/tab/*/projects/'+id+'/local-editor',async route=>{
    const payload=route.request().postDataJSON();
    expect(payload.revision).toBe(2);
    expect(payload.editor.captions).toEqual([cue]);
    expect(payload.mediaKey).not.toBe(draft.localMediaKey);
    draft={revision:3,localMediaKey:payload.mediaKey,editor:payload.editor};
    await route.fulfill({json:{revision:3}});
  });
  await page.goto('/editor/'+id);
  await expect(page.getByRole('button',{name:'Choose video and keep subtitles'})).toBeVisible();
  const input=page.getByLabel('Choose local video');
  await input.setInputFiles(fileURLToPath(new URL('../public/videos/template-portrait.mp4',import.meta.url)));
  await expect(page.getByText(/Choose a video at least that long/)).toBeVisible();
  await input.setInputFiles(speechSample);
  await expect(page.locator('.compact-caption').first()).toHaveAttribute('data-caption-text',cue.text);
  await page.reload();
  await expect(page.locator('.compact-caption').first()).toHaveAttribute('data-caption-text',cue.text);
  const dialog=page.getByRole('dialog',{name:'Replace video'});
  for(const width of [1440,360]){
    await page.setViewportSize({width,height:800});
    await page.getByRole('button',{name:'Replace video',exact:true}).click();
    for(const name of ['Replace and keep subtitles','Save draft and continue','Discard project','Cancel']){
      await expect(dialog.getByRole('button',{name,exact:true})).toBeVisible();
    }
    expect(await dialog.evaluate(node=>node.scrollWidth<=node.clientWidth && node.scrollHeight<=node.clientHeight)).toBe(true);
    await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
  }
});

test('the landing page leads to signup and account recovery',async({page})=>{
  await page.goto('/');
  await expect(page.getByRole('heading',{level:1})).toBeVisible();
  await page.getByRole('link',{name:'Start captioning',exact:true}).first().click();
  await expect(page.getByRole('heading',{name:'Create your account'})).toBeVisible();
  await expect(page.getByLabel('Email')).toBeVisible();
  await page.getByRole('link',{name:'Back to log in'}).click();
  await page.getByRole('link',{name:'Forgot password?'}).click();
  await expect(page.getByRole('heading',{name:'Reset your password'})).toBeVisible();
});

test('the landing page fits a mobile viewport',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await expect(page.getByRole('heading',{level:1})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

});

test('the signed-in Captioner homepage shows Dashboard and Open Studio on mobile',async({page})=>{
  await page.setViewportSize({width:320,height:720});
  await page.route('**/api/account',route=>route.fulfill({json:{role:'user'}}));
  await page.goto('/');
  const header=page.getByRole('banner');
  const dashboard=header.getByRole('link',{name:'Dashboard',exact:true});
  await expect(dashboard).toHaveAttribute('href','/dashboard');
  await expect(dashboard).toBeInViewport({ratio:1});
  const studio=header.getByRole('link',{name:'Open Studio',exact:true});
  await expect(studio).toHaveAttribute('href','/studio');
  await expect(studio).toBeInViewport({ratio:1});
  await expect(header.getByRole('link',{name:'Sign in',exact:true})).toHaveCount(0);
  expect(await header.evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true);
});

test('the public editor edits, styles, saves and exports sample captions',async({page})=>{
  await page.goto('/');
  await page.getByRole('link',{name:'Try sample editor',exact:true}).first().click();
  await expect(page).toHaveURL(/\/preview$/);
  await expect(page.locator('.frame video')).toHaveAttribute('src','/mr-finance-demo.mp4');
  await expect(page.locator('.compact-caption')).toHaveCount(28);
  const transport=page.getByRole('group',{name:'Playback',exact:true});
  await expect(transport.getByRole('button',{name:/^(Play|Pause)$/})).toBeVisible();
  if(await transport.getByRole('button',{name:'Pause',exact:true}).count()) await transport.getByRole('button',{name:'Pause',exact:true}).click();
  await transport.getByRole('button',{name:'Play',exact:true}).click();
  await expect.poll(()=>page.locator('.frame video').evaluate((video:HTMLVideoElement)=>video.currentTime)).toBeGreaterThan(0);
  await transport.getByRole('button',{name:'Pause',exact:true}).click();
  await page.locator('.frame video').evaluate((video:HTMLVideoElement)=>{video.currentTime=0;});
  await page.locator('.compact-caption').first().getByRole('button',{name:'Edit line or word style'}).click();
  const firstCaption=page.getByRole('textbox',{name:'Caption text'});
  await firstCaption.fill('Take the winding road.');
  await expect(page.locator('.frame .video-caption')).toContainText('Take the winding road.',{useInnerText:true});
  await page.getByRole('button',{name:/^templates$/i}).click();
  await page.getByRole('button',{name:'Classic',exact:true}).click();
  await page.getByRole('button',{name:'Export',exact:true}).click();
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'SRT',exact:true}).click();
  expect((await download).suggestedFilename()).toMatch(/\.srt$/);
  await expect(page.getByText('Saved on this device',{exact:true})).toBeVisible();
  await page.reload();
  await expect(page.locator('.compact-caption').first()).toHaveAttribute('data-caption-text','Take the winding road.');
});

test('a real video opens in an account project and accepts manual captions',async({page})=>{
  await openAccountPreview(page);
  await page.getByLabel('Choose local video').setInputFiles(speechSample);
  await expect(page.getByRole('button',{name:'Replace video'})).toBeEnabled();
  await expect(page.locator('.frame video')).toHaveAttribute('src',/^blob:/);
  await page.getByRole('button',{name:'Add',exact:true}).click();
  await page.locator('.compact-caption').first().getByRole('button',{name:'Edit line or word style'}).click();
  await page.getByRole('textbox',{name:'Caption text'}).fill('Caption from an uploaded clip');
  await expect(page.locator('.frame .video-caption')).toContainText('Caption from an uploaded clip',{useInnerText:true});
  await page.getByRole('button',{name:'Text',exact:true}).click();
  await page.getByRole('combobox',{name:/^Font family/}).selectOption('Poppins');
  const originalSource=await page.locator('.frame video').getAttribute('src');
  await page.getByLabel('Choose local video').setInputFiles(speechSample);
  await expect(page.locator('.frame video')).not.toHaveAttribute('src',originalSource!);
  await expect(page.getByRole('button',{name:'Replace video'})).toBeEnabled();
  await expect(page.locator('.compact-caption')).toHaveAttribute('data-caption-text','Caption from an uploaded clip');
  await page.reload();
  await expect(page.locator('.frame video')).toHaveAttribute('src',/^blob:/);
  await expect(page.locator('.compact-caption')).toHaveAttribute('data-caption-text','Caption from an uploaded clip');
  await page.getByRole('button',{name:'Text',exact:true}).click();
  await expect(page.getByRole('combobox',{name:/^Font family/})).toHaveValue('Poppins');
  await page.locator('.preview-toolbar').getByRole('button',{name:'Remove video',exact:true}).click();
  await page.reload();
  await expect(page.locator('.frame video')).toHaveCount(0);
});

for(const action of ['Replace video','Generate']){
  test('demo '+action+' opens login without a file picker or generation',async({page})=>{
    await page.goto('/preview');
    await expect(page.getByLabel('Choose local video')).toHaveCount(0);
    await page.getByRole('button',{name:action,exact:true}).click();
    await expect(page).toHaveURL(/\/login\?returnTo=%2Fstudio$/);
    await expect(page.getByText('Log in or create an account to use your own video and generate subtitles.')).toBeVisible();
    await expect(page.getByRole('link',{name:'Create an account'})).toHaveAttribute('href','/signup?returnTo=%2Fstudio');
  });
}

test('the local upload exports a real MP4 with an audio stream',async({page})=>{
  test.setTimeout(60_000);
  test.skip(!process.env.PLAYWRIGHT_EXISTING_URL || !probe || !ffmpeg,'Requires the local FFmpeg renderer and FFprobe.');
  await page.route('**/api/tab/*/projects/'+fixtureProjectId+'/local-exports?*',async route=>{
    const port=process.env.LOCAL_PREVIEW_PORT??'5001';
    const token=readFileSync(new URL('../../storage/local-render-access-'+port,import.meta.url),'utf8');
    const response=await route.fetch({url:new URL('/api/local-preview/render',route.request().url()).href,
      headers:{...route.request().headers(),'x-captionroom-render-access':token}});
    await route.fulfill({response});
  });
  await openAccountPreview(page);
  await page.getByLabel('Choose local video').setInputFiles(speechSample);
  await expect(page.locator('.frame video')).toHaveAttribute('src',/^blob:/);
  await page.getByRole('button',{name:'Add',exact:true}).click();
  await page.locator('.compact-caption').first().getByRole('button',{name:'Edit line or word style'}).click();
  await page.getByRole('textbox',{name:'Caption text'}).fill('Captionroom audio test');
  await page.getByRole('button',{name:'Text',exact:true}).click();
  await page.getByLabel('Find a font').fill('poppins');
  await page.getByRole('combobox',{name:/^Font family/}).selectOption('Poppins');
  await page.getByRole('combobox',{name:/^Font face/}).selectOption('600');
  const fontSize=page.getByRole('spinbutton',{name:'Font size (px)',exact:true});
  await fontSize.fill('36');
  await fontSize.press('Enter');
  await expect(fontSize).toHaveValue('36');
  const xPosition=page.getByRole('spinbutton',{name:'X position (%)',exact:true});
  await xPosition.fill('45');
  await xPosition.press('Enter');
  await expect(xPosition).toHaveValue('45');
  await expect(page.locator('.frame .video-caption')).toHaveCSS('font-weight','600');
  await page.getByRole('switch',{name:'Glow',exact:true}).check();
  await page.getByRole('switch',{name:'3D depth',exact:true}).check();
  await expect(page.locator('.frame .video-caption')).not.toHaveCSS('text-shadow','none');
  const source=await page.locator('.frame video').getAttribute('src');
  const {stdout:wav}=await promisify(execFile)(ffmpeg!,['-v','error','-f','lavfi','-i','sine=frequency=640:duration=2','-f','wav','pipe:1'],{encoding:'buffer'});
  await page.getByLabel('Choose audio track').setInputFiles({name:'replacement.wav',mimeType:'audio/wav',buffer:wav});
  await expect(page.getByText('replacement.wav',{exact:true})).toBeAttached();
  await expect(page.locator('.frame video')).not.toHaveAttribute('src',source!);
  const originalSource=await page.locator('.frame video').getAttribute('src');
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(page.locator('.frame video')).toHaveAttribute('src',source!);
  await page.getByRole('button',{name:'Redo',exact:true}).click();
  await expect(page.locator('.frame video')).toHaveAttribute('src',originalSource!);
  await page.locator('.timeline-lane-labels').getByText('Audio',{exact:true}).hover();
  await page.getByRole('button',{name:'Remove audio track'}).click();
  await expect(page.locator('.timeline-audio-lane')).toHaveCount(0);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(page.locator('.timeline-audio-lane')).toHaveCount(1);
  await page.getByRole('button',{name:'Redo',exact:true}).click();
  await expect(page.locator('.timeline-audio-lane')).toHaveCount(0);
  await page.getByRole('button',{name:'Restore audio',exact:true}).click();
  await expect(page.locator('.timeline-audio-lane')).toHaveCount(1);
  await page.getByRole('button',{name:'AI Audio',exact:true}).click();
  await page.getByRole('button',{name:'Clean audio',exact:true}).click();
  await expect(page.getByText('Cleaned audio is active in preview and MP4 export.')).toBeVisible();
  await expect(page.locator('.frame video')).not.toHaveAttribute('src',originalSource!);
  await page.getByRole('button',{name:'Use original audio',exact:true}).click();
  await expect(page.locator('.frame video')).toHaveAttribute('src',originalSource!);
  await page.getByRole('button',{name:'Use cleaned audio',exact:true}).click();
  await page.locator('.inspector').getByRole('button',{name:'Edit',exact:true}).click();
  await page.getByRole('button',{name:'Rotate right 90 degrees'}).click();
  await page.getByRole('button',{name:'Horizontal',exact:true}).click();
  for(const [field,value] of [['Crop left (%)','15'],['Softness (px)','2'],['Rounded (px)','6'],['Opacity (%)','80'],['Volume (%)','55']]){
    const input=page.getByRole('spinbutton',{name:field,exact:true});
    await input.fill(value);
    await input.press('Enter');
  }
  await expect(page.locator('.video-picture')).toHaveCSS('opacity','0.8');
  await expect(page.locator('.frame video')).toHaveJSProperty('volume',.55);
  await page.getByRole('button',{name:'Export',exact:true}).click();
  const downloadPromise=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download captioned MP4'}).click();
  const download=await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/-captioned\.mp4$/);
  const downloadedFile=await download.path();
  expect(downloadedFile).toBeTruthy();
  const {stdout}=await promisify(execFile)(probe!,['-v','error','-show_entries','stream=codec_name,codec_type:format=duration','-of','json',downloadedFile!]);
  const {streams,format}=JSON.parse(stdout);
  expect(Number(format.duration)).toBeGreaterThan(7.5);
  expect(streams).toEqual(expect.arrayContaining([
    {codec_type:'video',codec_name:'h264'},{codec_type:'audio',codec_name:'aac'},
  ]));
  await page.getByRole('button',{name:'Close export',exact:true}).click();
  await page.getByRole('button',{name:'Remove video track'}).click();
  await expect(page.locator('.frame video')).toHaveCount(0);
});



test('the landing hero embeds an independent light editor with Roman captions and real waveform',async({page})=>{
  await page.goto('/');
  const hero=page.getByRole('region',{name:'Interactive Captionroom editor'});
  await expect(hero.locator('.workspace-light')).toBeVisible();
  for(const [name,key] of [['Resize editing rail','Home'],['Resize inspector panel','Home'],['Resize caption list','End']]){
    const divider=hero.getByRole('separator',{name,exact:true});
    await divider.press(key);
    await expect.poll(()=>divider.evaluate((element,bound)=>element.getAttribute('aria-valuenow')===element.getAttribute(bound),key==='Home'?'aria-valuemin':'aria-valuemax')).toBe(true);
  }
  const tracks=hero.locator('.timeline');
  for(const lane of ['.timeline-video-lane','.timeline-audio-lane']){
    expect(await tracks.evaluate((element,selector)=>{
      const bounds=element.getBoundingClientRect();
      const track=element.querySelector(selector)!.getBoundingClientRect();
      return track.height>0 && track.top>=bounds.top && track.bottom<=bounds.bottom;
    },lane)).toBe(true);
  }
  const tabs=hero.locator('.inspector-tabs');
  expect(await tabs.evaluate(element=>Array.from(element.querySelectorAll('button span')).every(label=>{
    const bounds=label.getBoundingClientRect();
    const button=label.closest('button')!.getBoundingClientRect();
    return bounds.left>=button.left && bounds.right<=button.right;
  }))).toBe(true);
  await expect(hero.locator('.compact-caption').first()).toHaveAttribute('data-caption-text',/apna ghar kharidne ka dream/i);
  await expect(hero.locator('.compact-caption').first()).not.toHaveAttribute('data-caption-text',/[\u0900-\u097f]/u);
  await expect(hero.getByRole('img',{name:'Audio waveform'}).locator('path')).toHaveAttribute('d',/^M/);
  const video=hero.locator('.frame video');
  await video.click();
  await expect.poll(()=>video.evaluate((element:HTMLVideoElement)=>element.currentTime)).toBeGreaterThan(0);
  await hero.getByRole('button',{name:'Pause',exact:true}).click();
  await hero.locator('.compact-caption').first().getByRole('button',{name:'Edit line or word style'}).click();
  await hero.getByRole('textbox',{name:'Caption text'}).fill('Apna dream ghar.');
  await expect(hero.locator('.frame .video-caption')).toContainText('Apna dream ghar.',{useInnerText:true});
  await hero.getByRole('button',{name:/^templates$/i}).click();
  await hero.getByRole('button',{name:'Liquid Glass',exact:true}).click();
  await expect(hero.getByRole('region',{name:'Liquid Glass settings'})).toBeVisible();
  await page.goto('/preview');
  await expect(page.locator('.compact-caption').first()).toHaveAttribute('data-caption-text',/[\u0900-\u097f]/u);
});
