'use client';

import Link from 'next/link';
import { PreviewWorkspace } from '../preview/workspace';
import { Studio } from './studio';

export function AccountEditor({id}: {id:string}) {
  return <Studio id={id} renderLocal={project => <div>
    <p className="hint" style={{padding:'8px 16px'}}>
      <Link href="/studio">Back to projects</Link> · {project.name} · Videos and caption edits are saved in this browser.
    </p>
    <PreviewWorkspace key={project.id} scope={project.id} exportOwner={project.previewOwner} />
  </div>} />;
}
