import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import bcrypt from 'bcryptjs';
import { describe, expect, it, vi } from 'vitest';
import { resolveEnvAdminCredentials, syncMongoEnvAdmin } from './mongo-admin.js';

describe('mongo-admin', () => {
  it('resolves credentials from process.env before preview file', () => {
    const creds = resolveEnvAdminCredentials(
      { ADMIN_EMAIL: 'Owner@Example.com', ADMIN_PASSWORD: 'StrongPassword123' },
      'production',
    );
    expect(creds).toEqual({ email: 'owner@example.com', password: 'StrongPassword123' });
  });

  it('falls back to preview file in development when env vars are omitted', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cr-admin-'));
    const file = join(dir, '.env.account-preview');
    try {
      writeFileSync(file, 'ADMIN_EMAIL=Admin@Gmail.com\nADMIN_PASSWORD=PreviewPass123\n');
      expect(resolveEnvAdminCredentials({}, 'development', file)).toEqual({
        email: 'admin@gmail.com',
        password: 'PreviewPass123',
      });
      expect(resolveEnvAdminCredentials({}, 'production', file)).toBeUndefined();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('upserts verified admin user with bcrypt password hash', async () => {
    const updateOne = vi.fn().mockResolvedValue({ acknowledged: true });
    const synced = await syncMongoEnvAdmin({ updateOne }, { email: 'admin@gmail.com', password: 'PreviewPass123' });
    expect(synced).toBe(true);
    expect(updateOne).toHaveBeenCalledTimes(1);
    const [filter, update, options] = updateOne.mock.calls[0];
    expect(filter).toEqual({ email: 'admin@gmail.com' });
    expect(update.$set.role).toBe('admin');
    expect(update.$set.disabled).toBe(false);
    expect(update.$set.emailVerifiedAt).toBeInstanceOf(Date);
    expect(await bcrypt.compare('PreviewPass123', update.$set.hash)).toBe(true);
    expect(options).toEqual({ upsert: true });
  });
});
