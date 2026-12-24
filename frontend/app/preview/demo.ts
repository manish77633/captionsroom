import { editorSchema, templates } from '../../../shared/editor';
import { addAutoEmphasis } from '../../../shared/caption-emphasis';
import { romanizeHindi } from '../../../shared/roman-hindi';
import captions from './demo-captions.json';

export const demoMedia={
  id:'mr-finance-demo',name:'Mr Finance demo',video:'/mr-finance-demo.mp4',
  duration:43.958333,width:1080,height:1920,audio:true,
};

const parsedDemo=editorSchema.parse({style:{...templates['Speech highlight'],size:4.6},captions});
export const demoEditor={...parsedDemo,captions:parsedDemo.captions.map(addAutoEmphasis)};

const conversationalWords:Record<string,string>={
  सपना:'dream', सपने:'dream', बजट:'budget', पैसों:'funds', सुविधा:'option', लोन:'loan', फाइनेंस:'Finance',
};

function landingWord(text:string){
  return text.replace(/\p{Script=Devanagari}+/gu,word=>conversationalWords[word]??romanizeHindi(word))
    .replace(/।/g,'.');
}

export const landingDemoEditor={...demoEditor,style:{...demoEditor.style,font:'Figtree' as const},captions:demoEditor.captions.map(cue=>({
  ...cue,text:landingWord(cue.text),words:cue.words?.map(word=>({...word,text:landingWord(word.text)})),
}))};
