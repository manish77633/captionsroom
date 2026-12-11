let pending: {projectId:string;file:File}|undefined;

export function handOffVideo(projectId:string,file:File) {
  pending={projectId,file};
}

export function getHandedOffVideo(projectId:string) {
  return pending?.projectId===projectId ? pending.file : undefined;
}

export function clearHandedOffVideo(projectId:string) {
  if(pending?.projectId===projectId) pending=undefined;
}
