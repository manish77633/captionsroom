import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { localGeminiQuota } from './local-gemini-quota.js';

it('counts unlimited generations while honoring provider rate-limit pauses',()=>{
  const directory=mkdtempSync(join(tmpdir(),'captionroom-quota-'));
  try{
    const quota=localGeminiQuota(join(directory,'usage.json'),0,0);
    const now=Date.parse('2026-12-02T19:00:00Z');
    for(let count=0;count<11;count++){
      expect(quota.start(now)).toBeUndefined();
      quota.complete(now);
    }
    expect(quota.usage(now)).toMatchObject({used:11,remaining:null,dailyLimit:null,retryAfterSeconds:0});
    quota.pause(120,now);
    expect(quota.start(now)).toMatchObject({retryAfterSeconds:120});
  }finally{rmSync(directory,{recursive:true,force:true});}
});

it('persists completed generations and cooldown, then resets the daily budget at Pacific midnight',()=>{
  const directory=mkdtempSync(join(tmpdir(),'captionroom-quota-'));
  try {
    const file=join(directory,'usage.json');
    const beforeMidnight=Date.parse('2026-12-02T07:57:00Z');
    const quota=localGeminiQuota(file,2,60);
    expect(quota.start(beforeMidnight)).toBeUndefined();
    expect(quota.start(beforeMidnight+500)).toMatchObject({remaining:2,retryAfterSeconds:60});
    quota.complete(beforeMidnight+1000);
    const afterRestart=localGeminiQuota(file,2,60);
    expect(afterRestart.start(beforeMidnight+60_000)).toBeUndefined();
    afterRestart.complete(beforeMidnight+61_000);
    expect(afterRestart.start(beforeMidnight+120_000)).toMatchObject({remaining:0,retryAfterSeconds:0});
    afterRestart.pause(120,beforeMidnight+120_000);
    expect(afterRestart.usage(beforeMidnight+180_000)).toMatchObject({used:0,remaining:2,retryAfterSeconds:60});
    expect(afterRestart.start(beforeMidnight+240_000)).toBeUndefined();
  } finally {rmSync(directory,{recursive:true,force:true});}
});

it('keeps the full budget after an unfinished generation, including after restart',()=>{
  const directory=mkdtempSync(join(tmpdir(),'captionroom-quota-'));
  try{
    const file=join(directory,'usage.json');
    const now=Date.parse('2026-12-02T19:00:00Z');
    const quota=localGeminiQuota(file,2,60);
    quota.start(now);
    quota.pause(120,now);
    expect(localGeminiQuota(file,2,60).usage(now)).toMatchObject({used:0,remaining:2,retryAfterSeconds:120});
  }finally{rmSync(directory,{recursive:true,force:true});}
});
