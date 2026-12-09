import { AccountEditor } from '../account-editor';
export default async function Page({params}:{params:Promise<{id:string}>}){
  return <AccountEditor id={(await params).id}/>;
}
