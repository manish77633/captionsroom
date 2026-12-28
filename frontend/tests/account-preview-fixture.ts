import type {Page} from '@playwright/test';
import {defaultStyle,type Caption,type Editor} from '../../shared/editor';

export const fixtureProjectId='0123456789abcdef01234567';

export async function openAccountPreview(page:Page,captions:Caption[]=[],initialEditor:Editor={style:defaultStyle,captions},browserProject=false){
  let saved={revision:0,editor:initialEditor,mediaKey:undefined as string|undefined};
  const path='/projects/'+fixtureProjectId;
  await page.route(url=>url.pathname.startsWith('/api/') && url.pathname.endsWith(path),route=>route.fulfill({json:{
    id:fixtureProjectId,name:'Test project',accountPreview:true,browserProject,previewOwner:fixtureProjectId,
    uploaded:false,video:null,revision:saved.revision,editor:saved.editor,localMediaKey:saved.mediaKey,
    mediaLimits:{tier:'web-studio',clipSeconds:900},
  }}));
  await page.route(url=>url.pathname.startsWith('/api/') && url.pathname.endsWith(path+'/local-editor'),route=>{
    const payload=route.request().postDataJSON();
    saved={revision:payload.revision+1,editor:payload.editor,mediaKey:payload.mediaKey};
    return route.fulfill({json:{revision:saved.revision}});
  });
  await page.goto('/editor/'+fixtureProjectId);
  return ()=>saved.editor;
}
