import { AccountEditor } from '../account-editor';
export default async function Page({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{renderer?:string}>}){
  const [{id},{renderer}]=await Promise.all([params,searchParams]);
  return <AccountEditor id={id} legacyRenderer={renderer==='ffmpeg'}/>;
}
