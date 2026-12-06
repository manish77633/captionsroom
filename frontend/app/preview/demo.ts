import { editorSchema, templates } from '../../../shared/editor';
import captions from './demo-captions.json';

export const demoMedia={
  id:'mr-finance-demo',name:'Mr Finance demo',video:'/mr-finance-demo.mp4',
  duration:43.958333,width:1080,height:1920,audio:true,
};

export const demoEditor=editorSchema.parse({style:{...templates['Speech highlight'],size:4.6},captions});
