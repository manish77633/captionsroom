import type {Page} from '@playwright/test';
import {defaultStyle,type Caption} from '../../shared/editor';

export const fixtureProjectId='0123456789abcdef01234567';

export async function openAccountPreview(page:Page,captions:Caption[]=[]){
  let saved={revision:0,editor:{style:defaultStyle,captions},mediaKey:undefined as string|undefined};
  const path='**/api/tab/*/projects/'+fixtureProjectId;
  await page.route(path,route=>route.fulfill({json:{
    id:fixtureProjectId,name:'Test project',accountPreview:true,previewOwner:fixtureProjectId,
    uploaded:false,video:null,revision:saved.revision,editor:saved.editor,localMediaKey:saved.mediaKey,
    mediaLimits:{tier:'web-studio',clipSeconds:900},
  }}));
  await page.route(path+'/local-editor',route=>{
    const payload=route.request().postDataJSON();
    saved={revision:payload.revision+1,editor:payload.editor,mediaKey:payload.mediaKey};
    return route.fulfill({json:{revision:saved.revision}});
  });
  await page.goto('/editor/'+fixtureProjectId);
}
