import {defaultStyle,type Editor} from '../../../../shared/editor';

export class BrowserCaptionExportError extends Error {}

export function compatibleBrowserCaptions(editor:Editor):Editor {
  return {
    style:{...defaultStyle},
    video:editor.video,
    captions:editor.captions.map(({id,start,end,text,words,timingSource,timingReview})=>({
      id,start,end,text,timingSource,timingReview,
      words:words?.map(({text,start,end})=>({text,start,end})),
    })),
  };
}
