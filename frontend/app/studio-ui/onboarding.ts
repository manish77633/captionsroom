'use client';

import {useQuery} from '@tanstack/react-query';
import {api} from '../api';
import {starterVideos,type OnboardingVideo} from '../../../shared/onboarding';

export function useOnboardingVideos(placement:'studio'|'tutorials') {
  const query=useQuery({queryKey:['onboarding-videos'],queryFn:()=>api<OnboardingVideo[]>('/onboarding-videos'),retry:false,refetchInterval:30000});
  const videos=(query.data ?? (query.isError && process.env.NODE_ENV==='development' ? starterVideos : [])).filter(
    video=>video.published && (video.placement===placement || video.placement==='both'));
  return {...query,videos};
}
