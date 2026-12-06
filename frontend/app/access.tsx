'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { motion } from 'motion/react';
import { useState } from 'react';
import { Brand } from './brand';
import { api,message } from './api';

const forms={
  login:{title:'Welcome back',button:'Log in',endpoint:'login'},
  signup:{title:'Create your account',button:'Sign up',endpoint:'signup'},
  'forgot-password':{title:'Reset your password',button:'Send reset link',endpoint:'forgot'},
  'reset-password':{title:'Choose a new password',button:'Save password',endpoint:'reset'},
};
export function AccessForm({mode,token}:{mode:keyof typeof forms;token:string}){
  const {register,handleSubmit,formState:{isSubmitting}}=useForm<{name:string;email:string;password:string}>();
  const [status,setStatus]=useState('');
  const [error,setError]=useState('');
  const router=useRouter(), form=forms[mode];
  return <main className="access"><Brand/><motion.section initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} className="panel authcard">
    <h1>{form.title}</h1>
    <form onSubmit={handleSubmit(async values=>{
      setError('');setStatus('');
      try {
        await api('/auth/'+form.endpoint,'POST',{...values,token});
        if(mode==='forgot-password') setStatus('If an account exists, a reset link will arrive by email.');
        else router.replace(mode==='reset-password'?'/login':'/dashboard');
      } catch(e){setError(message(e));}
    })}>
      {mode==='signup' && <label>Name<input required autoComplete="name" {...register('name')}/></label>}
      {mode!=='reset-password' && <label>Email<input type="email" required autoComplete="email" {...register('email')}/></label>}
      {mode!=='forgot-password' && <label>Password<input type="password" required minLength={mode==='login'?undefined:10} maxLength={72} autoComplete={mode==='login'?'current-password':'new-password'} {...register('password')}/></label>}
      {error && <p role="alert" className="error">{error}</p>}{status && <p role="status">{status}</p>}
      <button className="accent" disabled={isSubmitting}>{isSubmitting?'Working…':form.button}</button>
    </form>
    {mode==='login' && <Link href="/forgot-password">Forgot password?</Link>}
    <Link href={mode==='login'?'/signup':'/login'}>{mode==='login'?'Create an account':'Back to log in'}</Link>
  </motion.section></main>;
}

