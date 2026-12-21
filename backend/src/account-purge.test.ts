import {AbortMultipartUploadCommand,DeleteObjectsCommand,ListMultipartUploadsCommand,ListObjectsV2Command,type S3Client} from '@aws-sdk/client-s3';
import {expect,it,vi} from 'vitest';
import {purgeAccountMedia} from './account-purge.js';

it('removes account multipart uploads and object batches within the two account prefixes',async()=>{
  const owner='0123456789abcdef01234567';
  const pending='pending-uploads/'+owner+'/';
  const media='users/'+owner+'/';
  const listing=new Map([[pending,[{Key:pending+'single'}]],[media,[{Key:media+'projects/id/original/file'}]]]);
  const send=vi.fn(async(command)=>{
    if(command instanceof ListMultipartUploadsCommand) return {Uploads:[{Key:pending+'multipart',UploadId:'fixture'}]};
    if(command instanceof AbortMultipartUploadCommand) return {};
    if(command instanceof ListObjectsV2Command) return {Contents:listing.get(command.input.Prefix!)??[]};
    if(command instanceof DeleteObjectsCommand){
      for(const [prefix,objects] of listing) listing.set(prefix,objects.filter(object=>!command.input.Delete?.Objects?.some(item=>item.Key===object.Key)));
      return {};
    }
    throw new Error('Unexpected command');
  });
  await purgeAccountMedia({send} as unknown as S3Client,'fixture',owner,AbortSignal.timeout(1000));
  const aborted=send.mock.calls.map(([command])=>command).filter(command=>command instanceof AbortMultipartUploadCommand);
  expect(aborted.map(command=>command.input)).toEqual([{Bucket:'fixture',Key:pending+'multipart',UploadId:'fixture'}]);
  const deletes=send.mock.calls.map(([command])=>command).filter(command=>command instanceof DeleteObjectsCommand);
  expect(deletes.flatMap(command=>command.input.Delete?.Objects)).toEqual([{Key:pending+'single'},{Key:media+'projects/id/original/file'}]);
});

it('rejects an unexpected key without deleting it',async()=>{
  const send=vi.fn(async(command)=>{
    if(command instanceof ListMultipartUploadsCommand) return {};
    if(command instanceof ListObjectsV2Command) return {Contents:[{Key:'users/other-account/video'}]};
    throw new Error('Unexpected command');
  });
  await expect(purgeAccountMedia({send} as unknown as S3Client,'fixture','0123456789abcdef01234567',AbortSignal.timeout(1000))).rejects.toThrow('Unexpected account object key');
  expect(send.mock.calls.some(([command])=>command instanceof DeleteObjectsCommand)).toBe(false);
});
