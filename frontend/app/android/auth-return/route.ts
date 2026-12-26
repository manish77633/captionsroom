export function GET(request:Request){
  const code=new URL(request.url).searchParams.get('code')??'';
  const valid=/^[A-Za-z0-9_-]{43}$/.test(code);
  const link=valid
    ? '<p><a href="intent://caption.movictel.com/android/auth-return?code='+code+'#Intent;scheme=https;package=com.yourbrand.aitool;end">Open Captionroom app</a></p>'
    : '<p>This sign-in link has expired. Start again in the app.</p>';
  return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Return to Captionroom</title><main><h1>Return to Captionroom</h1>'+link+'</main></html>',{
    status:valid?200:400,
    headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'},
  });
}
