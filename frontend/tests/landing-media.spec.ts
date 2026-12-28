import {expect,test} from '@playwright/test';

test('rapid forward and back swipes retain every decoded reel poster',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/',{waitUntil:'domcontentloaded'});
  await expect(page.locator('.landing-studio video')).toHaveAttribute('src','/videos/captioner-preview.mp4',{timeout:20_000});
  await expect(page.locator('.landing-studio video')).toHaveAttribute('poster','/videos/finance-0.webp');
  const carousel=page.getByRole('region',{name:'Subtitle template showcase'});
  const posters=carousel.locator('article img');
  await expect(posters).toHaveCount(14);
  await posters.evaluateAll(images=>Promise.all(images.map(image=>(image as HTMLImageElement).decode())));
  await carousel.scrollIntoViewIfNeeded();

  const posterUrls=await posters.evaluateAll(images=>images.map(image=>(image as HTMLImageElement).currentSrc));
  const posterRequests:string[]=[];
  page.on('request',request=>{if(posterUrls.includes(request.url())) posterRequests.push(request.url());});

  const result=await carousel.evaluate(async track=>{
    const original=Array.from(track.querySelectorAll<HTMLImageElement>('article img'));
    const selected=()=>original.findIndex(image=>image.closest('article')?.getAttribute('data-active')==='true');
    const first=selected();
    let selectedExpected=true;
    for(const direction of [1,1,1,1,1,-1,-1,-1,-1,-1]){
      const previous=selected();
      const card=original[previous].closest('article')!;
      card.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:160}));
      card.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:160-80*direction}));
      card.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));
      await new Promise(requestAnimationFrame);
      selectedExpected &&= selected()===(previous+direction+original.length)%original.length;
    }
    const current=Array.from(track.querySelectorAll<HTMLImageElement>('article img'));
    return {
      sameNodes:current.every((image,index)=>image===original[index]),
      decoded:current.every(image=>image.complete && image.naturalWidth>0),
      returned:selected()===first,
      selectedExpected,
    };
  });
  expect(result).toEqual({sameNodes:true,decoded:true,returned:true,selectedExpected:true});
  expect(posterRequests).toEqual([]);
});

test('Clipper retains a preview video when returning to a previously played cut',async({page})=>{
  const videoRequests:string[]=[];
  page.on('request',request=>{
    if (new URL(request.url()).pathname==='/videos/clipper-preview.mp4') videoRequests.push(request.url());
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/',{waitUntil:'domcontentloaded'});
  const clips=page.locator('#workflow [data-clip]');
  const first=clips.nth(0);
  await first.getByRole('button',{name:/^Play/}).click();
  const firstVideo=first.locator('video');
  await expect(firstVideo).toHaveAttribute('data-ready','true');
  const original=await firstVideo.elementHandle();

  const second=clips.nth(1);
  await second.getByRole('button',{name:/^Play/}).click();
  await expect(second.locator('video')).toHaveAttribute('data-ready','true');
  await expect(firstVideo).toHaveAttribute('data-ready','false');
  await expect.poll(()=>firstVideo.evaluate((video:HTMLVideoElement)=>video.paused)).toBe(true);

  await first.getByRole('button',{name:/^Play/}).click();
  await expect(firstVideo).toHaveAttribute('data-ready','true');
  expect(await firstVideo.evaluate((video,initial)=>video===initial,original)).toBe(true);
  expect(videoRequests).toHaveLength(1);
});

test('public media exposes a fresh cache lifetime and supports video range requests',async({request})=>{
  for(const path of ['/munnar-creator.jpg','/videos/template-portrait.webp','/use-cases/podcasts.webp']){
    const response=await request.get(path);
    expect(response.ok()).toBe(true);
    expect(response.headers()['cache-control']).toMatch(/public, max-age=3600/);
  }
  const video=await request.get('/videos/template-portrait.mp4',{headers:{Range:'bytes=0-255'}});
  expect(video.status()).toBe(206);
  expect(video.headers()['cache-control']).toMatch(/public, max-age=3600/);
  expect(video.headers()['content-range']).toMatch(/^bytes 0-255\//);
});
