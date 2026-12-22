'use client';
import Link from 'next/link';
import Script from 'next/script';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { motion } from 'motion/react';
import { Eye, EyeOff } from 'lucide-react';
import { useEffect,useRef,useState } from 'react';
import { Brand } from './brand';
import { tabApiUrl } from './tab-session';
import { ApiError,api,message } from './api';
import {safeReturnPath} from '../../shared/auth-destination';

type Turnstile = {
  render:(element:HTMLElement,options:{sitekey:string;action:string})=>string;
  remove:(id:string)=>void;
  reset:(id:string)=>void;
};
const turnstile=()=>(window as Window & {turnstile?:Turnstile}).turnstile;

const forms={
  login:{title:'Welcome back',button:'Log in',endpoint:'login'},
  signup:{title:'Create your account',button:'Sign up',endpoint:'signup'},
  'forgot-password':{title:'Reset your password',button:'Send reset link',endpoint:'forgot'},
  'reset-password':{title:'Choose a new password',button:'Save password',endpoint:'reset'},
};
export function AccessForm({mode,token,returnTo}:{mode:keyof typeof forms;token:string;returnTo?:string}){
  const {register,handleSubmit,formState:{isSubmitting}}=useForm<{name:string;email:string;password:string}>();
  const challengeContainer=useRef<HTMLDivElement>(null);
  const widget=useRef<string|undefined>(undefined);
  const sitekey=mode==='signup'?process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY:undefined;
  useEffect(()=>()=>{if(widget.current){turnstile()?.remove(widget.current);widget.current=undefined;}},[]);
  const [status,setStatus]=useState('');
  const [error,setError]=useState('');
  const [google,setGoogle]=useState('');
  const [googleError,setGoogleError]=useState('');
  const [showPassword,setShowPassword]=useState(false);
  useEffect(()=>{
    if(mode!=='login' && mode!=='signup') return;
    const params=new URLSearchParams(window.location.search);
    const result=params.get('google');
    if(result) setGoogleError(result==='existing-account'
      ?'This email already has an account. Sign in with its existing method.'
      :result==='configuration'?'Google sign-in is unavailable because the server credentials were rejected.'
      :'Google sign-in could not be completed. Try again.');
    const controller=new AbortController();
    void fetch('/api/auth/options',{signal:controller.signal}).then(async response=>{
      if(!response.ok) return;
      const options:{google?:boolean;googleOrigin?:string}=await response.json();
      if(!options.google || controller.signal.aborted) return;
      const currentOrigin=window.location.origin;
      if(options.googleOrigin && options.googleOrigin!==currentOrigin){
        const destination=new URL('/'+mode+'?continue=google',options.googleOrigin);
        if(returnTo) destination.searchParams.set('returnTo',returnTo);
        setGoogle(destination.href);
        return;
      }
      const query=new URLSearchParams({origin:currentOrigin});
      if(returnTo) query.set('returnTo',returnTo);
      const url=(await tabApiUrl('/auth/google'))+'?'+query;
      if(controller.signal.aborted) return;
      if(params.get('continue')==='google' && !result) window.location.replace(url);
      else setGoogle(url);
    }).catch(()=>{});
    return ()=>controller.abort();
  },[mode,returnTo]);
  const router=useRouter(), form=forms[mode];
  const queryClient=useQueryClient();
  return <main className="access"><Brand/><motion.section initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} className="panel authcard">
    <h1>{form.title}</h1>
    {returnTo==='/studio' && (mode==='login' || mode==='signup') && <p className="quiet">Log in or create an account to use your own video and generate subtitles.</p>}
    {googleError && <p role="alert" className="error">{googleError}</p>}
    {google && <a className="button" href={google}>Continue with Google</a>}
    <form onSubmit={handleSubmit(async (values,event)=>{
      setError('');setStatus('');
      const formElement=event?.target;
      const response=formElement instanceof HTMLFormElement && new FormData(formElement).get('cf-turnstile-response');
      const challenge=typeof response==='string' && response?response:undefined;
      if(sitekey && !challenge){setError('Complete the signup security check');return;}
      try {
        const payload=mode==='signup'
          ? {name:values.name,email:values.email,password:values.password,returnTo,challenge}
          : mode==='login'
            ? {email:values.email,password:values.password,returnTo,challenge}
            : mode==='forgot-password'
              ? {email:values.email}
              : {password:values.password,token};
        const result=await api<{role?:string;redirectTo?:string}>('/auth/'+form.endpoint,'POST',payload);
        if(mode==='forgot-password') setStatus('If an account exists, a reset link will arrive by email.');
        else {
          await queryClient.cancelQueries();
          queryClient.clear();
          router.replace(mode==='reset-password'?'/login':safeReturnPath(result.redirectTo,result.role)??(result.role==='admin'?'/admin':'/dashboard'));
        }
      } catch(e){
        if(widget.current) turnstile()?.reset(widget.current);
        if(e instanceof ApiError && (e.message==='Service unavailable' || e.status===502 || e.status===503 || e.status===504)) {
          setError(mode==='signup'?'Registration is temporarily unavailable because the account server is offline.':'The account server is temporarily unavailable. Try again shortly.');
        } else setError(message(e));
      }
    })}>
      {mode==='signup' && <label>Name<input required autoComplete="name" {...register('name')}/></label>}
      {mode!=='reset-password' && <label>Email<input type="email" required autoComplete="email" {...register('email')}/></label>}
      {mode!=='forgot-password' && <div className="auth-password">
        <label htmlFor="auth-password">Password</label>
        <div className="auth-password-field">
          <input id="auth-password" type={showPassword?'text':'password'} required minLength={mode==='login'?undefined:10} maxLength={72} autoComplete={mode==='login'?'current-password':'new-password'} {...register('password')}/>
          <button type="button" aria-label={showPassword?'Hide password':'Show password'} aria-controls="auth-password" onClick={()=>setShowPassword(value=>!value)}>
            {showPassword?<EyeOff size={19}/>:<Eye size={19}/>}
          </button>
        </div>
      </div>}
      {error && <p role="alert" className="error">{error}</p>}{status && <p role="status">{status}</p>}
      {sitekey && <>
        <div ref={challengeContainer}/>
        <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onReady={()=>{
          if(challengeContainer.current && !widget.current)
            widget.current=turnstile()?.render(challengeContainer.current,{sitekey,action:'signup'});
        }}/>
      </>}
      <button className="accent" disabled={isSubmitting}>{isSubmitting?'Working…':form.button}</button>
    </form>
    {mode==='login' && <Link href="/forgot-password">Forgot password?</Link>}
    <Link href={(mode==='login'?'/signup':'/login')+(returnTo?'?returnTo='+encodeURIComponent(returnTo):'')}>{mode==='login'?'Create an account':'Back to log in'}</Link>
  </motion.section></main>;
}

