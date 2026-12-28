'use client';
import Link from 'next/link';
import Script from 'next/script';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, Moon, Sun } from 'lucide-react';
import { useEffect,useRef,useState } from 'react';
import { Brand } from './brand';
import { useTheme } from './theme';
import { AccessPreview } from './access-preview';
import './access-design.css';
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
  login:{title:'Sign In',button:'Sign In',endpoint:'login'},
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
  const reducedMotion=useReducedMotion();
  const split=mode==='login' || mode==='signup';
  return <main className={split?'access auth-experience':'access'}>
    {split?<div className="auth-experience-brand"><Link href="/" className="brand"><span className="auth-brand-symbol" aria-hidden="true"/>captionroom</Link></div>:<Brand/>}
    {split && <AccessPreview/>}
    <motion.section initial={split || reducedMotion?false:{opacity:0,y:8}} animate={{opacity:1,y:0}} className="panel authcard">
    {split && <AccessThemeSwitch/>}
    <div className={split?'auth-form-heading':undefined}>
      <h1>{form.title}</h1>
      {mode==='login' && <p>Access your dashboard and projects.</p>}
    </div>
    {returnTo==='/studio' && (mode==='login' || mode==='signup') && <p className="quiet">Log in or create an account to use your own video and generate subtitles.</p>}
    {googleError && <p role="alert" className="error">{googleError}</p>}
    {google && <a className="button" href={google}>
      <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#4285f4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5h6.6c3.9-3.6 6.1-8.8 6.1-14.9Z"/>
        <path fill="#34a853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5a12.3 12.3 0 0 1-18.3-6.4H5.8v5.2A20 20 0 0 0 24 44Z"/>
        <path fill="#fbbc05" d="M12.6 27.7a12 12 0 0 1 0-7.4v-5.2H5.8a20 20 0 0 0 0 17.8l6.8-5.2Z"/>
        <path fill="#ea4335" d="M24 12c3 0 5.6 1 7.7 3l5.8-5.8A19.3 19.3 0 0 0 24 4a20 20 0 0 0-18.2 11.1l6.8 5.2A12 12 0 0 1 24 12Z"/>
      </svg>
      Continue with Google
    </a>}
    {google && split && <div className="auth-form-divider">or {mode==='login'?'sign in':'sign up'} with email</div>}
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
      {mode!=='reset-password' && <label className={split?'auth-email-field':undefined}>
        <span className={split?'sr-only':undefined}>Email</span>
        {split && <Mail size={22} aria-hidden="true"/>}
        <input type="email" required autoComplete="email" placeholder={split?'Enter your email':undefined} {...register('email')}/>
      </label>}
      {mode!=='forgot-password' && <div className="auth-password">
        <label className={split?'sr-only':undefined} htmlFor="auth-password">Password</label>
        <div className="auth-password-field">
          {split && <LockKeyhole size={22} aria-hidden="true"/>}
          <input id="auth-password" type={showPassword?'text':'password'} required minLength={mode==='login'?undefined:10} maxLength={72} autoComplete={mode==='login'?'current-password':'new-password'} placeholder={split?'Enter your password':undefined} {...register('password')}/>
          <button type="button" aria-label={showPassword?'Hide password':'Show password'} aria-controls="auth-password" onClick={()=>setShowPassword(value=>!value)}>
            {showPassword?<EyeOff size={19}/>:<Eye size={19}/>}
          </button>
        </div>
      </div>}
      {mode==='login' && <Link className="auth-recovery" href="/forgot-password">Forgot password?</Link>}
      {error && <p role="alert" className="error">{error}</p>}{status && <p role="status">{status}</p>}
      {sitekey && <>
        <div ref={challengeContainer}/>
        <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onReady={()=>{
          if(challengeContainer.current && !widget.current)
            widget.current=turnstile()?.render(challengeContainer.current,{sitekey,action:'signup'});
        }}/>
      </>}
      <button className="accent" disabled={isSubmitting}>{isSubmitting?'Working…':form.button}{mode==='login' && !isSubmitting && <ArrowRight size={19} aria-hidden="true"/>}</button>
    </form>
    <Link href={(mode==='login'?'/signup':'/login')+(returnTo?'?returnTo='+encodeURIComponent(returnTo):'')}>{mode==='login'?'Create an account':'Back to log in'}</Link>
  </motion.section></main>;
}

function AccessThemeSwitch(){
  const {resolved,setPreference}=useTheme();
  return <div className="auth-theme-switch" role="group" aria-label="Color theme">
    <button type="button" aria-label="Light theme" aria-pressed={resolved==='light'} onClick={()=>setPreference('light')}><Sun size={16} aria-hidden="true"/></button>
    <button type="button" aria-label="Dark theme" aria-pressed={resolved==='dark'} onClick={()=>setPreference('dark')}><Moon size={16} aria-hidden="true"/></button>
  </div>;
}

