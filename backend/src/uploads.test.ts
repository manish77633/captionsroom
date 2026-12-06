import { S3Client } from '@aws-sdk/client-s3';
import { describe, expect, it } from 'vitest';
import { completionSchema, multipartPartSize, multipartPlan, signedParts, verifiedParts } from './uploads.js';

const last=5689341;
const size=4*multipartPartSize+last;
const plan=multipartPlan(size);
const receipts=plan.map(({partNumber})=>({partNumber,etag:'"'+(partNumber+10).toString(16)+'"'}));
const actual=plan.map(({partNumber,bytes})=>({PartNumber:partNumber,Size:bytes,ETag:receipts[partNumber-1].etag}));

describe('multipart uploads',()=>{
  it('creates fixed-size non-final parts with the precise final remainder',()=>{
    expect(plan.map(part=>part.bytes)).toEqual([multipartPartSize,multipartPartSize,multipartPartSize,multipartPartSize,last]);
    expect(multipartPlan(1024**3)).toHaveLength(128);
  });
  it('uses the provider receipts and sizes, normalizing only order',()=>{
    expect(verifiedParts(size,[...receipts].reverse(),actual)).toEqual(actual.map(({PartNumber,ETag})=>({PartNumber,ETag})));
    expect(verifiedParts(size,[...receipts.slice(1),receipts[1]],actual)).toBeNull();
    expect(verifiedParts(size,receipts,actual.slice(1))).toBeNull();
    expect(verifiedParts(size,receipts,[{...actual[0],ETag:'"f"'},...actual.slice(1)])).toBeNull();
    expect(verifiedParts(size,receipts,[{...actual[0],Size:1},...actual.slice(1)])).toBeNull();
  });
  it('validates completion receipts and keeps single-upload compatibility',()=>{
    expect(completionSchema.safeParse({}).success).toBe(true);
    expect(completionSchema.safeParse({parts:receipts}).success).toBe(true);
    expect(completionSchema.safeParse({parts:[{partNumber:510,etag:'garbled'}]}).success).toBe(false);
  });
  it('signs immutable part number, upload ID, and expected chunk length',async()=>{
    const s3=new S3Client({region:'auto',endpoint:'https://storage.example.invalid',
      credentials:{accessKeyId:'test',secretAccessKey:'test'},requestChecksumCalculation:'WHEN_REQUIRED'});
    try{
      const [first,second]=await signedParts(s3,'private-media','pending/key','upload1',multipartPartSize+1,900);
      for(const {partNumber,url} of [first,second]){
        const query=new URL(url).searchParams;
        expect(query.get('partNumber')).toBe(String(partNumber));
        expect(query.get('uploadId')).toBe('upload1');
        expect(query.get('X-Amz-SignedHeaders')).toBe('content-length;host');
      }
    }finally{s3.destroy();}
  });
});
