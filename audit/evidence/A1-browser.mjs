import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
const require=createRequire(process.cwd()+'/frontend/package.json');
const {chromium}=require('playwright');
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
const allRoutes=['/','/login','/signup','/forgot-password','/reset-password','/preview','/workbench','/admin','/studio','/dashboard','/profile','/account','/subscription','/plugins','/refer','/support','/tutorials','/editor/0123456789abcdef01234567'];
const routes=process.env.KALAKAR_AUDIT_ROUTES?.split(',')??allRoutes;
const runs=[];
const redact=value=>String(value).replace(/\/tab\/[a-f0-9]{32}/g,'/tab/[scope]')
  .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[email]')
  .replace(/([?&#](?:code|state|token|signature|x-amz-signature)=)[^&\s"']+/gi,'$1[redacted]');
const safeUrl=url=>redact(new URL(url).pathname);
for(const width of [390,1440]) {
  for(let i=0;i<routes.length;i+=3) await Promise.all(routes.slice(i,i+3).map(async path=>{
    const page=await browser.newPage({viewport:{width,height:900}});
    const errors=[],warnings=[],network=[],cancelled=[];
    page.on('pageerror',message=>errors.push(redact(message)));
    page.on('console',message=>{if(message.type()==='error')errors.push(redact(message.text()));if(message.type()==='warning')warnings.push(redact(message.text()));});
    page.on('response',response=>{if(response.status()>=400)network.push([response.status(),safeUrl(response.url())]);});
    page.on('requestfailed',request=>{
      const entry=[request.failure()?.errorText,safeUrl(request.url()),request.resourceType()];
      if(entry[0]==='net::ERR_ABORTED'&&(entry[2]==='media'||/\.(mp4|webm|mov|ogg|mp3|wav)$/i.test(entry[1]))) cancelled.push(entry);
      else network.push(entry);
    });
    try{
      const response=await page.goto((process.env.KALAKAR_AUDIT_URL??'http://localhost:3000')+path,{waitUntil:'domcontentloaded',timeout:30000});
      await page.locator('body').waitFor({timeout:8000});
      await page.waitForTimeout(750);
      await page.addScriptTag({path:process.env.KALAKAR_AXE_PATH});
      const axe=await page.evaluate(async()=>await window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}));
      const sizes=await page.evaluate(()=>({window:innerWidth,document:document.documentElement.scrollWidth}));
      runs.push({path,width,status:response?.status(),sizes,errors,warnings,network,cancelled,violations:axe.violations.map(({id,impact,nodes})=>({id,impact,nodes:nodes.map(({target,failureSummary})=>({target:target.map(value=>redact(value)),failureSummary:redact(failureSummary)}))}))});
    }catch(error){runs.push({path,width,errors,warnings,network,cancelled,scanError:redact(error)});}
    finally{await page.close();}
  }));
}
await browser.close();
await writeFile(process.env.KALAKAR_AUDIT_OUTPUT??'audit/evidence/A1-browser.json',JSON.stringify(runs,null,2));
for(const row of runs) console.log(JSON.stringify({path:row.path,width:row.width,status:row.status,overflow:row.sizes?.document-row.width,errors:row.errors.length,warnings:row.warnings.length,network:row.network.length,cancelledMedia:row.cancelled.length,scanError:row.scanError,axe:row.violations?.map(x=>[x.id,x.impact,x.nodes.length])}));
