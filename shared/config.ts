import { z } from 'zod';

export const storageEnv = z.object({
  MONGODB_URI:z.string().min(1), REDIS_URL:z.url(),
  R2_ENDPOINT:z.url(), R2_ACCESS_KEY_ID:z.string().min(1), R2_SECRET_ACCESS_KEY:z.string().min(1),
  R2_BUCKET_NAME:z.string().min(1),
  MAX_VIDEO_DURATION_SECONDS:z.coerce.number().int().min(1).max(1800).default(300),
});
export type StorageEnv = z.infer<typeof storageEnv>;
export function redisConnection(value:string) {
  const address = new URL(value);
  if (!['redis:','rediss:'].includes(address.protocol)) throw new Error('Expected a Redis URL');
  return {
    host:address.hostname, port:Number(address.port || 6379),
    username:address.username ? decodeURIComponent(address.username) : undefined,
    password:address.password ? decodeURIComponent(address.password) : undefined,
    db:Number(address.pathname.slice(1) || 0),
    tls:address.protocol === 'rediss:' ? {} : undefined,
  };
}

