import { AccountEditor } from '../account-editor';
export default async function Page({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  return <AccountEditor id={id}/>;
}
