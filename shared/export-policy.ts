export const exportResolutions=['original','720','1080','4k'] as const;
export const exportQualities=['standard','high','maximum'] as const;
export const exportFrameRates=['source','30','60'] as const;
export type ExportResolution=typeof exportResolutions[number];
export type ExportQuality=typeof exportQualities[number];
export type ExportFrameRate=typeof exportFrameRates[number];
export type ExportTier='free'|'web-creator'|'web-studio';
export type ExportOptions={resolution:ExportResolution;quality:ExportQuality;fps:ExportFrameRate};
export const mp4ExportPricePaise=900;
export type MediaLimits={tier:ExportTier;clipSeconds:number;mp4PricePaise?:number};

type ExportPolicy={
  clipSeconds:number; maxShortEdge:number; maxFps:number;
  resolutions:readonly ExportResolution[]; qualities:readonly ExportQuality[]; frameRates:readonly ExportFrameRate[];
};
export const exportPolicies:Record<ExportTier,ExportPolicy>={
  free:{clipSeconds:60,maxShortEdge:720,maxFps:30,resolutions:['original','720'],qualities:['standard'],frameRates:['source','30']},
  'web-creator':{clipSeconds:300,maxShortEdge:1080,maxFps:60,resolutions:['original','720','1080'],qualities:['standard','high'],frameRates:exportFrameRates},
  'web-studio':{clipSeconds:900,maxShortEdge:2160,maxFps:60,resolutions:exportResolutions,qualities:exportQualities,frameRates:exportFrameRates},
};

export function exportAllowed(tier:ExportTier,settings:ExportOptions){
  const policy=exportPolicies[tier];
  return policy.resolutions.includes(settings.resolution) && policy.qualities.includes(settings.quality) && policy.frameRates.includes(settings.fps);
}

export function renderFrameRate(fps:ExportFrameRate, sourceFps:number, maxFps?:number, speed=1){
  if(fps!=='source') return Number(fps);
  return maxFps && (!sourceFps || sourceFps*speed>maxFps)?maxFps:undefined;
}

export function clipDurationError(seconds:number,limit:number){
  if(seconds>limit+.001) return `This plan supports clips up to ${limit===60?'1 minute':`${limit/60} minutes`}.`;
}
