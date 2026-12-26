import {GeminiProvider} from '../../worker/src/gemini.js';
import {transcriptionLanguageOptions} from '../../shared/transcription-languages.js';
import {clipperMediaLimits,clipperMonthlyMinutes} from '../../shared/clipper-plan.js';
import express, {Router} from 'express';
import {rateLimit} from 'express-rate-limit';
import {BufferSource, Input, OGG} from 'mediabunny';
import type {Pool,ResultSetHeader,RowDataPacket} from 'mysql2/promise';
import {z} from 'zod';
import {language} from '../../shared/editor.js';
import {DeepgramProvider} from '../../worker/src/deepgram.js';
import {mysqlMediaLimits,mysqlPaidTier,resolveAccountTier} from './mysql-billing.js';
import {billingPlans} from '../../shared/billing.js';

function bonusMinutesThisMonth(raw:unknown,month=monthAt().start){
  const list=typeof raw==='string'?(()=>{try{return JSON.parse(raw) as unknown;}catch{return [];}})():raw;
  if(!Array.isArray(list)) return 0;
  return list.reduce((sum,entry)=>{
    const item=entry as {month?:unknown;minutes?:unknown};
    return item?.month===month?sum+(Number(item.minutes)||0):sum;
  },0);
}

export async function mysqlGenerationLimit(pool:Pool,owner:string,freeMinutes:number){
  const [[userRow],paidTier]=await Promise.all([
    pool.execute<(RowDataPacket & {role:string;admin_web_plan:string|null;generation_credits:unknown})[]>(
      'SELECT role,admin_web_plan,generation_credits FROM users WHERE id=?',[owner]),
    mysqlPaidTier(pool,owner),
  ]);
  const user=userRow[0];
  if(user?.role==='admin') return 999_999*60;
  const tier=resolveAccountTier(user?.role??'user',paidTier,user?.admin_web_plan);
  const bonus=bonusMinutesThisMonth(user?.generation_credits);
  return ((tier==='free'?freeMinutes:Math.max(freeMinutes,billingPlans[tier].minutes))+bonus)*60;
}

function monthAt(now=new Date()){
  return {start:new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)).toISOString().slice(0,10),
    resetsAt:new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1)).toISOString()};
}

const clipperLimitSeconds=clipperMonthlyMinutes*60;

export async function mysqlGenerationUsage(pool:Pool,owner:string,limitSeconds:number,clipper=false,unlimited=false){
  const table=clipper?"clipper_generation_months":"browser_generation_months";
  const month=monthAt();
  const [rows]=await pool.execute<(RowDataPacket & {used_seconds:number;completed:number})[]>(
    `SELECT used_seconds,completed FROM ${table} WHERE owner_id=? AND month_start=?`,[owner,month.start]);
  const usedSeconds=rows[0]?.used_seconds??0;
  if(unlimited) return {usedSeconds,completed:rows[0]?.completed??0,reservedSeconds:0,limitSeconds:999_999*60,
    remainingSeconds:999_999*60,resetsAt:month.resetsAt,unlimited:true};
  return {usedSeconds,completed:rows[0]?.completed??0,reservedSeconds:0,limitSeconds,
    remainingSeconds:Math.max(0,limitSeconds-usedSeconds),resetsAt:month.resetsAt};
}

export function mysqlGeneration(pool:Pool, key:string|undefined, freeMinutes:number,clipper=false){
  const table=clipper?"clipper_generation_months":"browser_generation_months";
  const routes=Router();
  const provider=key?new DeepgramProvider(key):undefined;
  const geminiKey=process.env.GEMINI_API_KEY?.trim();
  const translator=geminiKey?new GeminiProvider(geminiKey,process.env.GEMINI_TRANSCRIPTION_MODEL?.trim() || 'gemini-3.5-flash-lite'):undefined;
  const inFlight=new Set<string>();
  const transcribeRate=rateLimit({windowMs:15*60_000,limit:20,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Too many subtitle generation requests. Try again shortly.'}});
  if(clipper) routes.get('/usage',async(_req,res)=>{
    const usage=await mysqlGenerationUsage(pool,res.locals.account.id,clipperLimitSeconds,true,res.locals.account.role==='admin');
    res.json({...usage,transcriptionAvailable:Boolean(provider)});
  });
  routes.post(clipper?'/transcribe':'/:id/local-transcribe',transcribeRate,express.raw({type:'audio/ogg',limit:'8mb'}),async(req,res)=>{
    if(!provider){res.status(503).json({error:'Caption generation is unavailable'});return;}
    const owner:string=res.locals.account.id;
    if(res.locals.account.role!=='admin' && !res.locals.account.email_verified_at){res.status(403).json({error:'Verify your email in Account settings to generate subtitles'});return;}
    const preferences=language.parse(req.query);
    const {spoken,script,target}=preferences;
    const romanHinglish=spoken==='mixed Hindi-English' && target==='Hindi' && script==='Roman Hindi';
    const translate=Boolean(target && target!==spoken && !romanHinglish);
    if(translate && !translator){res.status(503).json({error:'Translation is unavailable. Choose the original subtitle language or try again later.'});return;}
    if(!clipper){
      const id=z.string().regex(/^[a-f0-9]{24}$/).parse(req.params.id);
      const [projects]=await pool.execute<RowDataPacket[]>('SELECT id FROM browser_projects WHERE id=? AND owner_id=?',[id,owner]);
      if(!projects.length){res.status(404).json({error:'Project unavailable'});return;}
    }
    if(!Buffer.isBuffer(req.body)||!req.body.length){res.status(415).json({error:'Generate requires browser-extracted speech audio'});return;}
    let duration=0;
    try{
      using input=new Input({source:new BufferSource(req.body),formats:[OGG]});
      const [track,...other]=await input.getTracks();
      if(track?.isAudioTrack() && !other.length && await track.getCodec()==='opus' && await track.getNumberOfChannels()===1)
        duration=await input.computeDuration([track]);
    }catch{ /* Malformed audio is rejected below. */ }
    const adminUser=res.locals.account.role==='admin';
    const maxSeconds=adminUser?36000:clipper?clipperMediaLimits.clipSeconds:(await mysqlMediaLimits(pool,res.locals.account)).clipSeconds;
    if(!Number.isFinite(duration)||duration<=0||duration>maxSeconds+.001){
      res.status(422).json({error:`Choose mono speech audio up to ${maxSeconds/60} minutes`});return;
    }
    if(inFlight.has(owner)){res.status(409).json({error:'A subtitle generation is already in progress'});return;}
    inFlight.add(owner);
    let reservedSeconds=0;
    const month=monthAt().start;
    try{
      const seconds=Math.ceil(duration);
      const limit=adminUser?999_999*60:clipper?clipperLimitSeconds:await mysqlGenerationLimit(pool,owner,freeMinutes);
      await pool.execute(`INSERT IGNORE INTO ${table} (owner_id,month_start) VALUES (?,?)`,[owner,month]);
      if(adminUser){
        await pool.execute(`UPDATE ${table} SET used_seconds=used_seconds+? WHERE owner_id=? AND month_start=?`,[seconds,owner,month]);
      } else {
        const [reserved]=await pool.execute<ResultSetHeader>(`UPDATE ${table} SET used_seconds=used_seconds+?
          WHERE owner_id=? AND month_start=? AND used_seconds+?<=?`,[seconds,owner,month,seconds,limit]);
        if(!reserved.affectedRows){res.status(429).json({error:'Monthly subtitle generation allowance exceeded'});return;}
      }
      reservedSeconds=seconds;
      const signal=AbortSignal.timeout(120_000);
      const result=await provider.transcribeAudio(req.body,'audio/ogg',duration,translate?{spoken,script:'original'}:preferences,signal);
      let captions=result.captions;
      if(translate && translator && target && captions.length){
        const label=transcriptionLanguageOptions.find(option=>option.code===target)?.label??target;
        captions=(await translator.translateCaptions(captions,label,target==='Hindi' && script==='Roman Hindi',signal)).captions;
      }
      if(!captions.length){
        await pool.execute(`UPDATE ${table} SET used_seconds=GREATEST(0,used_seconds-?) WHERE owner_id=? AND month_start=?`,[reservedSeconds,owner,month]);
        reservedSeconds=0;
        res.status(422).json({error:'No speech could be transcribed'});return;
      }
      await pool.execute(`UPDATE ${table} SET completed=completed+1 WHERE owner_id=? AND month_start=?`,[owner,month]);
      reservedSeconds=0;
      res.json({captions});
    }catch{
      if(reservedSeconds>0){
        await pool.execute(`UPDATE ${table} SET used_seconds=GREATEST(0,used_seconds-?) WHERE owner_id=? AND month_start=?`,[reservedSeconds,owner,month]).catch(()=>{});
      }
      res.status(502).json({error:'Could not generate subtitles. Try again shortly.'});
    }finally{
      inFlight.delete(owner);
    }
  });
  return routes;
}
