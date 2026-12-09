import { Types } from 'mongoose';
import type { Logger } from 'pino';
import { describe, expect, it, vi } from 'vitest';
import { Processing, Project, Subscription, SubscriptionPayment, User } from '../../shared/db.js';
import { recoverProjectCleanup, recoveryAction, scheduleProjectCleanup, type JobQueues } from './maintenance.js';

describe('durable job reconciliation',()=>{
  it('leaves healthy queue records for BullMQ',()=>{
    for(const state of ['active','waiting','prioritized','delayed']) {
      expect(recoveryAction('running',state,0)).toBe('wait');
    }
  });
  it('recovers missing queue records with a bounded retry budget',()=>{
    expect(recoveryAction('queued',undefined,0)).toBe('requeue');
    expect(recoveryAction('retrying','unknown',1)).toBe('requeue');
    expect(recoveryAction('running',undefined,2)).toBe('fail');
  });
  it('settles terminal records without reviving cancellations',()=>{
    expect(recoveryAction('cancelling',undefined,0)).toBe('cancel');
    expect(recoveryAction('cancelling','failed',0)).toBe('cancel');
    expect(recoveryAction('running','failed',0)).toBe('fail');
    expect(recoveryAction('running','completed',0)).toBe('fail');
  });
  it('recovers a durable deletion when the first cleanup job insert failed',async()=>{
    const _id=new Types.ObjectId(), owner=new Types.ObjectId(), jobId=new Types.ObjectId();
    const project={_id,owner,source:'demo-original',preview:'demo-preview',thumbnail:'demo-thumbnail'};
    const add=vi.fn().mockResolvedValue(undefined);
    const queue={cleanup:{add}} as unknown as JobQueues;
    const marker=vi.spyOn(Project,'exists').mockResolvedValue({_id} as never);
    const active=vi.spyOn(Processing,'exists').mockResolvedValue(null);
    const insert=vi.spyOn(Processing,'create').mockRejectedValueOnce(new Error('Test write unavailable')).mockResolvedValue({_id:jobId} as never);
    const select=vi.fn().mockReturnValue({lean:vi.fn().mockResolvedValue([project])});
    const query=vi.spyOn(Project,'find').mockReturnValue({sort:()=>({limit:()=>({select})})} as never);
    const update=vi.spyOn(Project,'updateOne').mockResolvedValue({matchedCount:1} as never);
    try {
      await expect(scheduleProjectCleanup(queue,project)).rejects.toThrow('Test write unavailable');
      expect(add).not.toHaveBeenCalled();
      await recoverProjectCleanup(queue,{warn:vi.fn()} as unknown as Logger);
      expect(query).toHaveBeenCalledWith({cleanupPending:true,deleted:true});
      expect(insert).toHaveBeenLastCalledWith({owner,project:_id,kind:'cleanup',active:true,
        snapshot:{keys:['demo-original','demo-preview','demo-thumbnail']}});
      expect(add).toHaveBeenCalledWith('cleanup',{record:String(jobId)},expect.objectContaining({jobId:String(jobId)}));
      active.mockResolvedValue({_id:jobId} as never);
      await scheduleProjectCleanup(queue,project);
      expect(add).toHaveBeenCalledTimes(1);
    } finally {
      marker.mockRestore();active.mockRestore();insert.mockRestore();query.mockRestore();update.mockRestore();
    }
  });
  it('populates jobs and payment records using synthetic customers and projects',async()=>{
    const owner=new Types.ObjectId(), project=new Types.ObjectId(), _id=new Types.ObjectId();
    const users=vi.spyOn(User.collection,'find').mockReturnValue({toArray:async()=>[{_id:owner,email:'demo@example.com'}]} as never);
    const projects=vi.spyOn(Project.collection,'find').mockReturnValue({toArray:async()=>[{_id:project,name:'Demo project'}]} as never);
    try {
      const job=await Processing.populate({_id,owner,project},[{path:'owner',select:'email'},{path:'project',select:'name'}]);
      expect(job).toMatchObject({owner:{email:'demo@example.com'},project:{name:'Demo project'}});
      for(const model of [Subscription,SubscriptionPayment]) {
        const row=await model.populate({_id,owner},{path:'owner',select:'email'});
        expect(row).toMatchObject({owner:{email:'demo@example.com'}});
      }
    } finally { users.mockRestore();projects.mockRestore(); }
  });
});
