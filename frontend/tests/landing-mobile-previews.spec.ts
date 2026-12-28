import {expect,test} from '@playwright/test';

test('mobile Clipper displays all three cuts with a playable preview',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/',{waitUntil:'domcontentloaded'});
  const cuts=page.locator('#workflow [data-clip]');
  await cuts.first().scrollIntoViewIfNeeded();
  await expect(cuts).toHaveCount(3);
  const images=cuts.locator('img');
  await images.evaluateAll(items=>Promise.all(items.map(item=>(item as HTMLImageElement).decode())));
  const layout=await cuts.evaluateAll(items=>items.map(item=>{
    const {width,height,top}=item.getBoundingClientRect();
    const css=getComputedStyle(item);
    return {width,height,top,opacity:css.opacity,visibility:css.visibility};
  }));
  expect(layout.every(item=>item.width>65 && item.height>100 && item.opacity==='1' && item.visibility==='visible')).toBe(true);
  expect(new Set(layout.map(item=>item.top)).size).toBe(1);
  await cuts.nth(1).getByRole('button',{name:'Play Planning a home loan'}).click();
  await expect(cuts.nth(1).locator('video')).toHaveAttribute('data-ready','true',{timeout:20_000});
});

test.use({hasTouch:true});

test('mobile categories fit in one row and advance one preview at a time',async({page})=>{
  await page.setViewportSize({width:320,height:780});
  await page.goto('/',{waitUntil:'domcontentloaded'});
  const section=page.locator('#use-cases');
  await section.scrollIntoViewIfNeeded();
  const tabs=section.getByRole('tab');
  await expect(tabs).toHaveCount(5);
  const layout=await tabs.evaluateAll(items=>items.map(item=>{
    const label=item.querySelector('span:last-child')!;
    const {top,right,left}=item.getBoundingClientRect();
    return {top,right,left,selected:item.getAttribute('aria-selected')==='true',fits:label.scrollWidth<=label.clientWidth};
  }));
  expect(new Set(layout.map(item=>item.top)).size).toBe(1);
  expect(layout.every(item=>item.left>=0 && item.right<=320)).toBe(true);
  expect(layout.find(item=>item.selected)?.fits).toBe(true);
  expect(layout.filter(item=>!item.selected).every(item=>!item.fits)).toBe(true);

  await expect(section.getByRole('button',{name:'Pause automatic previews'})).toBeVisible();
  await section.getByRole('tab',{name:'Real estate'}).tap();
  await expect(section.getByRole('tabpanel',{name:'Real estate'})).toBeVisible();
  await expect(section).toHaveAttribute('data-running','true');
  await expect(section.getByRole('tabpanel')).toHaveCount(1);
  await expect(section.locator('figure img')).toHaveCount(1);
  await expect(section.getByRole('tabpanel',{name:'Coaching'})).toBeVisible({timeout:10_000});
  await expect(section.getByRole('tabpanel')).toHaveCount(1);
  await section.getByRole('button',{name:'Pause automatic previews'}).tap();
  await expect(section.getByRole('button',{name:'Resume automatic previews'})).toBeVisible();
});
