import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { z } from 'zod';

type AdminUserModel = {
  updateOne(
    filter: { email: string },
    update: { $set: { name: string; role: 'admin'; disabled: boolean; hash: string; emailVerifiedAt: Date } },
    options: { upsert: true },
  ): Promise<unknown>;
};

const envEmailSchema = z.email().max(254).transform(value => value.toLowerCase());
const envPasswordSchema = z.string().min(8).max(72).refine(value => Buffer.byteLength(value) <= 72);

/** Resolve admin credentials from process env or development preview credentials file. */
export function resolveEnvAdminCredentials(
  env: NodeJS.ProcessEnv,
  nodeEnv: string,
  previewFile = fileURLToPath(new URL('../.env.account-preview', import.meta.url)),
): { email: string; password: string } | undefined {
  let rawEmail = env.ADMIN_EMAIL?.trim();
  let rawPassword = env.ADMIN_PASSWORD;
  if ((!rawEmail || !rawPassword) && nodeEnv !== 'production' && existsSync(previewFile)) {
    const parsed = parseEnv(readFileSync(previewFile, 'utf8'));
    rawEmail ||= parsed.ADMIN_EMAIL?.trim();
    rawPassword ||= parsed.ADMIN_PASSWORD;
  }
  if (!rawEmail || !rawPassword) return undefined;
  const email = envEmailSchema.parse(rawEmail);
  const password = envPasswordSchema.parse(rawPassword);
  return { email, password };
}

/** Ensure the configured administrator account exists with a current password hash and admin role. */
export async function syncMongoEnvAdmin(User: AdminUserModel, credentials: { email: string; password: string } | undefined) {
  if (!credentials) return false;
  const hash = await bcrypt.hash(credentials.password, 12);
  await User.updateOne(
    { email: credentials.email },
    { $set: { name: 'Administrator', role: 'admin', disabled: false, hash, emailVerifiedAt: new Date() } },
    { upsert: true },
  );
  return true;
}
