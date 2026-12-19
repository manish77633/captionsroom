import { notFound } from 'next/navigation';
import { AccessForm } from '../access';
import {safeReturnPath} from '../../../shared/auth-destination';
export default async function Page({params,searchParams}:{params:Promise<{auth:string}>,searchParams:Promise<{token?:string;returnTo?:string}>}) {
  const {auth}=await params;
  if(auth!=='login' && auth!=='signup' && auth!=='forgot-password' && auth!=='reset-password') notFound();
  const {token,returnTo}=await searchParams;
  return <AccessForm mode={auth} token={token || ''} returnTo={safeReturnPath(returnTo)}/>;
}
