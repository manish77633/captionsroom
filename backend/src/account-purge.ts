import {AbortMultipartUploadCommand,DeleteObjectsCommand,ListMultipartUploadsCommand,ListObjectsV2Command,type S3Client} from '@aws-sdk/client-s3';

export async function purgeAccountMedia(client:S3Client,bucket:string,owner:string,signal:AbortSignal){
  const pending='pending-uploads/'+owner+'/';
  // Remove in-progress multipart uploads before removing completed objects.
  let keyMarker:string|undefined;
  let uploadMarker:string|undefined;
  do {
    const uploads=await client.send(new ListMultipartUploadsCommand({Bucket:bucket,Prefix:pending,KeyMarker:keyMarker,
      UploadIdMarker:uploadMarker,MaxUploads:100}),{abortSignal:signal});
    for(const upload of uploads.Uploads??[]){
      if(!upload.Key?.startsWith(pending) || !upload.UploadId) throw new Error('Unexpected multipart upload key');
      await client.send(new AbortMultipartUploadCommand({Bucket:bucket,Key:upload.Key,UploadId:upload.UploadId}),
        {abortSignal:signal}).catch(error=>{if(error.name!=='NoSuchUpload') throw error;});
    }
    keyMarker=uploads.IsTruncated?uploads.NextKeyMarker:undefined;
    uploadMarker=uploads.IsTruncated?uploads.NextUploadIdMarker:undefined;
    if(uploads.IsTruncated && !keyMarker) throw new Error('Multipart listing did not return the next page');
  } while(keyMarker);

  for(const prefix of [pending,'users/'+owner+'/']){
    // Fetch the first remaining batch after each deletion until the prefix is empty.
    while(true){
      const batch=await client.send(new ListObjectsV2Command({Bucket:bucket,Prefix:prefix,MaxKeys:500}),{abortSignal:signal});
      const objects=(batch.Contents??[]).map(({Key})=>{
        if(!Key?.startsWith(prefix)) throw new Error('Unexpected account object key');
        return {Key};
      });
      if(!objects.length) break;
      const deleted=await client.send(new DeleteObjectsCommand({Bucket:bucket,Delete:{Objects:objects,Quiet:true}}),{abortSignal:signal});
      if(deleted.Errors?.length) throw new Error('Some account objects could not be removed');
    }
  }
}
