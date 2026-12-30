import { expect,test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import {fileURLToPath} from 'node:url';
import {fixtureProjectId,openAccountPreview} from './account-preview-fixture';
import { defaultStyle,estimateWordTimings,templates,type Caption,type Editor } from '../../shared/editor';
import { subtitleFile } from '../../shared/subtitles';

const demoCaptions:Caption[]=JSON.parse(readFileSync(new URL('../app/preview/demo-captions.json',import.meta.url),'utf8'));

const fixtureCaptions:Caption[]=[
  {id:'en',start:0,end:2.5,text:'Take the scenic route.'},
  {id:'hi',start:2.5,end:5.1,text:'यह नज़ारा याद रहेगा।'},
  {id:'roman',start:5.1,end:8,text:'Yeh view yaad rahega.'},
].map(caption=>({...caption,words:estimateWordTimings(caption),timingSource:'estimated'}));

test('caption row edit icon opens per-line style controls, tracks overrides, and resets cleanly',async({page})=>{
  const key='captionroom-editor-mr-finance-demo-v2';
  const original:Editor={style:defaultStyle,captions:fixtureCaptions};
  await page.addInitScript(({key,original})=>{
    if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(original));
  },{key,original});
  await page.goto('/preview');
  await expect(page.locator('.frame .video-caption')).toBeVisible();
  const second=page.locator('.caption-item').nth(1);
  const editButton=second.getByRole('button',{name:'Edit line or word style',exact:true});
  await expect(editButton).toBeVisible();
  await editButton.click();
  const settings=page.getByRole('region',{name:'Caption settings'});
  await expect(settings.locator('details.caption-row-style')).toHaveAttribute('open','');
  await settings.getByRole('button',{name:'Italic',exact:true}).click();
  await expect(editButton).toHaveAttribute('data-active','true');
  await settings.getByLabel('Line template').selectOption('builtin:Crimson kinetic');
  await expect(settings.getByLabel('Line template')).toHaveValue('builtin:Crimson kinetic');
  const readSaved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!) as Editor,key);
  await expect.poll(async()=>(await readSaved()).captions[1].builtInTemplate).toBe('Crimson kinetic');
  expect((await readSaved()).captions[0].builtInTemplate).toBeUndefined();
  expect((await readSaved()).captions[2].builtInTemplate).toBeUndefined();
  await expect(settings.getByRole('heading',{name:'Text and style'})).toBeVisible();
  await expect(settings.getByRole('button',{name:'Reset line style',exact:true})).toBeVisible();
  await settings.getByRole('button',{name:'Reset line style',exact:true}).click();
  await expect(editButton).toHaveAttribute('data-active','false');
  await settings.getByRole('button',{name:'Close caption settings',exact:true}).click();
  await expect(editButton).toHaveAttribute('aria-expanded','false');
  await expect(settings.locator('details.caption-row-style')).toHaveCount(0);
});

test('whole-project template replaces older line templates in preview and subtitle export',async({page})=>{
  const key='captionroom-editor-mr-finance-demo-v2';
  const original:Editor={style:defaultStyle,captions:fixtureCaptions.map((cue,index)=>index===1
    ? {...cue,style:{...templates['Crimson kinetic'],x:.6},builtInTemplate:'Crimson kinetic'}:cue)};
  await page.addInitScript(({key,original})=>{
    if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(original));
  },{key,original});
  await page.goto('/preview');
  await page.locator('.caption-time-link').nth(1).click();
  await expect(page.getByLabel('Apply styles to')).toHaveValue('all');
  await page.getByRole('button',{name:'Shadow plate',exact:true}).click();
  const inspectorBody=page.locator('.inspector-body');
  await inspectorBody.evaluate(body=>{body.scrollTop=0;});
  await expect(page.getByLabel('Apply styles to')).toBeInViewport({ratio:1});
  await inspectorBody.evaluate(body=>{body.scrollTop=body.scrollHeight;});
  await expect(page.getByLabel('Apply styles to')).not.toBeInViewport();
  await expect(page.getByRole('button',{name:'Templates',exact:true})).toBeInViewport();
  const readSaved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!) as Editor,key);
  await expect.poll(async()=>(await readSaved()).builtInTemplate).toBe('Shadow plate');
  const saved=await readSaved();
  const expected=fixtureCaptions;
  expect(saved.style).toMatchObject(templates['Shadow plate']);
  expect(saved.captions).toEqual(expected);
  const ass=subtitleFile('ass',saved,1080,1920);
  const styleRows=ass.split('\n').filter(line=>line.startsWith('Style: '));
  expect(styleRows.length).toBeGreaterThan(0);
  for(const row of styleRows) expect(row.split(',')[1]).toBe('Poppins SemiBold');
  expect(ass).not.toContain('Barlow Condensed');
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect.poll(async()=>(await readSaved()).captions).toEqual(original.captions);
  await page.getByRole('button',{name:'Redo',exact:true}).click();
  await expect.poll(async()=>(await readSaved()).captions).toEqual(expected);
  await page.reload();
  for(const cue of fixtureCaptions){
    await page.locator('.frame video').evaluate((video:HTMLVideoElement,time)=>{video.pause();video.currentTime=time;},cue.end-.1);
    const overlay=page.locator('.frame .video-caption');
    await expect(overlay).toContainText(cue.text.split(' ').at(-1)!);
    await expect(overlay).toHaveCSS('font-family',/^Poppins,/);
    await expect(overlay).toHaveCSS('color','rgb(245, 246, 240)');
  }
});

test('caption tools edit word timing, scope styles, and split on word boundaries',async({page})=>{
  await page.addInitScript(value=>localStorage.setItem('captionroom-editor-mr-finance-demo-v2',JSON.stringify(value)),
    {style:{...defaultStyle,highlightColor:'#dcfa7b'},captions:fixtureCaptions});
  await page.goto('/preview');
  await expect(page.locator('.frame .video-caption')).toBeVisible();
  const cue=page.locator('.caption-item').first();
  await cue.getByRole('button',{name:'00:00.00',exact:true}).click();
  await cue.getByRole('button',{name:'Caption timing',exact:true}).click();
  const timing=page.getByRole('region',{name:'Caption settings'});
  await timing.getByText(/^Word timing/).click();
  await expect(timing.getByText(/Estimated/)).toBeVisible();
  const firstEnd=timing.getByRole('spinbutton',{name:'End of Take 1'});
  await firstEnd.fill('0.7');
  await firstEnd.press('Enter');
  await expect(timing.getByText(/Manually adjusted/)).toBeVisible();
  await expect(timing.getByRole('spinbutton',{name:'Start of the 2'})).toHaveValue('0.7');
  await timing.getByRole('button',{name:'scenic',exact:true}).click();
  await expect(page.locator('.frame .caption-preview-word.is-current')).toHaveText('scenic');

  await page.getByRole('button',{name:'Text',exact:true}).click();
  await page.getByLabel('Apply styles to').selectOption('selected');
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  await page.getByRole('button',{name:'Editorial',exact:true}).click();
  await expect(page.getByText(/Caption style override/)).toBeVisible();
  await expect(page.getByText(/^Word timing/)).toHaveCount(0);
  await expect(page.locator('.compact-caption')).toHaveCount(3);
  await cue.getByRole('button',{name:'00:00.00',exact:true}).click();

  await page.getByText('Timing tools',{exact:true}).click();
  await page.getByText('Split by limits',{exact:true}).click();
  await page.getByLabel('Max words').fill('2');
  await page.getByRole('button',{name:'Split selected',exact:true}).click();
  const captions=page.locator('.compact-caption');
  await expect(captions).toHaveCount(4);
  await expect(captions.nth(0)).toHaveAttribute('data-caption-text','Take the');
  await expect(captions.nth(1)).toHaveAttribute('data-caption-text','scenic route.');
  await expect(page.getByRole('img',{name:'Video filmstrip'})).toBeVisible();
  await expect(page.getByRole('img',{name:'Audio waveform'})).toBeVisible();
});

test('on-video caption edits, safe areas, word timeline and template search work together',async({page})=>{
  await page.addInitScript(value=>localStorage.setItem('captionroom-editor-mr-finance-demo-v2',JSON.stringify(value)),
    {style:{...defaultStyle,highlightColor:'#dcfa7b'},captions:fixtureCaptions});
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/preview');
  const overlay=page.locator('.frame .video-caption');
  await expect(overlay).toBeVisible();
  const left=await overlay.evaluate(node=>node.style.left);
  const bounds=(await overlay.boundingBox())!;
  await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
  await page.mouse.down();
  await page.mouse.move(bounds.x+bounds.width/2+24,bounds.y+bounds.height/2-12,{steps:4});
  await page.mouse.up();
  await expect(overlay).not.toHaveCSS('left',left);
  const draggedLeft=await overlay.evaluate(node=>node.style.left);
  await overlay.focus();
  await overlay.press('ArrowLeft');
  await expect(overlay).not.toHaveCSS('left',draggedLeft);
  await expect(page.getByRole('button',{name:'Resize caption'})).toBeVisible();
  const size=await overlay.evaluate(node=>node.style.fontSize);
  await page.getByRole('button',{name:'Resize caption'}).press('ArrowRight');
  await expect(overlay).not.toHaveCSS('font-size',size);
  await overlay.press('Enter');
  await page.getByRole('textbox',{name:'Edit caption on video'}).fill('A better subtitle');
  await page.getByRole('button',{name:'Apply',exact:true}).click();
  await expect(page.locator('.compact-caption').first()).toHaveAttribute('data-caption-text','A better subtitle');
  const safeView=page.getByRole('button',{name:'Safe View',exact:true});
  await safeView.click();
  await expect(page.locator('.safe-guide')).toHaveAttribute('data-profile','reels');
  await page.getByRole('button',{name:'Safe View presets'}).click();
  await page.getByRole('button',{name:'YouTube Shorts',exact:true}).click();
  await expect(page.locator('.safe-guide')).toHaveAttribute('data-profile','shorts');
  await safeView.click();
  await expect(page.locator('.safe-guide')).toHaveCount(0);
  await safeView.click();
  await expect(page.locator('.safe-guide')).toHaveAttribute('data-profile','shorts');
  await page.getByRole('button',{name:'Playback volume',exact:true}).click();
  await page.getByRole('slider',{name:'Preview volume',exact:true}).fill('35');
  await expect(page.locator('.frame video')).toHaveJSProperty('volume',.35);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('slider',{name:'Preview volume',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Word',exact:true}).click();
  await expect(page.locator('.timeline-caption-lane').getByRole('button',{name:'better',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  await page.getByLabel('Find a template').fill('mint');
  await expect(page.locator('[aria-label="Caption presets"]').getByRole('button')).toHaveCount(1);
  await page.getByRole('button',{name:'Mint punch',exact:true}).click();
  await page.getByRole('button',{name:'Animation',exact:true}).click();
  await page.getByRole('button',{name:'Words',exact:true}).click();
  await expect(page.getByLabel('Appearance')).toHaveValue('word');
  await page.getByRole('button',{name:'Text',exact:true}).click();
  await page.getByRole('group',{name:'Text categories'}).getByRole('button',{name:'Layout',exact:true}).click();
  await page.getByRole('button',{name:'Uppercase',exact:true}).click();
  await page.getByRole('button',{name:'Underline',exact:true}).click();
  await expect(overlay).toContainText('BETTER');
  await page.getByRole('button',{name:'Capitalize first letter',exact:true}).click();
  await expect(overlay).toContainText('better');
  await expect(page.locator('.compact-caption').first()).toHaveAttribute('data-caption-text','A better subtitle');
  const pane=page.locator('.captions .pane-body');
  await expect(pane).toBeVisible();
  expect(await pane.evaluate(node=>Math.abs(node.getBoundingClientRect().bottom-node.parentElement!.getBoundingClientRect().bottom))).toBeLessThan(3);
});

test('the inspector saves a custom preset and exports the selected transitions',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/preview');
  await page.getByRole('button',{name:'Text',exact:true}).click();
  await page.getByRole('combobox',{name:'Font family',exact:true}).selectOption('Instrument Serif');
  await page.getByRole('group',{name:'Text categories'}).getByRole('button',{name:'Layout',exact:true}).click();
  const spacing=page.getByRole('spinbutton',{name:'Letter spacing (px)',exact:true});
  await spacing.fill('3');
  await spacing.press('Enter');
  await expect(page.locator('.frame .video-caption')).not.toHaveCSS('letter-spacing','0px');
  await page.getByRole('button',{name:'Animation',exact:true}).click();
  await page.getByRole('button',{name:'Slide left',exact:true}).click();
  await page.getByRole('button',{name:/^Hold/}).click();
  await page.getByRole('button',{name:'Pulse',exact:true}).click();
  await page.getByRole('button',{name:/^Out/}).click();
  await page.getByRole('button',{name:'Fade',exact:true}).click();
  await page.getByRole('button',{name:'Text',exact:true}).click();
  await page.getByLabel('Preset actions',{exact:true}).click();
  await page.getByRole('button',{name:'Save preset',exact:true}).click();
  const presetDialog=page.getByRole('dialog',{name:'Save preset'});
  await presetDialog.getByLabel('Preset name').fill('Studio test');
  await presetDialog.getByRole('button',{name:'Save preset',exact:true}).click();
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  await expect(page.getByRole('button',{name:'Studio test',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Studio test',exact:true}).click();
  await expect(page.getByRole('button',{name:'Studio test',exact:true})).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button',{name:'Export',exact:true}).click();
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'ASS',exact:true}).click();
  const {readFile}=await import('node:fs/promises');
  const ass=await readFile((await (await download).path())!,'utf8');
  expect(ass).toContain('Instrument Serif');
  expect(ass).toContain('\\move(');
  expect(ass).toContain('\\fade(');
  expect(ass).toContain('\\fscx110');
});

test('applies the Editorial Word Rise layout and appearance',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/preview');
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  const preset=page.getByRole('button',{name:'Editorial Word Rise',exact:true});
  const grid=page.locator('[aria-label="Caption presets"]');
  await expect(grid.getByRole('button').first()).toHaveAccessibleName('Editorial Word Rise');
  const card=preset.locator('.live-template-sample');
  await expect(card).toHaveCSS('background-image',/template-portrait\.webp/);
  await expect(card.locator('video')).toHaveCount(0);
  await preset.hover();
  const hoverClip=card.locator('video');
  await expect(hoverClip).toHaveAttribute('src','/videos/template-portrait.mp4');
  await expect.poll(()=>hoverClip.evaluate((video:HTMLVideoElement)=>video.currentTime)).toBeGreaterThan(.2);
  await preset.click();
  await expect(preset).toHaveAttribute('aria-pressed','true');
  const dimensions=await page.locator('.template-card').evaluateAll(cards=>cards.map(card=>{
    const {width,height}=card.getBoundingClientRect();
    const cover=card.querySelector('.live-template-sample')!.getBoundingClientRect();
    return {width:Math.round(width),height:Math.round(height),coverWidth:cover.width,coverHeight:cover.height};
  }));
  expect(dimensions[0].width).toBeGreaterThan(120);
  expect([...new Set(dimensions.map(size=>Math.round(size.width/2)+':'+Math.round(size.height/2)))]).toHaveLength(1);
  for(const size of dimensions){
    expect(Math.abs(size.coverWidth-size.width)).toBeLessThan(1);
    expect(Math.abs(size.coverHeight-size.coverWidth*16/9)).toBeLessThan(1);
  }
  await expect(grid.getByText('Used by',{exact:false})).toHaveCount(0);
  await page.getByRole('button',{name:'Animation',exact:true}).click();
  await page.getByRole('button',{name:'Words',exact:true}).click();
  await expect(page.getByLabel('Appearance')).toHaveValue('editorialRise');
});

test('Rising Words exposes block layout, gradient and motion settings',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/preview');
  const captions=page.locator('.compact-caption');
  await expect(captions.first()).toBeVisible();
  const count=await captions.count();
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  await page.getByRole('button',{name:'Rising Words, 2 lines',exact:true}).click();
  const settings=page.locator('[aria-label="Rising Words settings"]');
  await expect(settings).toHaveCount(0);
  await page.getByRole('button',{name:'Text',exact:true}).click();
  const categories=page.getByRole('group',{name:'Text categories'});
  const selectTab=(name:string)=>categories.getByRole('button',{name,exact:true}).click();
  await selectTab('Motion');
  await expect(settings.getByLabel('Word duration (ms)',{exact:true})).toHaveValue('380');
  await expect(settings.getByRole('button',{name:'Fill type'})).toHaveCount(0);
  await selectTab('Layout');
  await expect(settings.getByRole('button',{name:'Lines per block'})).toHaveText('2');
  await expect(page.locator('.monitor .caption-copy-line')).toHaveCount(2);
  await settings.getByRole('button',{name:'Lines per block'}).click();
  await page.locator('.editor-select-options').getByRole('button',{name:'1',exact:true}).click();
  await expect(page.locator('.monitor .caption-copy-line')).toHaveCount(1);
  await selectTab('Colors');
  await expect(settings.getByRole('button',{name:'Fill type'})).toHaveText('Gradient');
  await settings.getByLabel('Spotlight').check();
  await settings.getByRole('button',{name:'Fill type'}).click();
  await page.locator('.editor-select-options').getByRole('button',{name:'Solid',exact:true}).click();
  await expect(settings.getByLabel('Colour 2')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Rising Words, 2 lines',exact:true})).toHaveCount(0);
  await page.getByLabel('Preset actions',{exact:true}).click();
  await page.getByRole('button',{name:'Reset template settings'}).click();
  await expect(settings.getByRole('button',{name:'Fill type'})).toHaveText('Gradient');
  await expect(settings.getByLabel('Spotlight')).not.toBeChecked();
  await selectTab('Layout');
  await expect(settings.getByRole('button',{name:'Lines per block'})).toHaveText('2');
  await expect(page.locator('.monitor .caption-copy-line')).toHaveCount(2);
  await expect(captions).toHaveCount(count);
  await page.setViewportSize({width:390,height:740});
  await page.getByRole('group',{name:'Mobile editor tools'}).getByRole('button',{name:'Text',exact:true}).click();
  await selectTab('Words');
  const actions=page.locator('.text-caption-actions').getByRole('button');
  await expect(actions).toHaveCount(3);
  const rowPositions=await actions.evaluateAll(items=>items.map(item=>item.getBoundingClientRect().top));
  expect(new Set(rowPositions).size).toBe(1);
  await page.getByRole('group',{name:'Mobile editor tools'}).getByRole('button',{name:'Templates',exact:true}).click();
  await expect(page.getByLabel('Preset actions',{exact:true})).toHaveCount(0);
});

test('Liquid Glass exposes the frosted box and editable word timing',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/preview');
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  await page.getByLabel('Playback layout').selectOption('stack3');
  await page.getByLabel('Words per row').selectOption('5');
  await page.getByRole('button',{name:'Liquid Glass',exact:true}).click();
  await expect(page.getByLabel('Playback layout')).toHaveValue('template');
  await expect(page.getByLabel('Words per row')).toHaveValue('');
  const settings=page.locator('[aria-label="Liquid Glass settings"]');
  await expect(settings.getByLabel('Font family')).toHaveValue('Figtree');
  await expect(settings.getByLabel('Font weight')).toHaveValue('500');
  await expect(settings.getByLabel('Word light-up time (ms)',{exact:true})).toHaveValue('170');
  const caption=page.locator('.monitor .caption-overlay-layout');
  await expect(caption).toHaveCSS('backdrop-filter','blur(14px) saturate(1.4)');
  await expect(caption.locator('.caption-copy-line')).toHaveCount(1);
  await expect(caption.locator('.caption-preview-word').last()).toHaveCSS('opacity','0.5');
  for(const mode of ['full','stack3','template']){
    await page.getByLabel('Playback layout').selectOption(mode);
    await expect(caption).toHaveCSS('backdrop-filter','blur(14px) saturate(1.4)');
    await expect(caption).toHaveCSS('opacity','1');
  }
  await settings.getByLabel('Backdrop blur slider').fill('8');
  await expect(caption).toHaveCSS('backdrop-filter','blur(8px) saturate(1.4)');
  await page.locator('.compact-caption').first().getByRole('button',{name:'Edit line or word style'}).click();
  await page.getByRole('textbox',{name:'Caption text'}).fill('age jo batane vala hoon woh');
  await page.locator('.caption-time-link').first().click();
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  await settings.getByRole('button',{name:'ALL CAPS'}).click();
  await settings.getByLabel('Font size slider').fill('14');
  await expect(caption).toContainText('AGE JO BATANE VALA HOON WOH');
  const [pill,frame]=await Promise.all([caption.boundingBox(),page.locator('.monitor .frame').boundingBox()]);
  expect(pill!.x).toBeGreaterThan(frame!.x);
  expect(pill!.x+pill!.width).toBeLessThan(frame!.x+frame!.width);
});

test('preview repeats until paused and both timeline modes expose move and trim handles',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/preview');
  const video=page.locator('.frame video');
  await expect(video).toHaveJSProperty('loop',true);
  await expect(video).toHaveJSProperty('volume',.3);
  await expect.poll(()=>video.evaluate((element:HTMLVideoElement)=>element.paused)).toBe(false);
  await video.evaluate((element:HTMLVideoElement)=>{element.currentTime=element.duration-.1;});
  await expect.poll(()=>video.evaluate((element:HTMLVideoElement)=>element.currentTime)).toBeLessThan(3);
  await video.click();
  await expect(video).toHaveJSProperty('paused',true);
  await expect(video).toHaveJSProperty('loop',false);
  await video.click();
  await expect(video).toHaveJSProperty('paused',false);
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  const clips=page.locator('.timeline-caption-clip');
  await expect(clips.first()).toHaveCSS('cursor','grab');
  await expect(clips.first().locator('[data-trim="start"]')).toHaveCSS('cursor','ew-resize');
  await expect(clips.first().locator('[data-trim="end"]')).toHaveCSS('cursor','ew-resize');
  await expect(clips.first().locator('svg')).toHaveCount(0);
  const width=await clips.first().evaluate(node=>parseFloat(node.style.width));
  await clips.first().press('Alt+Shift+ArrowRight');
  await expect.poll(()=>clips.first().evaluate(node=>parseFloat(node.style.width))).toBeLessThan(width);
  await page.getByRole('button',{name:'Word',exact:true}).click();
  await expect(clips.first().locator('[data-trim="end"]')).toHaveCSS('cursor','ew-resize');
  await expect(clips.first().locator('svg')).toHaveCount(0);
});

test('the video fills the center pane and fullscreen keeps the captions visible while timeline scrubs',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/preview');
  const preview=page.locator('.monitor');
  const timeline=page.locator('.timeline');
  const inspector=page.locator('.inspector');
  await expect.poll(()=>page.locator('.editgrid').evaluate(grid=>{
    const css=getComputedStyle(grid);
    const available=grid.clientWidth-parseFloat(css.paddingInlineStart)-parseFloat(css.paddingInlineEnd);
    return Number.parseFloat(css.getPropertyValue('--captions-width'))===Math.round(available*.52);
  })).toBe(true);
  const [center,left,right]=await Promise.all([preview.boundingBox(),timeline.boundingBox(),inspector.boundingBox()]);
  expect(left!.x+left!.width).toBeLessThan(center!.x);
  expect(center!.x+center!.width).toBeLessThan(right!.x);
  expect(center!.y+center!.height).toBeCloseTo(right!.y+right!.height,0);
  expect(right!.y+right!.height).toBeLessThanOrEqual(900);
  await page.getByRole('separator',{name:'Resize editing rail'}).press('ArrowLeft');
  expect((await preview.boundingBox())!.width).toBeGreaterThan(center!.width);
  const ruler=(await page.locator('.timeline-ruler').boundingBox())!;
  await page.mouse.move(ruler.x+ruler.width*.1,ruler.y+ruler.height/2);
  await page.mouse.down();
  await page.mouse.move(ruler.x+ruler.width*.48,ruler.y+ruler.height/2,{steps:8});
  await page.mouse.up();
  await expect.poll(()=>page.locator('.frame video').evaluate((video:HTMLVideoElement)=>video.currentTime)).toBeGreaterThan(3);
  await page.getByRole('button',{name:'Fullscreen preview',exact:true}).click();
  await expect(page.getByRole('button',{name:'Exit fullscreen',exact:true})).toBeVisible();
  await expect(page.locator('.frame .video-caption')).toBeVisible();
  await page.getByRole('button',{name:'Exit fullscreen',exact:true}).click();
  await page.getByRole('separator',{name:'Resize editing rail'}).press('End');
  await expect.poll(async()=>Math.round((await preview.boundingBox())!.width)).toBeLessThanOrEqual(172);
  const zoom=await page.locator('.timeline-ruler').evaluate(node=>node.dispatchEvent(new WheelEvent('wheel',{ctrlKey:true,deltaY:-100,bubbles:true,cancelable:true})));
  expect(zoom).toBe(false);
  await expect.poll(async()=>Number(await page.getByLabel('Timeline zoom level').getAttribute('aria-valuenow'))).toBeGreaterThan(1);
  await page.getByRole('button',{name:'Full-width timeline',exact:true}).click();
  await expect(page.getByRole('button',{name:'Exit full-width timeline'})).toBeVisible();
  const expandedTimeline=(await timeline.boundingBox())!;
  const raisedPreview=(await preview.boundingBox())!;
  expect(expandedTimeline.y).toBeGreaterThan(raisedPreview.y+raisedPreview.height-1);
  expect(expandedTimeline.x+expandedTimeline.width).toBeCloseTo(raisedPreview.x+raisedPreview.width,0);
  await page.getByRole('separator',{name:'Resize expanded timeline'}).press('ArrowUp');
  expect((await timeline.boundingBox())!.height).toBeGreaterThan(expandedTimeline.height);
  await page.getByRole('separator',{name:'Resize editing rail'}).press('ArrowRight');
  expect((await preview.boundingBox())!.width).toBeLessThan(raisedPreview.width);
  await page.getByRole('button',{name:'Exit full-width timeline'}).click();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('zero-valued effects stay open and presets reset caption sizing and placement',async({page})=>{
  await page.goto('/preview');
  await page.getByRole('button',{name:'Text',exact:true}).click();
  const size=page.getByRole('spinbutton',{name:'Font size (px)',exact:true});
  const position=page.getByRole('spinbutton',{name:'X position (%)',exact:true});
  await size.fill('123');
  await size.press('Enter');
  await page.getByRole('group',{name:'Text categories'}).getByRole('button',{name:'Layout',exact:true}).click();
  await position.fill('62');
  await position.press('Enter');
  await page.getByRole('group',{name:'Text categories'}).getByRole('button',{name:'Effects',exact:true}).click();
  const background=page.getByRole('switch',{name:'Background',exact:true});
  await background.check();
  const opacity=page.getByRole('spinbutton',{name:'Background opacity (%)',exact:true});
  await opacity.fill('0');
  await opacity.press('Enter');
  await expect(background).toBeChecked();
  await expect(opacity).toBeVisible();
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  await page.getByRole('button',{name:'Editorial',exact:true}).click();
  await page.getByRole('button',{name:'Text',exact:true}).click();
  await page.getByRole('group',{name:'Text categories'}).getByRole('button',{name:'Fonts',exact:true}).click();
  await expect(size).toHaveValue('96');
  await page.getByRole('group',{name:'Text categories'}).getByRole('button',{name:'Layout',exact:true}).click();
  await expect(position).toHaveValue('50');
});

test('editor panels scroll independently and fit narrow viewports',async({page})=>{
  await page.setViewportSize({width:1024,height:768});
  await page.goto('/preview');
  const left=page.locator('.editing-rail');
  const monitor=page.locator('.monitor');
  const inspector=page.locator('.inspector');
  const inspectorBody=inspector.locator('.pane-body');
  const before=await left.boundingBox();
  await inspectorBody.hover();
  await page.mouse.wheel(0,1600);
  await expect.poll(()=>inspectorBody.evaluate(node=>node.scrollTop)).toBeGreaterThan(0);
  await page.mouse.wheel(0,2500);
  expect(await left.boundingBox()).toEqual(before);
  expect(await page.evaluate(()=>({top:scrollY,height:document.documentElement.scrollHeight}))).toEqual({top:0,height:768});
  await expect(monitor.getByRole('button',{name:'Fullscreen preview'})).toBeInViewport();
  await expect(monitor.getByRole('button',{name:'Export',exact:true})).toBeInViewport();
  await expect(page.locator('.timeline-audio-lane')).toBeInViewport();
  await page.setViewportSize({width:390,height:740});
  const picker=page.getByRole('group',{name:'Workspace panel'});
  await picker.getByRole('button',{name:'Captions',exact:true}).click();
  await expect(page.locator('.compact-caption').first()).toBeInViewport();
  await picker.getByRole('button',{name:'Inspector',exact:true}).click();
  const divider=page.getByRole('separator',{name:'Resize mobile preview'});
  const handle=await divider.boundingBox();
  const originalHeight=(await monitor.boundingBox())!.height;
  await page.mouse.move(handle!.x+handle!.width/2,handle!.y+handle!.height/2);
  await page.mouse.down();
  await page.mouse.move(handle!.x+handle!.width/2,handle!.y+handle!.height/2-45,{steps:5});
  await page.mouse.up();
  expect((await monitor.boundingBox())!.height).toBeLessThan(originalHeight-30);
  await divider.press('ArrowDown');
  expect((await monitor.boundingBox())!.height).toBeGreaterThan(originalHeight-40);
  await expect(monitor.getByRole('button',{name:'Export',exact:true})).toBeInViewport();
  await expect(monitor).toBeInViewport();
  expect(await page.evaluate(()=>document.documentElement.scrollHeight)).toBe(740);
});

test('generation opens from the Captions header and returns to the generated list',async({page})=>{
  await page.route('**/api/local-preview/generation-usage',route=>route.fulfill({json:{
    configured:true,day:'2026-12-06',used:0,remaining:10,dailyLimit:10,retryAfterSeconds:0,
  }}));
  await page.route('**/api/tab/*/projects/'+fixtureProjectId+'/local-transcribe?*',route=>route.fulfill({json:{
    captions:[{id:'generated',start:0,end:2,text:'Woh bol rahi hai'}],
  }}));
  await openAccountPreview(page,[...demoCaptions]);
  await page.getByLabel('Choose local video').setInputFiles(fileURLToPath(new URL('../public/mr-finance-demo.mp4',import.meta.url)));
  await expect(page.locator('.frame video')).toHaveAttribute('src',/^blob:/);
  const toggle=page.getByRole('button',{name:'Generate',exact:true});
  await toggle.click();
  const generate=page.getByRole('button',{name:'Generate subtitles',exact:true});
  const confirmation=page.getByRole('dialog',{name:'Regenerate subtitles'});
  await page.getByLabel('Spoken language').selectOption('mixed Hindi-English');
  const subtitleLanguage=page.getByLabel('Subtitle language',{exact:true});
  const hindiScript=page.getByLabel('How should Hindi be written?',{exact:true});
  await expect(subtitleLanguage).toHaveValue('');
  await subtitleLanguage.selectOption('English');
  await expect(hindiScript).toHaveCount(0);
  await expect(page.getByText('How are you?',{exact:true})).toBeVisible();
  await subtitleLanguage.selectOption('');
  await hindiScript.selectOption({label:'Hindi (English letters)'});
  await expect(page.getByText('Aap kaise hain?',{exact:true})).toBeVisible();
  await generate.click();
  await confirmation.getByRole('button',{name:'Cancel'}).click();
  await expect(confirmation).toBeHidden();
  await expect(page.locator('.compact-caption').first()).toHaveAttribute('data-caption-text',demoCaptions[0].text);
  if(await toggle.getAttribute('aria-expanded')==='false') await toggle.click();
  await generate.click();
  const request=page.waitForRequest(request=>request.url().includes('/local-transcribe?'));
  await confirmation.getByRole('button',{name:'Regenerate',exact:true}).click();
  const params=new URL((await request).url()).searchParams;
  expect(params.get('spoken')).toBe('mixed Hindi-English');
  expect(params.get('script')).toBe('Roman Hindi');
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await expect(page.locator('.compact-caption')).toHaveAttribute('data-caption-text','Woh bol rahi hai');
  await expect(page.getByRole('status').filter({hasText:'Generated 1 caption in Roman Hindi.'})).toBeVisible();
});

test('the demo has an accessible sync action and applies returned audio timings',async({page})=>{
  const first=demoCaptions[0];
  await page.route('**/api/local-preview/align',route=>route.fulfill({json:{
    captions:[{...first,start:.1,words:first.words?.map((word,index)=>index===0?{...word,start:.1}:word)},...demoCaptions.slice(1)],
  }}));
  await page.goto('/preview');
  await page.getByRole('button',{name:'Fix sync with audio',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:/captions aligned/})).toBeVisible();
  await expect(page.locator('.caption-item').first().getByRole('button',{name:'00:00.10',exact:true})).toBeVisible();
});
test('Afterlight plays on hover and exports the tuned reveal',async({page})=>{
  await page.goto('/preview');
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  await page.getByLabel('Find a template').fill('Afterlight');
  const card=page.getByRole('button',{name:'Afterlight',exact:true});
  const preview=card.locator('video');
  await expect(preview).toHaveCount(0);
  await card.hover();
  await expect(preview).toHaveJSProperty('paused',false);
  await card.click();
  const color=page.getByLabel('Preset emphasis color');
  await color.fill('#ffaa44');
  await page.getByRole('button',{name:'Spotlight',exact:true}).click();
  await expect(preview).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Spotlight',exact:true})).toHaveAttribute('aria-pressed','true');
  await card.hover();
  await expect(preview).toHaveJSProperty('paused',false);
  await page.getByRole('button',{name:'Export',exact:true}).click();
  const waiting=page.waitForEvent('download');
  await page.getByRole('button',{name:'ASS',exact:true}).click();
  const {readFile}=await import('node:fs/promises');
  const ass=await readFile((await (await waiting).path())!,'utf8');
  expect(ass).toContain('\\1c&H44AAFF&');
  expect(ass).toMatch(/\\t\(0,\d+,\\1a/);
});

test('Ribbon Trace draws below the caption and keeps the ink in ASS',async({page})=>{
  await page.goto('/preview');
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  await page.getByLabel('Find a template').fill('Ribbon Trace');
  const card=page.getByRole('button',{name:'Ribbon Trace',exact:true});
  const preview=card.locator('video');
  await expect(preview).toHaveCount(0);
  await card.hover();
  await expect(preview).toHaveJSProperty('paused',false);
  await card.click();
  const primary=page.getByLabel('Ink color',{exact:true});
  await expect(primary).toHaveCount(0);
  await page.getByRole('button',{name:'Text',exact:true}).click();
  await page.getByRole('group',{name:'Text categories'}).getByRole('button',{name:'Colors',exact:true}).click();
  await primary.fill('#ffbd92');
  await expect(primary).toHaveValue('#ffbd92');
  await page.getByRole('button',{name:'Reset ink color',exact:true}).click();
  await expect(primary).toHaveValue('#fff9f0');
  await page.locator('.frame video').evaluate((node:HTMLVideoElement)=>{node.currentTime=.8;});
  await expect(page.locator('.frame .caption-ink polygon')).toHaveAttribute('points',/\d/);
  await page.getByRole('button',{name:'Export',exact:true}).click();
  const waiting=page.waitForEvent('download');
  await page.getByRole('button',{name:'ASS',exact:true}).click();
  const {readFile}=await import('node:fs/promises');
  const ass=await readFile((await (await waiting).path())!,'utf8');
  expect(ass).toContain('\\p3}m ');
});
