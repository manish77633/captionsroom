import {describe,expect,it,vi} from 'vitest';
import bcrypt from 'bcryptjs';
import type {Pool} from 'mysql2/promise';
import {exportAllowed} from '../../shared/export-policy.js';
import {resolveAccountTier} from './mysql-billing.js';
import {mysqlGenerationLimit} from './mysql-generation.js';
import {syncEnvAdmin} from './mysql-admin.js';

describe('resolveAccountTier',()=>{
  it('grants Studio access to admins and preserves Creator/Studio/Free hierarchy',()=>{
    expect(resolveAccountTier('admin','free',null)).toBe('web-studio');
    expect(resolveAccountTier('user','free',null)).toBe('free');
    expect(resolveAccountTier('user','free','web-creator')).toBe('web-creator');
    expect(resolveAccountTier('user','web-creator','web-studio')).toBe('web-studio');
    expect(resolveAccountTier('user','web-studio','web-creator')).toBe('web-studio');
  });

  it('allows 4K 60fps for Creator and Studio while blocking Free',()=>{
    expect(exportAllowed('free',{resolution:'4k',quality:'standard',fps:'60'})).toBe(false);
    expect(exportAllowed('web-creator',{resolution:'4k',quality:'high',fps:'60'})).toBe(true);
    expect(exportAllowed('web-creator',{resolution:'4k',quality:'maximum',fps:'60'})).toBe(false);
    expect(exportAllowed('web-studio',{resolution:'4k',quality:'maximum',fps:'60'})).toBe(true);
  });

  it('includes admin_web_plan and current-month bonus credits in mysqlGenerationLimit',async()=>{
    const month=new Date(Date.UTC(new Date().getUTCFullYear(),new Date().getUTCMonth(),1)).toISOString().slice(0,10);
    const execute=vi.fn()
      .mockResolvedValueOnce([[{role:'user',admin_web_plan:'web-studio',generation_credits:JSON.stringify([{month,minutes:15}])}]] )
      .mockResolvedValueOnce([[]]);
    expect(await mysqlGenerationLimit({execute} as unknown as Pool,'a'.repeat(24),5)).toBe((300+15)*60);
  });
});

describe('syncEnvAdmin',()=>{
  it('creates an admin account when none exists',async()=>{
    const execute=vi.fn()
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([{affectedRows:1}]);
    await syncEnvAdmin({execute} as unknown as Pool,'Owner@Example.com','StrongPass123!');
    expect(execute).toHaveBeenCalledTimes(2);
    const [sql,params]=execute.mock.calls[1] as [string,unknown[]];
    expect(sql).toContain("INSERT INTO users");
    expect(params[1]).toBe('owner@example.com');
    expect(await bcrypt.compare('StrongPass123!',String(params[2]))).toBe(true);
  });

  it('skips rewriting when existing admin credentials already match',async()=>{
    const hash=await bcrypt.hash('SamePass123!',4);
    const execute=vi.fn().mockResolvedValueOnce([[{
      id:'a'.repeat(24),role:'admin',disabled:0,password_hash:hash,email_verified_at:new Date(),
    }]]);
    await syncEnvAdmin({execute} as unknown as Pool,'owner@example.com','SamePass123!');
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('promotes an existing user account and updates password when env credentials change',async()=>{
    const hash=await bcrypt.hash('OldPass123!',4);
    const execute=vi.fn()
      .mockResolvedValueOnce([[{
        id:'b'.repeat(24),role:'user',disabled:1,password_hash:hash,email_verified_at:null,
      }]])
      .mockResolvedValueOnce([{affectedRows:1}]);
    await syncEnvAdmin({execute} as unknown as Pool,'owner@example.com','NewPass123!');
    expect(execute).toHaveBeenCalledTimes(2);
    const [sql,params]=execute.mock.calls[1] as [string,unknown[]];
    expect(sql).toContain("role='admin'");
    expect(await bcrypt.compare('NewPass123!',String(params[0]))).toBe(true);
    expect(params[1]).toBe('b'.repeat(24));
  });
});
