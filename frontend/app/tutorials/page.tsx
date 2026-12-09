'use client';

import Link from 'next/link';
import {Clapperboard} from 'lucide-react';
import {useState} from 'react';
import {SearchField} from '../studio-ui/shell';
import {PublicStudio} from '../studio-ui/account-studio';
import {useOnboardingVideos} from '../studio-ui/onboarding';

export default function Tutorials() {
  const [search,setSearch]=useState('');
  const [selectedId,setSelectedId]=useState('');
  const {videos,isPending}=useOnboardingVideos('tutorials');
  const selected=videos.find(video=>video.id===selectedId) ?? videos[0];
  const visible=videos.filter(video=>video.title.toLowerCase().includes(search.trim().toLowerCase()));
  return <PublicStudio>
    <section className="desk-academy">
      <div><h1>Captionroom <span>Academy</span></h1>
        {selected && <><h2>{selected.title}</h2><p>{selected.description}</p>
          <Link className="desk-button" href="/studio">Practice in studio</Link></>}
      </div>
      {selected && <video key={selected.path} src={selected.path} poster={selected.poster || undefined}
        controls playsInline preload="metadata" aria-label={selected.title}/>}
    </section>
    <section className="desk-library">
      <header className="desk-section-head"><h2>Video Library</h2><SearchField label="Search by lesson" value={search} onChange={setSearch}/></header>
      <div className="desk-grid">{visible.map(video=><button key={video.id} type="button" className="desk-panel desk-lesson"
        aria-pressed={selected?.id===video.id} onClick={()=>setSelectedId(video.id)}><Clapperboard size={22} strokeWidth={1.5}/><strong>{video.title}</strong></button>)}</div>
      {!visible.length && <p>{isPending?'Loading lessons…':search?'No lessons match your search.':'No lessons are published.'}</p>}
    </section>
  </PublicStudio>;
}
