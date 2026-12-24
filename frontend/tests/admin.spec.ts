import {expect,test} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {parseEnv} from 'node:util';
import {resolve} from 'node:path';
import {createConnection,Types} from 'mongoose';

const origin=process.env.ADMIN_ACCEPTANCE_ORIGIN;
const apiPath=async(page:import('@playwright/test').Page)=>{const tab=await page.evaluate(()=>sessionStorage.getItem('captionroom.session-tab'));return tab?'/api/tab/'+tab:'/api';};
test.skip(!origin,'Requires an isolated account-preview frontend and database');

test('admin manages onboarding and guides an account with one occupied project slot',async({browser,page},info)=>{
  test.setTimeout(90000);
  const credentials=parseEnv(readFileSync(resolve(info.config.rootDir,'../../backend/.env.account-preview'),'utf8'));
  const email='owner-check-'+Date.now()+'@example.com';
  const password=crypto.randomUUID();
  const lesson='Admin acceptance lesson '+Date.now();
  const editor=await browser.newContext({baseURL:origin});
  const editorPage=await editor.newPage();
  const headers={Origin:origin!};
  const demoDb=process.env.ADMIN_ACCEPTANCE_FIXTURE_DB;
  let fixture:Types.ObjectId|undefined;
  let adminApi='';
  let baseline: {revision:number;videos:unknown[]}|undefined;
  try {
    await page.goto('/admin');
    await expect(page.getByText('Sign in with your administrator account.')).toBeVisible();
    await page.getByRole('main').getByRole('link',{name:'Sign in',exact:true}).click();
    await page.getByLabel('Email').fill(credentials.ADMIN_EMAIL!);
    await page.getByLabel('Password',{exact:true}).fill(credentials.ADMIN_PASSWORD!);
    await page.getByRole('button',{name:'Log in',exact:true}).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole('navigation',{name:'Administration'})).toBeVisible();
    await expect(page.getByText('Total users',{exact:true})).toBeVisible();

    adminApi=await apiPath(page);
    await editorPage.goto('/signup');
    await editorPage.getByLabel('Name',{exact:true}).fill('Acceptance Editor');
    await editorPage.getByLabel('Email').fill(email);
    await editorPage.getByLabel('Password',{exact:true}).fill(password);
    await editorPage.getByRole('button',{name:'Sign up',exact:true}).click();
    await expect(editorPage).toHaveURL(/\/dashboard$/);
    const editorApi=await apiPath(editorPage);
    expect((await editor.request.get(editorApi+'/admin/onboarding')).status()).toBe(403);
    await expect(editorPage.getByRole('heading',{name:'My dashboard'})).toBeVisible();
    await expect(editorPage.getByText('No subtitle generations yet.')).toBeVisible();
    await editorPage.goto('/admin');
    await expect(editorPage.getByText('Administrator access required.')).toBeVisible();
    await editorPage.getByRole('link',{name:'Open Studio'}).click();
    await expect(editorPage.getByRole('button',{name:'New project'})).toBeEnabled();
    await editorPage.getByRole('button',{name:'New project'}).click();
    await expect(editorPage).toHaveURL(/\/editor\//);
    await editorPage.goto('/studio');
    await expect(editorPage.getByRole('link',{name:'Open current project'})).toBeVisible();
    await expect(editorPage.getByRole('button',{name:'New project'})).toHaveCount(0);
    expect((await editor.request.post(editorApi+'/projects',{headers,data:{name:'Over limit'}})).status()).toBe(409);

    const nav=page.getByRole('navigation',{name:'Administration'});
    await nav.getByRole('button',{name:'Users',exact:true}).click();
    await page.getByRole('searchbox',{name:'Search users'}).fill(email);
    await page.getByRole('button',{name:'Open '+email}).click();
    const limitForm=page.locator('form').filter({has:page.getByRole('heading',{name:'Limits',exact:true})});
    await limitForm.getByLabel('Simultaneous processing jobs').fill('4');
    await limitForm.getByLabel('Reason').fill('Preview project and video upload acceptance');
    await limitForm.getByRole('button',{name:'Save limits'}).click();
    await expect(page.getByText('Account action saved.')).toBeVisible();
    await editorPage.reload();
    const existing=(await (await editor.request.get(editorApi+'/projects')).json()).activeProject.id;
    const [chooser]=await Promise.all([
      editorPage.waitForEvent('filechooser'),
      editorPage.getByRole('button',{name:/Upload to Untitled project/}).click(),
    ]);
    await chooser.setFiles(resolve(info.config.rootDir,'../public/videos/finance-0.mp4'));
    await expect(editorPage).toHaveURL(/\/editor\//);
    await expect(editorPage).toHaveURL(new RegExp(existing+'$'));
    await expect.poll(async()=>editorPage.locator('video').first().evaluate(video=>(video as HTMLVideoElement).readyState)).toBeGreaterThan(0);

    if(demoDb?.startsWith('captionroom_admin_acceptance_')) {
      const connection=await createConnection('mongodb://127.0.0.1:27017',{dbName:demoDb}).asPromise();
      try {
        const project=await connection.collection('projects').findOne({_id:new Types.ObjectId(existing)});
        if(!project) throw new Error('Expected the isolated test project');
        const now=new Date();
        const result=await connection.collection('processings').insertOne({owner:project.owner,project:project._id,
          kind:'transcription',status:'completed',active:false,progress:100,apiCalls:1,generationSeconds:60,createdAt:now,updatedAt:now});
        fixture=result.insertedId;
      } finally { await connection.close(); }
      await editorPage.goto('/dashboard');
      const history=editorPage.getByRole('region',{name:'Activity history'});
      await expect(history.getByRole('link',{name:'Untitled project'})).toBeVisible();
      await expect(history.getByText('1.0 min used')).toBeVisible();
      await history.getByLabel('Status').selectOption('failed');
      await expect(history.getByText('No activity matches this status.')).toBeVisible();
      await expect(page).toHaveURL(/\/admin\?section=Users&user=[a-f0-9]+$/);
      const deepLink=page.url();
      await page.reload();
      await expect(page.getByRole('region',{name:'Activity history'}).getByText('1.0 min used')).toBeVisible();
      await expect(page).toHaveURL(deepLink);
      const adminId=new URL(deepLink).searchParams.get('user');
      expect((await editor.request.get(editorApi+'/admin/users/'+adminId+'/activity')).status()).toBe(403);
    }

    const credits=page.locator('form').filter({has:page.getByRole('heading',{name:'Grant minutes this month'})});
    await credits.getByLabel('Extra minutes').fill('7');
    await credits.getByLabel('Reason').fill('Preview quota acceptance');
    await credits.getByRole('button',{name:'Grant minutes'}).click();
    await expect(page.getByText('37 min',{exact:true}).first()).toBeVisible();

    baseline=await (await page.request.get(adminApi+'/admin/onboarding')).json();
    await nav.getByRole('button',{name:'Onboarding videos'}).click();
    await page.getByRole('button',{name:'Add video'}).click();
    await page.getByLabel('Title',{exact:true}).fill(lesson);
    await page.getByLabel('Description',{exact:true}).fill('Learn to create a project from Studio.');
    await page.getByLabel('Video URL').fill('/videos/finance-0.mp4');
    await page.getByLabel('Show in').selectOption('both');
    await page.getByLabel('Published',{exact:true}).check();
    await page.getByRole('button',{name:'Preview playback'}).click();
    await expect.poll(async()=>page.locator('video').evaluate(video=>(video as HTMLVideoElement).readyState)).toBeGreaterThan(0);
    await page.getByRole('button',{name:'Save catalog'}).click();
    await expect(page.getByText('Catalog saved.')).toBeVisible();
    await editorPage.goto('/studio');
    await expect(editorPage.getByText(lesson,{exact:true})).toBeVisible();
    await editorPage.goto('/tutorials');
    await editorPage.getByRole('button',{name:lesson}).click();
    await expect(editorPage.getByText('Learn to create a project from Studio.')).toBeVisible();
    expect((await page.request.put(adminApi+'/admin/onboarding',{headers,data:baseline})).status()).toBe(409);
    await page.getByRole('button',{name:lesson+' Published'}).click();
    await page.getByLabel('Published',{exact:true}).uncheck();
    await page.getByRole('button',{name:'Save catalog'}).click();
    await expect(page.getByText('Catalog saved.')).toBeVisible();
    await editorPage.reload();
    await expect(editorPage.getByRole('button',{name:lesson})).toHaveCount(0);

    await nav.getByRole('button',{name:'Audit log'}).click();
    await expect(page.getByRole('row').filter({hasText:email}).getByText('Generation minutes granted')).toBeVisible();
    await expect(page.getByText('Onboarding catalog updated').first()).toBeVisible();
    await nav.getByRole('button',{name:'Jobs',exact:true}).click();
    if(fixture) await expect(page.getByRole('cell',{name:'Transcription'}).first()).toBeVisible();
    else await expect(page.getByText('No records found.')).toBeVisible();
    await nav.getByRole('button',{name:'Billing',exact:true}).click();
    await expect(page.getByText('Razorpay is unconfigured in this environment.')).toBeVisible();
    await nav.getByRole('button',{name:'Storage',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Queue health'})).toBeVisible();
    await page.setViewportSize({width:390,height:844});
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    const user=(await (await page.request.get(adminApi+'/admin?search='+encodeURIComponent(email))).json()).list[0];
    expect((await page.request.post(adminApi+'/admin/users/'+user._id+'/revoke-sessions',{headers,data:{reason:'Verify preview session revocation'}})).status()).toBe(200);
    expect((await editor.request.get(editorApi+'/account')).status()).toBe(401);
    expect((await editor.request.post(editorApi+'/auth/refresh',{headers})).status()).toBe(401);
  } finally {
    if(baseline) {
      const latest=await (await page.request.get(adminApi+'/admin/onboarding')).json();
      await page.request.put(adminApi+'/admin/onboarding',{headers,data:{revision:latest.revision,videos:baseline.videos}});
    }
    if(fixture&&demoDb) {
      const connection=await createConnection('mongodb://127.0.0.1:27017',{dbName:demoDb}).asPromise();
      try { await connection.collection('processings').deleteOne({_id:fixture}); }
      finally { await connection.close(); }
    }
    await editor.close();
  }
});

test('keeps two client tabs and an admin tab independent in one browser context',async({context,page},info)=>{
  test.setTimeout(90000);
  const credentials=parseEnv(readFileSync(resolve(info.config.rootDir,'../../backend/.env.account-preview'),'utf8'));
  const clientA=await context.newPage();
  const clientB=await context.newPage();

  async function signup(tab:typeof page,name:string) {
    await tab.goto('/signup');
    await tab.getByLabel('Name',{exact:true}).fill(name);
    await tab.getByLabel('Email').fill('tab-'+crypto.randomUUID()+'@example.com');
    await tab.getByLabel('Password',{exact:true}).fill(crypto.randomUUID());
    await tab.getByRole('button',{name:'Sign up',exact:true}).click();
    await expect(tab.getByRole('heading',{name:'My dashboard'})).toBeVisible();
  }
  async function expectAccount(tab:typeof page,name:string) {
    await expect(tab.locator('.my-dashboard header').getByText(name,{exact:false})).toBeVisible();
  }
  await signup(clientA,'Tab Client One');
  await signup(clientB,'Tab Client Two');
  await page.goto('/login');
  await page.getByLabel('Email').fill(credentials.ADMIN_EMAIL!);
  await page.getByLabel('Password',{exact:true}).fill(credentials.ADMIN_PASSWORD!);
  await page.getByRole('button',{name:'Log in',exact:true}).click();
  await expect(page.getByRole('navigation',{name:'Administration'})).toBeVisible();

  const paths=await Promise.all([clientA,clientB,page].map(apiPath));
  expect(new Set(paths).size).toBe(3);
  await Promise.all([clientA.reload(),clientB.reload(),page.reload()]);
  await expectAccount(clientA,'Tab Client One');
  await expectAccount(clientB,'Tab Client Two');
  await expect(page.getByRole('navigation',{name:'Administration'})).toBeVisible();
  expect(await Promise.all([clientA,clientB,page].map(apiPath))).toEqual(paths);

  await context.clearCookies({name:'cr_tab_access',path:paths[0]});
  await clientA.reload();
  await expectAccount(clientA,'Tab Client One');
  expect((await context.cookies(origin+paths[0]+'/account')).some(cookie=>cookie.name==='cr_tab_access')).toBe(true);

  const popupEvent=clientA.waitForEvent('popup');
  await clientA.evaluate(()=>{window.open('/dashboard','_blank');});
  const popup=await popupEvent;
  await expect(popup.getByRole('link',{name:'Sign in',exact:true}).last()).toBeVisible();
  await expect.poll(()=>apiPath(popup)).toMatch(/^\/api\/tab\/[a-f0-9]{32}$/);
  await expect.poll(()=>apiPath(popup)).not.toBe(paths[0]);
  await expect(popup.getByRole('main').getByRole('link',{name:'Sign in',exact:true})).toBeVisible();
  await popup.close();

  await page.locator('summary[aria-label="Account menu"]').click();
  await page.getByRole('button',{name:'Log out',exact:true}).click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.request.get(paths[2]+'/account')).status()).toBe(401);
  await Promise.all([clientA.reload(),clientB.reload()]);
  await expectAccount(clientA,'Tab Client One');
  await expectAccount(clientB,'Tab Client Two');
});

test('password change revokes other tabs of that account and keeps the new session',async({context,page})=>{
  const email='password-check-'+crypto.randomUUID()+'@example.com';
  const password=crypto.randomUUID(), nextPassword=crypto.randomUUID();
  const headers={Origin:origin!};
  await page.goto('/signup');
  await page.getByLabel('Name',{exact:true}).fill('Password Acceptance');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password',{exact:true}).fill(password);
  await page.getByRole('button',{name:'Sign up',exact:true}).click();
  await expect(page.getByRole('heading',{name:'My dashboard'})).toBeVisible();
  const other=await context.newPage();
  await other.goto('/login');
  await other.getByLabel('Email').fill(email);
  await other.getByLabel('Password',{exact:true}).fill(password);
  await other.getByRole('button',{name:'Log in',exact:true}).click();
  await expect(other.getByRole('heading',{name:'My dashboard'})).toBeVisible();
  const primary=await apiPath(page), secondary=await apiPath(other);
  expect((await page.request.post(primary+'/account/password',{headers,data:{current:password,password:nextPassword}})).status()).toBe(200);
  expect((await page.request.get(primary+'/account')).status()).toBe(200);
  expect((await other.request.get(secondary+'/account')).status()).toBe(401);
  expect((await other.request.post(secondary+'/auth/refresh',{headers})).status()).toBe(401);
});
