import { S3Client } from '@aws-sdk/client-s3';
import type { StorageEnv } from './config.js';
export function storageClient(env:StorageEnv) {
  return new S3Client({endpoint:env.R2_ENDPOINT,region:'auto',
    credentials:{accessKeyId:env.R2_ACCESS_KEY_ID,secretAccessKey:env.R2_SECRET_ACCESS_KEY},
    requestChecksumCalculation:'WHEN_REQUIRED', responseChecksumValidation:'WHEN_REQUIRED',
  });
}

