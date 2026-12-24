import { PreviewWorkspace } from '../../../preview/workspace';

export default async function ClipperEditorPage({params}:{params:Promise<{clipId:string}>}){
  const {clipId}=await params;
  return <PreviewWorkspace browserBeta clipperClipId={clipId} storageScopeOverride={'captionroom-clipper-draft:'+clipId}/>;
}
