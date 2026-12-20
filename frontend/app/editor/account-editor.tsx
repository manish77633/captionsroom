'use client';

import Link from 'next/link';
import { PreviewWorkspace } from '../preview/workspace';
import { Studio } from './studio';

export function AccountEditor({id}: {id:string}) {
  return <Studio id={id} renderLocal={project => <div className="account-preview-editor">
    <p className="hint account-preview-banner">
      <Link href="/studio">Back to projects</Link> · {project.name} · Caption edits and exports save to your account. The source video stays in this browser.
    </p>
    <PreviewWorkspace key={project.id} scope={project.id} mediaLimits={project.mediaLimits}
      snapshot={{revision:project.revision,editor:project.editor,mediaKey:project.localMediaKey}} />
  </div>} />;
}
