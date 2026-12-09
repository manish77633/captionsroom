const storageKey='captionroom.session-tab';
let scopePromise:Promise<string>|undefined;

function freshScope() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte=>byte.toString(16).padStart(2,'0')).join('');
}

function reserveScope(id:string) {
  // A duplicated tab may start with a copy of sessionStorage. The live tab owns the lock.
  return new Promise<boolean>((resolve,reject)=>{
    void navigator.locks.request('captionroom.session.'+id,{ifAvailable:true},lock=>{
      resolve(Boolean(lock));
      if(lock) return new Promise<void>(release=>{
        window.addEventListener('pagehide',()=>release(),{once:true});
      });
    }).catch(reject);
  });
}

async function initializeScope() {
  let stored:string|null=null;
  try { stored=sessionStorage.getItem(storageKey); } catch {}
  let id=stored&&/^[a-f0-9]{32}$/.test(stored)?stored:freshScope();
  if(navigator.locks) {
    // Give a document being replaced by a reload time to release its ownership.
    try {
      for(let attempt=0;!(await reserveScope(id));attempt++) {
        if(attempt===2) id=freshScope();
        else await new Promise(resolve=>setTimeout(resolve,30));
      }
    } catch {}
  }
  try { sessionStorage.setItem(storageKey,id); } catch {}
  return id;
}

export async function tabApiUrl(path:string) {
  scopePromise ??= initializeScope();
  return '/api/tab/'+await scopePromise+path;
}
