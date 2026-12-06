import { access, copyFile, mkdir, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const locations=['frontend/public/caption-fonts','../frontend/public/caption-fonts','public/caption-fonts'];

/** Stages only trusted application fonts in the isolated FFmpeg directory. */
export async function copyCaptionFonts(directory:string) {
  for(const location of locations){
    const source=resolve(location);
    const available=await access(join(source,'NotoSansDevanagari-Regular.ttf')).then(()=>true,()=>false);
    if(!available) continue;
    const files=(await readdir(source)).filter(name=>name.endsWith('.ttf'));
    const destination=join(directory,'caption-fonts');
    await mkdir(destination,{recursive:true});
    await Promise.all(files.map(file=>copyFile(join(source,file),join(destination,file))));
    return;
  }
  throw new Error('Bundled caption fonts are missing');
}
