import { notFound } from 'next/navigation';
import { AccessForm } from '../access';
export default async function Page({params,searchParams}:{params:Promise<{auth:string}>,searchParams:Promise<{token?:string}>}) {
  const {auth}=await params;
  if(auth!=='login' && auth!=='signup' && auth!=='forgot-password' && auth!=='reset-password') notFound();
  return <AccessForm mode={auth} token={(await searchParams).token || ''}/>;
}
