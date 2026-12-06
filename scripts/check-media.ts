import { financeMedia } from '../frontend/app/media';

async function main() {
const base = process.env.PLAYWRIGHT_EXISTING_URL ?? 'http://127.0.0.1:3001';
const paths = new Set<string>();
for (const item of financeMedia) {
  if (paths.has(item.src)) throw Error('Duplicate media '+item.src);
  paths.add(item.src);
  if (Math.min(item.w,item.h)<720) throw Error('Below 720p short edge: '+item.src);
  for (const path of [item.src,item.poster]) {
    const result = await fetch(new URL(path,base),{method:'HEAD'});
    if (!result.ok) throw Error(path+' returned '+result.status);
  }
}
console.log(paths.size,'media entries reachable');

}
void main().catch(error => { console.error(error); process.exitCode = 1; });

