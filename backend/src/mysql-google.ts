import {createHash, randomBytes} from 'node:crypto';
import {Router, type Request, type Response, type RequestHandler} from 'express';
import type {Pool,RowDataPacket} from 'mysql2/promise';
import {z} from 'zod';
import {safeReturnPath} from '../../shared/auth-destination.js';
import {decodeReturnTo, safeEqualStrings} from './security.js';

type GoogleUser=RowDataPacket & {id:string;role:string;disabled:boolean;session_version:number};

export function mysqlGoogle(pool:Pool,options:{
  clientId?:string; clientSecret?:string; origin:string; limit:RequestHandler;
  openSession:(req:Request,res:Response,user:GoogleUser)=>Promise<void>;
}){
  const {clientId,clientSecret,origin,limit,openSession}=options;
  const enabled=Boolean(clientId&&clientSecret);
  const callbackPath='/api/auth/google/callback';
  const redirectUri=origin+callbackPath;
  const proofCookie={httpOnly:true,secure:true,sameSite:'lax' as const,path:callbackPath};
  const routes=Router();

  routes.get('/auth/options',(_req,res)=>res.json({google:enabled}));
  routes.get('/auth/google',limit,(req,res)=>{
    if(!clientId||!clientSecret){res.status(503).json({error:'Google sign-in is unavailable'});return;}
    const nonce=randomBytes(32).toString('base64url');
    const tab:string|undefined=res.locals.tab;
    const state=tab?tab+'.'+nonce:nonce;
    const verifier=randomBytes(32).toString('base64url');
    const returnTo=encodeURIComponent(safeReturnPath(req.query.returnTo)??'');
    res.cookie('cr_mysql_google_'+nonce,[state,verifier,returnTo].join(':'),{...proofCookie,maxAge:600_000});
    const query=new URLSearchParams({
      client_id:clientId,redirect_uri:redirectUri,response_type:'code',scope:'openid email profile',state,
      code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',
    });
    res.redirect('https://accounts.google.com/o/oauth2/v2/auth?'+query);
  });

  routes.get('/auth/google/callback',limit,async(req,res)=>{
    const state=typeof req.query.state==='string'?req.query.state:'';
    const match=/^(?:([a-f0-9]{32}).)?([A-Za-z0-9_-]{43})$/.exec(state);
    const rejected=(reason='failed')=>res.redirect(origin+'/login?google='+reason);
    if(!match||!clientId||!clientSecret){rejected();return;}
    const name='cr_mysql_google_'+match[2];
    const [stored,verifier,returnTo='']=String(req.cookies[name]??'').split(':');
    res.clearCookie(name,proofCookie);
    if(!stored||!safeEqualStrings(stored,state)||!/^[A-Za-z0-9_-]{43}$/.test(verifier??'')||typeof req.query.code!=='string'){
      rejected();return;
    }
    try{
      const tokenResponse=await fetch('https://oauth2.googleapis.com/token',{method:'POST',signal:AbortSignal.timeout(8000),
        body:new URLSearchParams({code:req.query.code,client_id:clientId,client_secret:clientSecret,
          redirect_uri:redirectUri,grant_type:'authorization_code',code_verifier:verifier})});
      if(!tokenResponse.ok){
        const result=await tokenResponse.json().catch(()=>null) as {error?:string}|null;
        rejected(result?.error==='invalid_client'?'configuration':'failed');return;
      }
      const token=z.object({access_token:z.string().min(1)}).parse(await tokenResponse.json());
      const profileResponse=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{signal:AbortSignal.timeout(8000),
        headers:{Authorization:'Bearer '+token.access_token}});
      if(!profileResponse.ok){rejected();return;}
      const profile=z.object({sub:z.string().min(1).max(255),email:z.email().max(254).transform(value=>value.toLowerCase()),
        email_verified:z.literal(true),name:z.string().optional(),picture:z.url({protocol:/^https$/}).optional()}).parse(await profileResponse.json());
      const lookup=async()=>{
        const [rows]=await pool.execute<GoogleUser[]>('SELECT id,role,disabled,session_version FROM users WHERE google_subject=?',[profile.sub]);
        return rows[0];
      };
      let user=await lookup();
      if(!user){
        try{
          await pool.execute(`INSERT INTO users (id,google_subject,email,name,picture,email_verified_at,last_seen_at)
            VALUES (?,?,?,?,?,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`,[randomBytes(12).toString('hex'),profile.sub,profile.email,
            profile.name?.trim().slice(0,100)||profile.email.slice(0,100),profile.picture??null]);
        }catch(error){if((error as {code?:string}).code!=='ER_DUP_ENTRY') throw error;}
        user=await lookup();
        if(!user){rejected('existing-account');return;}
      }
      if(user.disabled){rejected();return;}
      await pool.execute('UPDATE users SET last_seen_at=UTC_TIMESTAMP(3),picture=? WHERE id=?',[profile.picture??null,user.id]);
      if(match[1]){
        res.locals.tab=match[1];
        res.locals.cookiePath='/api/tab/'+match[1];
      }
      await openSession(req,res,user);
      res.redirect(origin+(safeReturnPath(decodeReturnTo(returnTo),user.role)??'/account'));
    }catch{
      console.error('Captionroom Google sign-in failed');
      rejected();
    }
  });
  return routes;
}
