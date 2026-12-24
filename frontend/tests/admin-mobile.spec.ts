import { expect, test, type Page } from '@playwright/test';

const adminAccount = {
  name: 'Admin Owner',
  email: 'administrator.longname@captionroom.example.com',
  role: 'admin',
  maxUploadBytes: 1024 * 1024 * 1024,
  bytes: 120 * 1024 * 1024,
  storageLimit: 500 * 1024 * 1024,
  activeJobs: 1,
  jobLimit: 2,
  templates: [],
  generation: {
    usedSeconds: 967,
    reservedSeconds: 0,
    limitSeconds: 59999940,
    remainingSeconds: 59998973,
    completed: 7,
    resetsAt: '2027-01-01T00:00:00.000Z',
    unlimited: true,
  },
};

const sampleUsers = [
  {
    _id: '507f1f77bcf86cd799439011',
    name: 'Very Long Creator Account Name',
    email: 'very.long.creator.email.address@subdomain.example.com',
    role: 'user',
    disabled: false,
    jobLimit: 2,
    storageLimit: 500 * 1024 * 1024,
    lastSeen: '2026-12-24T12:00:00.000Z',
    createdAt: '2026-11-01T08:00:00.000Z',
    plan: 'web-studio',
    generation: { usedSeconds: 1850, reservedSeconds: 0, limitSeconds: 18000, remainingSeconds: 16150, completed: 12, resetsAt: '2027-01-01T00:00:00.000Z' },
    activity: { active: 1, exported: 6 },
  },
];

const sampleJobs = [
  {
    _id: '507f1f77bcf86cd799439022',
    kind: 'transcription',
    status: 'failed',
    progress: 64,
    error: 'UpstreamTranscriptionTimeoutException: Deepgram audio chunk processing exceeded retry window',
    createdAt: '2026-12-24T10:30:00.000Z',
    updatedAt: '2026-12-24T10:31:00.000Z',
    owner: { email: 'very.long.creator.email.address@subdomain.example.com' },
    project: { name: 'ramji_long_4k_podcast_episode_final_v3_export.mp4' },
  },
];

async function stubAdminApi(page: Page) {
  await page.route('**/api/account', route => route.fulfill({ json: adminAccount }));
  await page.route('**/api/template-order*', route => route.fulfill({
    json: {
      revision: 1,
      presets: ['Clean Box Sweep', 'Clean Rise', 'Editorial Hero', 'Kinetic Glow', 'Classic'],
      motion: ['pop-single', 'karaoke-sweep', 'pill-marker', 'typewriter', 'spring-bounce', 'editorial-softline', 'neon-glow', 'heavy-outline', 'stacked-two-line', 'minimal-clean'],
    },
  }));
  await page.route('**/api/admin/users/*/activity*', route => route.fulfill({
    json: {
      more: false,
      rows: [{
        id: 'act-1',
        createdAt: '2026-12-24T10:00:00.000Z',
        status: 'completed',
        project: { id: 'proj-1', name: 'ramji_long_4k_podcast_episode_final_v3_export' },
        quota: { seconds: 366, state: 'used' },
      }],
    },
  }));
  await page.route('**/api/admin/users/*', route => route.fulfill({
    json: {
      user: {
        ...sampleUsers[0],
        profile: { phone: '+91 9876543210', city: 'Bengaluru', country: 'India', address1: '100 Feet Road Indiranagar' },
      },
      generation: sampleUsers[0].generation,
      storage: { bytes: 420 * 1024 * 1024, sourceBytes: 220 * 1024 * 1024, previewBytes: 120 * 1024 * 1024, exportBytes: 80 * 1024 * 1024, pendingBytes: 0, activeJobs: 1 },
      projects: [{ _id: 'proj-1', name: 'ramji_long_4k_podcast_episode_final_v3_export', updatedAt: '2026-12-24T10:00:00.000Z', bytes: 220 * 1024 * 1024, duration: 366 }],
      jobs: sampleJobs,
      subscriptions: [{ _id: 'sub-1', owner: { email: sampleUsers[0].email }, plan: 'web-studio', status: 'active', mode: 'live', paidThrough: '2027-01-24T00:00:00.000Z' }],
      payments: [{ _id: 'pay-1', owner: { email: sampleUsers[0].email }, plan: 'web-studio', mode: 'live', amount: 149900, currency: 'INR', paidAt: '2026-12-24T09:00:00.000Z' }],
    },
  }));
  await page.route('**/api/admin/jobs*', route => route.fulfill({ json: { rows: sampleJobs, more: false, cloudProcessing: true } }));
  await page.route('**/api/admin/billing*', route => route.fulfill({
    json: {
      configured: true,
      more: false,
      subscriptions: [{ _id: 'sub-1', owner: { email: sampleUsers[0].email }, plan: 'web-studio', status: 'active', mode: 'live', paidThrough: '2027-01-24T00:00:00.000Z' }],
      payments: [{ _id: 'pay-1', owner: { email: sampleUsers[0].email }, plan: 'web-studio', mode: 'live', amount: 149900, currency: 'INR', paidAt: '2026-12-24T09:00:00.000Z' }],
    },
  }));
  await page.route('**/api/admin/onboarding*', route => route.fulfill({
    json: {
      revision: 1,
      videos: [
        { id: 'vid-1', title: 'How to caption Hinglish reels with auto emphasis in 2 minutes', description: 'Walkthrough for creators.', path: '/videos/finance-0.mp4', poster: '', placement: 'both', published: true, editable: true },
        { id: 'vid-2', title: 'Clipper multi-lane B-roll editing guide', description: 'B-roll and audio layers.', path: '/videos/finance-0.mp4', poster: '', placement: 'studio', published: false, editable: false },
      ],
    },
  }));
  await page.route('**/api/admin/audit*', route => route.fulfill({
    json: {
      more: false,
      rows: [{
        _id: 'aud-1',
        actor: adminAccount.email,
        target: sampleUsers[0].email,
        entry: {
          action: 'User limits and manual plan updated',
          reason: 'Customer requested higher concurrent export allowance for campaign',
          at: '2026-12-24T11:15:00.000Z',
          before: { storageLimitBytes: 524288000, jobLimit: 2, adminWebPlan: null },
          after: { storageLimitBytes: 2147483648, jobLimit: 5, adminWebPlan: 'web-studio' },
        },
      }],
    },
  }));
  await page.route('**/api/admin?*', route => route.fulfill({
    json: {
      users: 3, activeUsers: 3, projects: 4, videos: 2, worker: 1, matchingUsers: 1,
      list: sampleUsers, recentJobs: sampleJobs,
      generation: { completed: 7, failed: 0, seconds: 967 },
      signups: 3, paidAccounts: 1, exports: 4, accountPreview: false,
      sourceBytes: 220 * 1024 * 1024, previewBytes: 120 * 1024 * 1024, exportBytes: 80 * 1024 * 1024, pendingBytes: 0, storage: 420 * 1024 * 1024,
      largestAccounts: [{ _id: sampleUsers[0]._id, email: sampleUsers[0].email, bytes: 420 * 1024 * 1024 }],
      cloud: [{ kind: 'transcription', waiting: 0, active: 1, failed: 0 }, { kind: 'render', waiting: 2, active: 0, failed: 1 }],
    },
  }));
  await page.route('**/api/admin', route => route.fulfill({
    json: {
      users: 3, activeUsers: 3, projects: 4, videos: 2, worker: 1, matchingUsers: 1,
      list: sampleUsers, recentJobs: sampleJobs,
      generation: { completed: 7, failed: 0, seconds: 967 },
      signups: 3, paidAccounts: 1, exports: 4, accountPreview: false,
      sourceBytes: 220 * 1024 * 1024, previewBytes: 120 * 1024 * 1024, exportBytes: 80 * 1024 * 1024, pendingBytes: 0, storage: 420 * 1024 * 1024,
      largestAccounts: [{ _id: sampleUsers[0]._id, email: sampleUsers[0].email, bytes: 420 * 1024 * 1024 }],
      cloud: [{ kind: 'transcription', waiting: 0, active: 1, failed: 0 }, { kind: 'render', waiting: 2, active: 0, failed: 1 }],
    },
  }));
}

async function assertNoOverflow(page: Page, label: string) {
  const report = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const pageOverflow = document.documentElement.scrollWidth - vw;
    const offenders: string[] = [];
    const tableScrolls: string[] = [];
    for (const table of Array.from(document.querySelectorAll('.owner-table, .history-scroll'))) {
      const diff = table.scrollWidth - table.clientWidth;
      if (diff > 2) tableScrolls.push(`${table.className} (+${diff}px)`);
    }
    for (const el of Array.from(document.querySelectorAll('.owner-console :is(.owner-panel, .owner-stats, tr, td, li, input, select, textarea, button, pre, p, h1, h2, h3)'))) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.right > vw + 1.5 || r.left < -1.5) {
        offenders.push(`${el.tagName}.${el.className} [${Math.round(r.left)}..${Math.round(r.right)} > ${vw}]`);
      }
      if (el.scrollWidth > el.clientWidth + 2 && !['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)) {
        offenders.push(`scroll:${el.tagName}.${el.className} (${el.scrollWidth}>${el.clientWidth})`);
      }
    }
    return { vw, pageOverflow, tableScrolls, offenders: offenders.slice(0, 10) };
  });
  expect(report.pageOverflow, `${label}: page horizontal overflow`).toBeLessThanOrEqual(1);
  expect(report.tableScrolls, `${label}: horizontal table scroll`).toEqual([]);
  expect(report.offenders, `${label}: elements overflowing viewport/box`).toEqual([]);
}

test('all 8 Admin tabs + User detail fit compactly with zero horizontal scroll at 390px and 320px', async ({ page }) => {
  await stubAdminApi(page);
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));

  for (const vp of [{ width: 390, height: 844 }, { width: 320, height: 720 }]) {
    await page.setViewportSize(vp);
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
    await assertNoOverflow(page, `${vp.width}px Overview`);

    // Users list + User detail
    await page.locator('.desk-bottom-nav').getByRole('button', { name: 'Users' }).click();
    await expect(page.getByRole('heading', { name: 'Users', exact: true })).toBeVisible();
    await assertNoOverflow(page, `${vp.width}px Users`);

    await page.getByRole('button', { name: 'Open ' + sampleUsers[0].email }).click();
    await expect(page.getByRole('heading', { name: sampleUsers[0].name })).toBeVisible();
    await assertNoOverflow(page, `${vp.width}px User Detail`);
    await page.getByRole('button', { name: 'All users' }).click();

    // Jobs
    await page.locator('.desk-bottom-nav').getByRole('button', { name: 'Jobs' }).click();
    await expect(page.getByRole('heading', { name: 'Jobs', exact: true })).toBeVisible();
    await assertNoOverflow(page, `${vp.width}px Jobs`);

    // Billing
    await page.locator('.desk-bottom-nav').getByRole('button', { name: 'Billing' }).click();
    await expect(page.getByRole('heading', { name: 'Billing', exact: true })).toBeVisible();
    await assertNoOverflow(page, `${vp.width}px Billing`);

    // Drawer tabs: Storage, Onboarding videos, Templates, Audit log
    for (const tabName of ['Storage', 'Onboarding videos', 'Templates', 'Audit log']) {
      await page.getByRole('button', { name: 'Open navigation menu' }).click();
      await page.locator('.desk-rail').getByRole('button', { name: tabName, exact: true }).click();
      await expect(page.getByRole('heading', { name: tabName, exact: true })).toBeVisible();
      if (tabName === 'Audit log') {
        await page.getByText('View changes').click();
      }
      await assertNoOverflow(page, `${vp.width}px ${tabName}`);
    }
  }
  expect(errors).toEqual([]);
});

test('all Captioner & Clipper user pages fit cleanly with zero text clipping or overflow at 390px and 320px', async ({ page }) => {
  await page.route('**/api/account', route => route.fulfill({ json: { ...adminAccount, accountPreview: true } }));
  await page.route('**/api/projects*', route => route.fulfill({
    json: {
      slotOccupied: false,
      activeProject: { id: 'proj-1', name: 'ramji long video txt' },
      more: false,
      projects: [
        { id: 'proj-1', name: 'ramji_long_4k_podcast_episode_final_v3', updatedAt: '2026-12-24T12:00:00.000Z', duration: 366, bytes: 180 * 1024 * 1024 },
        { id: 'proj-2', name: 'client_reel_with_hinglish_subtitles', updatedAt: '2026-12-23T12:00:00.000Z', duration: 92, bytes: 42 * 1024 * 1024 },
      ],
    },
  }));
  await page.route('**/api/exports*', route => route.fulfill({ json: [] }));
  await page.route('**/api/account/activity*', route => route.fulfill({
    json: {
      more: false,
      rows: [{
        id: 'act-1',
        createdAt: '2026-12-24T10:00:00.000Z',
        status: 'completed',
        project: { id: 'proj-1', name: 'ramji_long_4k_podcast_episode_final_v3' },
        quota: { seconds: 366, state: 'used' },
      }],
    },
  }));
  await page.route('**/api/billing*', route => route.fulfill({ json: { catalog: [], subscriptions: [], payments: [] } }));
  await page.route('**/api/clipper/usage*', route => route.fulfill({
    json: { usedSeconds: 120, limitSeconds: 1800, remainingSeconds: 1680, transcriptionAvailable: true, unlimited: true },
  }));
  await page.route('**/api/onboarding-videos*', route => route.fulfill({
    json: [
      { id: 'vid-1', title: 'How to caption Hinglish reels with auto emphasis', description: 'Quick guide.', path: '/videos/finance-0.mp4', poster: '', placement: 'both', published: true, editable: true },
    ],
  }));

  const routes = [
    '/studio',
    '/dashboard',
    '/subscription',
    '/subscription?tab=web',
    '/tutorials',
    '/plugins',
    '/support',
    '/profile',
    '/account',
    '/clipper/dashboard',
    '/clipper/plans',
    '/clipper/support',
  ];
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));

  for (const vp of [{ width: 390, height: 844 }, { width: 320, height: 720 }]) {
    await page.setViewportSize(vp);
    for (const url of routes) {
      await page.goto(url);
      await page.waitForTimeout(250);
      const report = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const pageOverflow = document.documentElement.scrollWidth - vw;
        const offenders: string[] = [];
        const scope = document.querySelector('.desk-main, .clipper-container');
        if (scope) {
          for (const el of Array.from(scope.querySelectorAll('button, a, .desk-drop-button, .desk-drop-button *, .desk-panel, .desk-video-card, .clipper-card, .clipper-dashboard-card, input, select'))) {
            const style = window.getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden') continue;
            const r = el.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) continue;
            if (r.right > vw + 1.5 || r.left < -1.5) {
              offenders.push(`${el.tagName}.${el.className} [${Math.round(r.left)}..${Math.round(r.right)} > ${vw}]`);
            }
            if (el.classList.contains('desk-drop-button') && el.scrollWidth > el.clientWidth + 2) {
              offenders.push(`drop-clip (${el.scrollWidth}>${el.clientWidth})`);
            }
          }
        }
        return { vw, pageOverflow, offenders: offenders.slice(0, 8) };
      });
      expect(report.pageOverflow, `${vp.width}px ${url}: horizontal overflow`).toBeLessThanOrEqual(1);
      expect(report.offenders, `${vp.width}px ${url}: clipped or overflowing elements`).toEqual([]);
    }
  }
  expect(errors).toEqual([]);
});
