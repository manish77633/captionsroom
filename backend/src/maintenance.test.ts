import { describe, expect, it } from 'vitest';
import { recoveryAction } from './maintenance.js';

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
});
