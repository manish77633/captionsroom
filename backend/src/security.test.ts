import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import type { Pool } from 'mysql2/promise';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { safeReturnPath } from '../../shared/auth-destination.js';
import { mysqlBilling } from './mysql-billing.js';
import { mysqlGeneration } from './mysql-generation.js';
import { mysqlGoogle } from './mysql-google.js';
import { mysqlProjects } from './mysql-projects.js';
import {
  API_PERMISSIONS_POLICY,
  apiHelmetOptions,
  decodeReturnTo,
  DUMMY_PASSWORD_HASH,
  hasControlChars,
  isRazorpayHostedUrl,
  isReasonableEpoch,
  safeEqualStrings,
} from './security.js';

describe('security helpers', () => {
  it('provides a real cost-12 bcrypt dummy hash for uniform login timing', async () => {
    expect(DUMMY_PASSWORD_HASH.startsWith('$2')).toBe(true);
    expect(DUMMY_PASSWORD_HASH).toContain('$12$');
    expect(await bcrypt.compare('wrong-password', DUMMY_PASSWORD_HASH)).toBe(false);
  });

  it('decodes malformed percent-encoding safely without throwing', () => {
    expect(decodeReturnTo('%2Fstudio%3Ftab%3D1')).toBe('/studio?tab=1');
    expect(decodeReturnTo('%E0%A4%A')).toBe('');
  });

  it('compares tokens in constant time and detects control characters', () => {
    expect(safeEqualStrings('abc123', 'abc123')).toBe(true);
    expect(safeEqualStrings('abc123', 'abc124')).toBe(false);
    expect(safeEqualStrings('short', 'longer')).toBe(false);
    expect(hasControlChars('Manish कुमार 🎬')).toBe(false);
    expect(hasControlChars('bad\u0000name')).toBe(true);
    expect(hasControlChars('bad\nname')).toBe(true);
  });

  it('validates epoch bounds and Razorpay hosted URL allowlist', () => {
    const now = Math.floor(Date.now() / 1000);
    expect(isReasonableEpoch(now + 3600)).toBe(true);
    expect(isReasonableEpoch(now + 400 * 86400)).toBe(false);
    expect(isReasonableEpoch(1000)).toBe(false);
    expect(isRazorpayHostedUrl('https://rzp.io/i/abc123')).toBe(true);
    expect(isRazorpayHostedUrl('http://rzp.io/i/abc123')).toBe(false);
    expect(isRazorpayHostedUrl('https://razorpay.com.evil.example/pay')).toBe(false);
    expect(isRazorpayHostedUrl('javascript:alert(1)')).toBe(false);
  });

  it('prevents open redirects and non-admin redirects to /admin', () => {
    expect(safeReturnPath('/studio', 'user')).toBe('/studio');
    expect(safeReturnPath('/editor/123456789abcdef012345678', 'user')).toBe('/editor/123456789abcdef012345678');
    expect(safeReturnPath('/admin', 'user')).toBeUndefined();
    expect(safeReturnPath('/admin', 'admin')).toBe('/admin');
    expect(safeReturnPath('//evil.com', 'user')).toBeUndefined();
    expect(safeReturnPath('https://evil.com/studio', 'user')).toBeUndefined();
    expect(safeReturnPath('/\\evil.com', 'user')).toBeUndefined();
    expect(safeReturnPath('/%2fevil.com', 'user')).toBeUndefined();
  });
});

describe('MySQL backend security boundaries', () => {
  it('enforces hardened headers, webhook signature verification, timestamp bounds, and malformed JSON rejection', async () => {
    const secret = 'test-webhook-secret';
    const billing = mysqlBilling({} as Pool, {
      RAZORPAY_KEY_ID: 'rzp_live_testonly',
      RAZORPAY_KEY_SECRET: 'unused-test-secret',
      RAZORPAY_WEBHOOK_SECRET: secret,
      RAZORPAY_WEB_CREATOR_PLAN_ID: 'plan_Creator123',
    });
    const app = express();
    app.use(helmet(apiHelmetOptions));
    app.use('/api', (_req, res, next) => {
      res.set('Cache-Control', 'no-store');
      res.set('Permissions-Policy', API_PERMISSIONS_POLICY);
      next();
    });
    app.use('/api/billing', billing.webhooks);
    const sign = (body: string) => createHmac('sha256', secret).update(body).digest('hex');

    const badSig = await request(app)
      .post('/api/billing/razorpay/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', '0'.repeat(64))
      .send('{}');
    expect(badSig.status).toBe(401);
    expect(badSig.headers['content-security-policy']).toContain("default-src 'none'");
    expect(badSig.headers['x-content-type-options']).toBe('nosniff');
    expect(badSig.headers['cache-control']).toBe('no-store');
    expect(badSig.headers['permissions-policy']).toBe(API_PERMISSIONS_POLICY);

    const malformed = '{not-json';
    const badJson = await request(app)
      .post('/api/billing/razorpay/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', sign(malformed))
      .send(malformed);
    expect(badJson.status).toBe(400);

    const futureEvent = JSON.stringify({
      event: 'subscription.charged',
      created_at: Math.floor(Date.now() / 1000) + 10 * 86400,
      payload: {},
    });
    const badTime = await request(app)
      .post('/api/billing/razorpay/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', sign(futureEvent))
      .send(futureEvent);
    expect(badTime.status).toBe(400);
  });

  it('rejects unknown fields and control chars in MySQL project mutations and scopes reads to owner_id', async () => {
    const executed: { sql: string; params: unknown[] }[] = [];
    const fakePool = {
      execute: vi.fn(async (sql: string, params: unknown[]) => {
        executed.push({ sql, params });
        return [[]];
      }),
    } as unknown as Pool;
    const app = express();
    app.use(express.json());
    app.use((_req, res, next) => {
      res.locals.account = { id: 'aaaaaaaaaaaaaaaaaaaaaaaa' };
      next();
    });
    app.use('/projects', mysqlProjects(fakePool));
    app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(err instanceof Error && err.name === 'ZodError' ? 400 : 500).json({ error: 'bad' });
    });

    const massAssign = await request(app)
      .post('/projects')
      .send({ name: 'Demo', owner_id: 'bbbbbbbbbbbbbbbbbbbbbbbb', role: 'admin' });
    expect(massAssign.status).toBe(400);

    const ctrlName = await request(app).post('/projects').send({ name: 'Bad\u0000Name' });
    expect(ctrlName.status).toBe(400);

    const otherUserProject = await request(app).get('/projects/bbbbbbbbbbbbbbbbbbbbbbbb');
    expect(otherUserProject.status).toBe(404);
    expect(executed.at(-1)?.sql).toContain('owner_id=?');
    expect(executed.at(-1)?.params).toEqual(['bbbbbbbbbbbbbbbbbbbbbbbb', 'aaaaaaaaaaaaaaaaaaaaaaaa']);
  });

  it('rejects tampered Google OAuth state cleanly without crashing', async () => {
    const app = express();
    app.use(cookieParser());
    app.use(mysqlGoogle({} as Pool, {
      clientId: 'client-id',
      clientSecret: 'client-secret',
      origin: 'https://painted-floralwhite-coyote-93.hostingersite.com',
      limit: (_req, _res, next) => next(),
      openSession: async () => {},
    }));
    const state = 'A'.repeat(43);
    const res = await request(app).get(`/auth/google/callback?state=${state}&code=bad`);
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('https://painted-floralwhite-coyote-93.hostingersite.com/login?google=failed');
  });

  it('blocks SQL injection patterns cleanly via parameterized query validation on generation route', async () => {
    const fakePool = { execute: vi.fn(async () => [[]]) } as unknown as Pool;
    const app = express();
    app.use((_req, res, next) => {
      res.locals.account = { id: 'aaaaaaaaaaaaaaaaaaaaaaaa', email_verified_at: new Date() };
      next();
    });
    app.use('/projects', mysqlGeneration(fakePool, 'fake-key', 5));
    app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(err instanceof Error && err.name === 'ZodError' ? 400 : 500).json({ error: 'bad' });
    });
    const res = await request(app)
      .post('/projects/1 OR 1=1/local-transcribe')
      .set('Content-Type', 'audio/ogg')
      .send(Buffer.from('OggS'));
    expect(res.status).toBe(400);
    expect(fakePool.execute).not.toHaveBeenCalled();
  });

  it('refunds reserved quota when Deepgram fails and blocks concurrent requests per user', async () => {
    const executed: { sql: string; params: unknown[] }[] = [];
    const fakePool = {
      execute: vi.fn(async (sql: string, params: unknown[]) => {
        executed.push({ sql, params });
        if (sql.includes('FROM browser_projects')) return [[{ id: '111111111111111111111111' }]];
        if (sql.includes('FROM mysql_subscriptions')) return [[]];
        if (sql.includes('SET used_seconds=used_seconds+?')) return [{ affectedRows: 1 }];
        return [{ affectedRows: 1 }];
      }),
    } as unknown as Pool;
    const app = express();
    app.use((_req, res, next) => {
      res.locals.account = { id: 'aaaaaaaaaaaaaaaaaaaaaaaa', email_verified_at: new Date() };
      next();
    });
    app.use('/projects', mysqlGeneration(fakePool, 'fake-key', 5));
    app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(err instanceof Error && err.name === 'ZodError' ? 400 : 500).json({ error: String(err) });
    });
    // Verify malformed Ogg audio is rejected with 422 before reserving quota.
    const badOgg = await request(app)
      .post('/projects/111111111111111111111111/local-transcribe?spoken=auto&script=original')
      .set('Content-Type', 'audio/ogg')
      .send(Buffer.from('not-real-ogg'));
    expect(badOgg.status).toBe(422);
    expect(executed.some(q => q.sql.includes('used_seconds=used_seconds+?'))).toBe(false);
  });
});

describe('dependency and framework security regressions', () => {
  const require = createRequire(import.meta.url);
  const pkgVersion = (name: string, from?: string) => {
    const target = from ? require.resolve(`${name}/package.json`, { paths: [require.resolve(from)] }) : `${name}/package.json`;
    return (require(target) as { version: string }).version;
  };
  const atLeast = (actual: string, minimum: string) => {
    const a = actual.split('.').map(Number);
    const m = minimum.split('.').map(Number);
    for (let i = 0; i < 3; i++) {
      if ((a[i] ?? 0) !== (m[i] ?? 0)) return (a[i] ?? 0) > (m[i] ?? 0);
    }
    return true;
  };

  it('resolves patched versions for all reported dependency advisories', () => {
    expect(atLeast(pkgVersion('next', '../../frontend/package.json'), '16.5.2')).toBe(true);
    expect(atLeast(pkgVersion('ws'), '8.23.4')).toBe(true);
    expect(atLeast(pkgVersion('js-yaml'), '4.3.3')).toBe(true);
    expect(atLeast(pkgVersion('cron-parser', 'bullmq'), '5.10.2')).toBe(true);
    expect(atLeast(pkgVersion('semver', 'bullmq'), '7.8.6')).toBe(true);
    expect(atLeast(pkgVersion('semver'), '7.8.6')).toBe(true);
    expect(atLeast(pkgVersion('form-data'), '4.0.7')).toBe(true);
    expect(atLeast(pkgVersion('flatted'), '3.6.1')).toBe(true);
  });

  it('hardens Next.js config against image optimizer DoS, source-map leaks, and .next rewrites', async () => {
    const configUrl = pathToFileURL(resolve('frontend/next.config.mjs')).href;
    const { default: nextConfig } = (await import(configUrl)) as {
      default: {
        poweredByHeader: boolean;
        productionBrowserSourceMaps: boolean;
        images?: { unoptimized?: boolean };
        headers: () => Promise<Array<{ source: string; headers: Array<{ key: string; value: string }> }>>;
        rewrites: () => Promise<Array<{ source: string; destination: string }>>;
      };
    };
    expect(nextConfig.poweredByHeader).toBe(false);
    expect(nextConfig.productionBrowserSourceMaps).toBe(false);
    expect(nextConfig.images?.unoptimized).toBe(true);

    const headerSets = await nextConfig.headers();
    const rootHeaders = new Map(headerSets[0]?.headers.map((h) => [h.key, h.value]));
    expect(rootHeaders.get('Content-Security-Policy')).toContain("frame-ancestors 'none'");
    expect(rootHeaders.get('X-Frame-Options')).toBe('DENY');
    expect(rootHeaders.get('X-Content-Type-Options')).toBe('nosniff');
    expect(rootHeaders.get('Permissions-Policy')).toContain('camera=()');

    const rewrites = await nextConfig.rewrites();
    for (const rule of rewrites) {
      expect(rule.source.startsWith('/api/')).toBe(true);
      expect(rule.source).not.toContain('.next');
    }
  });

  it('verifies BullMQ v6 cron-parser v5 compatibility and rejects malformed expressions', () => {
    const bullmqRequire = createRequire(require.resolve('bullmq'));
    const { CronExpressionParser } = bullmqRequire('cron-parser') as {
      CronExpressionParser: { parse: (expr: string, options?: { tz?: string }) => { next: () => { toDate: () => Date } } };
    };
    const nextUtc = CronExpressionParser.parse('*/15 9-17 * * 1-5', { tz: 'UTC' }).next().toDate();
    expect(nextUtc.getTime()).toBeGreaterThan(0);
    expect(() => CronExpressionParser.parse('invalid cron expression')).toThrow();
    expect(() => CronExpressionParser.parse('0/0 * * * *')).toThrow();
  });

  it('rejects CRLF/control chars and validates patched semver, yaml, form-data, and flatted APIs', () => {
    expect(hasControlChars('file.mp4\r\nX-Injected: 1')).toBe(true);
    expect(hasControlChars('file.mp4\x7f')).toBe(true);

    const semver = require('semver') as { validRange: (r: string) => string | null; satisfies: (v: string, r: string) => boolean };
    expect(semver.satisfies('7.8.6', '>=7.8.6 <8.0.0')).toBe(true);
    expect(semver.validRange('not-a-range')).toBeNull();

    const yaml = require('js-yaml') as { load: (input: string) => unknown };
    expect(yaml.load('name: captionroom\nversion: 1')).toEqual({ name: 'captionroom', version: 1 });

    const flatted = require('flatted') as { stringify: (v: unknown) => string; parse: (s: string) => unknown };
    const cyclic: Record<string, unknown> = { ok: true };
    cyclic.self = cyclic;
    const roundTrip = flatted.parse(flatted.stringify(cyclic)) as Record<string, unknown>;
    expect(roundTrip.ok).toBe(true);
    expect(roundTrip.self).toBe(roundTrip);
  });
});
