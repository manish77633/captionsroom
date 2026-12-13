import {randomUUID} from 'node:crypto';
import {Types} from 'mongoose';
import {Processing,Project,User} from './db.js';

export async function acquireAccountQuota(user:string | Types.ObjectId,leaseMs:number){
  const token=randomUUID();
  const result=await User.updateOne({_id:user,disabled:false,$or:[
    {quotaLeaseUntil:null},{quotaLeaseUntil:{$lt:new Date()}},
  ]},{$set:{quotaLeaseUntil:new Date(Date.now()+leaseMs),quotaLeaseToken:token}},{timestamps:false});
  return result.modifiedCount?token:null;
}

export async function releaseAccountQuota(user:string | Types.ObjectId, token:string){
  await User.updateOne({_id:user,quotaLeaseToken:token},
    {$unset:{quotaLeaseUntil:1,quotaLeaseToken:1}},{timestamps:false});
}

export async function accountStorageUsage(user:string | Types.ObjectId,excludePending?:Types.ObjectId) {
  const owner=typeof user==='string'?new Types.ObjectId(user):user;
  const reservation={ $and:[{$ne:['$deleted',true]},{$gt:['$uploadExpires',new Date()]},
    ...(excludePending ? [{$ne:['$_id',excludePending]}] : [])] };
  const [projects,jobs] = await Promise.all([
    Project.aggregate<{sourceBytes:number;previewBytes:number;pendingBytes:number}>([
      {$match:{owner}},
      {$group:{_id:null,sourceBytes:{$sum:'$bytes'},
        previewBytes:{$sum:{$add:[{$ifNull:['$previewBytes',0]},{$ifNull:['$thumbnailBytes',0]}]}},
        pendingBytes:{$sum:{$cond:[reservation,{$ifNull:['$uploadBytes',0]},0]}}}},
    ]),
    Processing.aggregate<{jobs:number;exportBytes:number;activeJobs:number;transcriptionTokens:number;transcriptionCalls:number}>([
      {$match:{owner,kind:{$in:['render','transcription']}}},
      {$group:{_id:null,jobs:{$sum:1},exportBytes:{$sum:{$cond:[{$and:[{$eq:['$kind','render']},{$in:['$status',['completed','deleted']]}]},{$ifNull:['$bytes',0]},0]}},
        activeJobs:{$sum:{$cond:['$active',1,0]}},
        transcriptionTokens:{$sum:{$ifNull:['$apiTokens','$usage.totalTokenCount',0]}},
        transcriptionCalls:{$sum:{$ifNull:['$apiCalls',{$cond:[{$eq:['$kind','transcription']},{$cond:['$usage',1,0]},0]}]}}}},
    ]),
  ]);
  const {sourceBytes=0,previewBytes=0,pendingBytes=0}=projects[0] || {};
  const {exportBytes=0,activeJobs=0,jobs:count=0,transcriptionTokens=0,transcriptionCalls=0}=jobs[0] || {};
  return {bytes:sourceBytes+previewBytes+exportBytes,sourceBytes,previewBytes,exportBytes,pendingBytes,activeJobs,jobs:count,transcriptionTokens,transcriptionCalls};
}
