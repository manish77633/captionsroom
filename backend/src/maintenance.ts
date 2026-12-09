import { randomUUID } from 'node:crypto';
import type { Queue } from 'bullmq';
import type { S3Client } from '@aws-sdk/client-s3';
import type { Logger } from 'pino';
import type { Types } from 'mongoose';
import { Processing, Project } from '../../shared/db.js';
import { queues, type QueueName } from '../../shared/editor.js';
import { discardUpload, uploadFields } from './uploads.js';

export type JobQueues=Record<QueueName,Queue>;
const minute=60_000;
const maintenanceKey='captionroom:maintenance';
const maintenanceLease=4*minute;
export function addProcessingJob(queue:JobQueues,kind:QueueName,record:string) {
  return queue[kind].add(kind,{record},{jobId:record,attempts:kind==='metadata'?1:3,
    backoff:{type:'exponential',delay:4000},removeOnComplete:1000,removeOnFail:1000});
}

type CleanupProject = {_id:Types.ObjectId;owner:Types.ObjectId;source?:string|null;preview?:string|null;thumbnail?:string|null};

export async function scheduleProjectCleanup(queue:JobQueues,project:CleanupProject) {
  if(!await Project.exists({_id:project._id,deleted:true,cleanupPending:true})) return;
  const active={project:project._id,kind:'cleanup',active:true};
  if(await Processing.exists(active)) return;
  const keys=[project.source,project.preview,project.thumbnail].filter((key):key is string=>Boolean(key));
  try {
    const job=await Processing.create({...active,owner:project.owner,snapshot:{keys}});
    await addProcessingJob(queue,'cleanup',String(job._id));
  } catch(error) {
    // The active project/kind index is the last arbiter if request and maintenance race.
    if((error as {code?:number}).code!==11000) throw error;
  }
}

export async function recoverProjectCleanup(queue:JobQueues,log:Logger) {
  const projects=await Project.find({cleanupPending:true,deleted:true})
    .sort({cleanupCheckedAt:1}).limit(25).select('owner source preview thumbnail').lean();
  await Promise.all(projects.map(async project=>{
    try {
      await Project.updateOne({_id:project._id,cleanupPending:true},
        {$set:{cleanupCheckedAt:new Date()}},{timestamps:false});
      await scheduleProjectCleanup(queue,project);
    } catch(error) {
      log.warn({project:String(project._id),error:error instanceof Error ? error.name : 'Error'},'Project cleanup will be retried');
    }
  }));
}

export function recoveryAction(status:string, queueStatus:string|undefined, reconciliations:number) {
  if(queueStatus==='completed' || queueStatus==='failed') return status==='cancelling' ? 'cancel' : 'fail';
  if(queueStatus && queueStatus!=='unknown') return 'wait';
  if(status==='cancelling') return 'cancel';
  return reconciliations<2 ? 'requeue' : 'fail';
}

async function removeExpiredUploads(s3:S3Client,bucket:string,log:Logger) {
  const expired=await Project.find({uploadExpires:{$lte:new Date(Date.now()-minute)},uploadKey:{$type:'string'}})
    .sort({uploadExpires:1}).limit(25).select('uploadKey uploadMultipartId').lean();
  await Promise.all(expired.map(async project=>{
    try {
      await discardUpload(s3,bucket,project.uploadKey!,project.uploadMultipartId,AbortSignal.timeout(20_000));
      // Never clear fields belonging to a replacement attempt.
      await Project.updateOne({_id:project._id,uploadKey:project.uploadKey},{$unset:uploadFields});
    } catch(error) {
      log.warn({project:String(project._id),error:error instanceof Error ? error.name : 'Error'},'Expired upload cleanup failed');
    }
  }));
}

async function reconcile(queue:JobQueues, log:Logger) {
  const now=Date.now();
  const stale=await Processing.find({active:true,$or:[
    {status:{$ne:'running'},updatedAt:{$lt:new Date(now-2*minute)}},
    {status:'running',updatedAt:{$lt:new Date(now-60*minute)}},
  ]}).sort({maintenanceCheckedAt:1,updatedAt:1}).limit(100).select('kind status updatedAt reconciliations').lean();
  for(const record of stale) {
    const kind=record.kind as QueueName;
    if(!queues.includes(kind) || !record.status) continue;
    const id=String(record._id);
    const ref=await queue[kind].getJob(id);
    const state=ref ? await ref.getState() : undefined;
    const action=recoveryAction(record.status,state,record.reconciliations ?? 0);
    const current={_id:record._id,active:true,status:record.status,updatedAt:record.updatedAt};
    if(action==='wait') {
      await Processing.updateOne(current,{$set:{maintenanceCheckedAt:new Date()}},{timestamps:false});
      continue;
    }
    if(action==='requeue') {
      const result=await Processing.updateOne(current,{$set:{status:'queued',progress:0},$unset:{error:1},$inc:{reconciliations:1}});
      if(result.modifiedCount) {
        await addProcessingJob(queue,kind,id);
        log.info({job:id,kind},'Recovered missing queue record');
      }
      continue;
    }
    if(action==='cancel') await Processing.updateOne(current,{$set:{status:'cancelled',active:false},$unset:{error:1}});
    else await Processing.updateOne(current,{$set:{status:'failed',active:false,error:'Processing could not be recovered. Try again.'}});
  }
}

export function startMaintenance(queue:JobQueues,s3:S3Client,bucket:string,log:Logger) {
  let running:Promise<void>|undefined;
  let commandsReady=false;
  const tick=()=>{
    if(running) return;
    running=(async()=>{
      const redis=await queue.cleanup.client;
      if(!commandsReady) {
        redis.defineCommand('captionroomAcquireMaintenance',{
          numberOfKeys:1,lua:"return redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2], 'NX')",
        });
        redis.defineCommand('captionroomReleaseMaintenance',{
          numberOfKeys:1,lua:"if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end",
        });
        commandsReady=true;
      }
      const token=randomUUID();
      if(await redis.runCommand('captionroomAcquireMaintenance',[maintenanceKey,token,maintenanceLease])!=='OK') return;
      try {
        const results=await Promise.allSettled([reconcile(queue,log),removeExpiredUploads(s3,bucket,log),recoverProjectCleanup(queue,log)]);
        if(results.some(result=>result.status==='rejected')) log.warn('A maintenance operation failed and will be retried');
      } finally {
        await redis.runCommand('captionroomReleaseMaintenance',[maintenanceKey,token]);
      }
    })().catch(()=>log.warn('Maintenance could not connect to storage or queue')).finally(()=>{running=undefined;});
  };
  const timer=setInterval(tick,minute);
  timer.unref();
  tick();
  return async()=>{clearInterval(timer);await running;};
}

