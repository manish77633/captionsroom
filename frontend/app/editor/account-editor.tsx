'use client';

import { PreviewWorkspace } from '../preview/workspace';
import { Studio } from './studio';

export function AccountEditor({id,legacyRenderer}: {id:string;legacyRenderer?:boolean}) {
  return <Studio id={id} renderLocal={project =>
    <PreviewWorkspace key={project.id} scope={project.id} mediaLimits={project.mediaLimits} legacyRenderer={legacyRenderer} browserBeta={project.browserProject}
      snapshot={{revision:project.revision,editor:project.editor,mediaKey:project.localMediaKey}} />} />;
}
