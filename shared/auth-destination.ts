const workspacePath=/^\/(?:admin|account|dashboard|studio|clipper|projects|profile|subscription|support|tutorials)(?:\/|$)/;
const editorPath=/^\/editor\/[a-f\d]{24}\/?$/i;

/** Limit post-login navigation to this application's workspace. */
export function safeReturnPath(value:unknown, role?:string):string|undefined {
  if(typeof value!=='string' || value.length>512 || !value.startsWith('/') ||
    /[\\\u0000-\u0020\u007f]|%2f|%5c/i.test(value.split(/[?#]/,1)[0])) return;
  const base='https://return.invalid';
  const url=new URL(value,base);
  if(url.origin!==base || (!workspacePath.test(url.pathname)&&!editorPath.test(url.pathname))) return;
  if(role!==undefined&&role!=='admin'&&/^\/admin(?:\/|$)/.test(url.pathname)) return;
  return url.pathname+url.search+url.hash;
}

export function loginLink(path:string) {
  const target=safeReturnPath(path);
  return target?'/login?returnTo='+encodeURIComponent(target):'/login';
}
