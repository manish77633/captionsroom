import {z} from 'zod';

const asset = z.string().trim().max(1500).refine(value => {
  if (/^\/(?:[\w-]+\/)*[\w.-]+\.[a-z0-9]+$/i.test(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}, 'Use a public HTTPS media URL or a bundled asset path.');

export const onboardingVideo = z.object({
  id:z.string().regex(/^[a-z0-9-]{1,64}$/),
  title:z.string().trim().min(1).max(100),
  description:z.string().trim().max(600),
  path:asset,
  poster:z.union([asset,z.literal('')]),
  placement:z.enum(['studio','tutorials','both']),
  published:z.boolean(),
  editable:z.boolean(),
}).superRefine((video, context) => {
  if (video.editable && (!video.path.startsWith('/') || !video.path.endsWith('.mp4'))) {
    context.addIssue({code:'custom',path:['path'],message:'Editable samples must use a bundled MP4.'});
  }
});
export type OnboardingVideo = z.infer<typeof onboardingVideo>;
export const onboardingList = z.array(onboardingVideo).max(60).refine(
  videos => new Set(videos.map(video=>video.id)).size === videos.length, 'Video IDs must be unique.',
);

export const starterVideos: OnboardingVideo[] = [
  {id:'hindi-speech',title:'Hindi speech sample',description:'Open the sample as a project to practice editing subtitles.',path:'/videos/finance-0.mp4',poster:'/videos/finance-0.webp',placement:'studio',published:true,editable:true},
  {id:'finance-reel',title:'Finance reel sample',description:'Play a short portrait reel or open it in the editor.',path:'/mr-finance-demo.mp4',poster:'/videos/finance-0.webp',placement:'studio',published:true,editable:true},
  {id:'caption-styles',title:'Edit caption styles',description:'Open Templates to apply a preset. Use Text to adjust font, color, and placement.',path:'/videos/finance-1.mp4',poster:'/videos/finance-1.webp',placement:'tutorials',published:true,editable:false},
  {id:'word-timing',title:'Word vs line timing',description:'Switch the timeline to Words to inspect individual intervals. Switch back to Lines to adjust a caption.',path:'/videos/finance-2.mp4',poster:'/videos/finance-2.webp',placement:'tutorials',published:true,editable:false},
  {id:'export-subtitles',title:'Export subtitles',description:'Open Export and choose SRT or WebVTT. Import the file alongside the original clip in your editor.',path:'/videos/finance-3.mp4',poster:'/videos/finance-3.webp',placement:'tutorials',published:true,editable:false},
  {id:'create-project',title:'Create a project',description:'In Studio, choose New project for an empty project or drop a video to open it in the editor. Play this sample to see captioned output.',path:'/videos/finance-0.mp4',poster:'/videos/finance-0.webp',placement:'both',published:true,editable:false},
];

export function replaceRetiredOnboardingMedia(video:OnboardingVideo):OnboardingVideo{
  const path=video.path==='/caption-speech-sample.mp4'?'/videos/finance-0.mp4':video.path;
  const poster=['/videos/speech-poster.webp','/videos/review-speech-poster.webp'].includes(video.poster)
    ? '/videos/finance-0.webp':video.poster;
  return {...video,path,poster};
}
