import {expect,test} from '@playwright/test';
import {defaultStyle,type Caption,type Editor} from '../../shared/editor';

const key='captionroom-editor-mr-finance-demo-v2';
const cues:Caption[]=[
  {id:'one',start:0,end:2.5,text:'Trial editor 20',
    timingSource:'aligned',words:[{text:'Trial',start:.1,end:.6},{text:'editor',start:.7,end:1.237},{text:'20',start:1.238,end:2.001}]},
  {id:'two',start:2.5,end:4,text:'No timing here'},
];

test('caption marks survive undo, redo and save without changing timestamps',async({page})=>{
  await page.route('**/api/tab/*/templates/usage',route=>route.fulfill({json:{}}));
  await page.addInitScript(({key,editor})=>{
    if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(editor));
  },{key,editor:{captions:cues,style:defaultStyle}});
  await page.goto('/preview');
  const row=page.locator('.caption-item').first();
  await row.getByRole('button',{name:'Edit line or word style'}).click();
  const settings=page.getByRole('region',{name:'Caption settings'});
  await settings.getByText('Grouping and emphasis',{exact:true}).click();
  const manual=settings.getByRole('combobox',{name:'Emphasis for Trial 1'});
  await manual.selectOption('strong');
  await expect(row.locator('[data-mark=strong]')).toHaveText('Trial');
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(manual).toHaveValue('none');
  await page.getByRole('button',{name:'Redo',exact:true}).click();
  await expect(manual).toHaveValue('strong');
  await settings.getByLabel('Keywords or names').fill('editor');
  await settings.getByRole('button',{name:'Auto-emphasis'}).click();
  await settings.getByLabel('Cue tag').selectOption('callout');
  await settings.getByLabel('Grouping override').selectOption('two-line');
  const second=page.locator('.caption-item').nth(1);
  await second.getByRole('button',{name:'Edit line or word style'}).click();
  await settings.getByText('Grouping and emphasis',{exact:true}).click();
  await settings.getByRole('combobox',{name:'Emphasis for No 1'}).selectOption('soft');
  const readSaved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)??'null') as Editor,key);
  const timings=(items:Caption[])=>JSON.stringify(items.map(cue=>[cue.start,cue.end,cue.words?.map(word=>[word.start,word.end])]));
  await expect.poll(async()=>(await readSaved())?.captions[1].untimedEmphasis).toEqual([{index:0,text:'No',emphasis:'soft'}]);
  expect(timings((await readSaved()).captions)).toBe(timings(cues));
  await page.reload();
  await expect(row.locator('.caption-tag')).toContainText('Callout');
  await expect(row.locator('[data-mark=soft]')).toHaveText('editor');
  await expect(row.locator('[data-mark=strong]')).toHaveText(['Trial','20']);
  await expect(second.locator('[data-mark=soft]')).toHaveText('No');
  const saved=await readSaved();
  expect(saved.captions[0].groupingMode).toBe('two-line');
  expect(timings(saved.captions)).toBe(timings(cues));
});
