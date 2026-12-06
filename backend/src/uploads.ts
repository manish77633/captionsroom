import {
  AbortMultipartUploadCommand, CompleteMultipartUploadCommand, CreateMultipartUploadCommand,
  DeleteObjectCommand, HeadObjectCommand, ListPartsCommand, UploadPartCommand, type S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { z } from 'zod';

export const multipartPartSize = 8*1024**2;
export const multipartThreshold = 32*1024**2;
const multipartLimit = 1024**3/multipartPartSize;
const etag = z.string().min(3).max(256).regex(/^"[a-f\d-]+"$/i);
export const uploadTokenSchema = z.object({uploadToken:z.uuid().optional()});
export const completionSchema = uploadTokenSchema.extend({
  parts:z.array(z.object({partNumber:z.number().int().min(1).max(multipartLimit),etag})).max(multipartLimit).optional(),
});
type Receipt = NonNullable<z.infer<typeof completionSchema>['parts']>[number];
type Part = {PartNumber?:number;ETag?:string;Size?:number};

export const uploadFields = {uploadKey:1,uploadMime:1,uploadBytes:1,uploadExpires:1,uploadMultipartId:1,uploadToken:1} as const;

export function multipartPlan(bytes:number) {
  return Array.from({length:Math.ceil(bytes/multipartPartSize)},(_,index)=>({
    partNumber:index+1,bytes:Math.min(multipartPartSize,bytes-index*multipartPartSize),
  }));
}
export function verifiedParts(bytes:number, receipts:Receipt[], actual:Part[]) {
  const plan=multipartPlan(bytes);
  if(receipts.length!==plan.length || actual.length!==plan.length) return null;
  const supplied=new Map(receipts.map(item=>[item.partNumber,item.etag]));
  const uploaded=new Map(actual.map(item=>[item.PartNumber,item]));
  const verified=plan.map(({partNumber,bytes})=>{
    const match=uploaded.get(partNumber);
    const provided=supplied.get(partNumber);
    if(!provided || match?.ETag!==provided || match.Size!==bytes) return null;
    return {PartNumber:partNumber,ETag:provided};
  });
  return verified.some(item=>item===null) ? null : verified.filter(item=>item!==null);
}

function objectMissing(error:unknown) {
  return (error as {$metadata?:{httpStatusCode?:number}}).$metadata?.httpStatusCode===404;
}

export async function stageMultipart(client:S3Client,bucket:string,key:string,mime:string) {
  const {UploadId}=await client.send(new CreateMultipartUploadCommand({Bucket:bucket,Key:key,ContentType:mime}));
  if(!UploadId) throw new Error('Storage did not return an upload identifier');
  return UploadId;
}

export function signedParts(client:S3Client,bucket:string,key:string,uploadId:string,bytes:number,expiresIn:number) {
  return Promise.all(multipartPlan(bytes).map(async part=>({
    partNumber:part.partNumber,
    url:await getSignedUrl(client,new UploadPartCommand({
      Bucket:bucket,Key:key,UploadId:uploadId,PartNumber:part.partNumber,ContentLength:part.bytes,
    }),{expiresIn,signableHeaders:new Set(['content-length'])}),
  })));
}

export async function discardUpload(client:S3Client,bucket:string,key:string,uploadId?:string|null,signal=AbortSignal.timeout(20_000)) {
  if(uploadId) {
    await client.send(new AbortMultipartUploadCommand({Bucket:bucket,Key:key,UploadId:uploadId}),{abortSignal:signal})
      .catch(error=>{if(!objectMissing(error)) throw error;});
  }
  await client.send(new DeleteObjectCommand({Bucket:bucket,Key:key}),{abortSignal:signal});
}

export function headUpload(client:S3Client,bucket:string,key:string) {
  return client.send(new HeadObjectCommand({Bucket:bucket,Key:key})).catch(error=>{
    if(objectMissing(error)) return null;
    throw error;
  });
}

export async function confirmMultipart(client:S3Client,bucket:string,key:string,uploadId:string,bytes:number,receipts:Receipt[]) {
  const existing=await headUpload(client,bucket,key);
  if(existing) return existing; // Completion succeeded before an earlier request was interrupted.
  try {
    const actual=await client.send(new ListPartsCommand({Bucket:bucket,Key:key,UploadId:uploadId}));
    const parts=verifiedParts(bytes,receipts,actual.Parts || []);
    if(!parts || actual.IsTruncated) return null;
    await client.send(new CompleteMultipartUploadCommand({Bucket:bucket,Key:key,UploadId:uploadId,MultipartUpload:{Parts:parts}}));
  } catch(error) {
    if(!objectMissing(error)) throw error;
    // A concurrent confirmation may have completed and consumed this upload ID.
  }
  return headUpload(client,bucket,key);
}

