'use client';

import { PreviewWorkspace } from '../preview/workspace';
import { Studio } from './studio';

export function AccountEditor({id}: {id:string}) {
  return <Studio id={id} renderLocal={project =>
    <PreviewWorkspace key={project.id} scope={project.id} mediaLimits={project.mediaLimits} browserBeta={project.browserProject}
      snapshot={{revision:project.revision,editor:project.editor,mediaKey:project.localMediaKey}} />} />;
}
