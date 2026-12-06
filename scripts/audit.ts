import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

async function main() {
const origin = process.env.PLAYWRIGHT_EXISTING_URL ?? 'http://127.0.0.1:3001';
await mkdir('output/playwright', { recursive: true });
const browser = await chromium.launch({channel:'msedge'});
try {
  for (const [width,height,reducedMotion] of [[1440,900,'no-preference'],[1024,768,'no-preference'],[390,844,'no-preference'],[390,844,'reduce']] as const) {
    const page = await browser.newPage({ viewport:{width,height},reducedMotion });
    const errors:string[] = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin);
    const demo = page.locator('#product-demo');
    for (const title of ['Upload','Generate','Sync','Style','Timeline','Export']) {
      await demo.getByRole('navigation').getByRole('button',{name:new RegExp(title)}).click();
    }
    await demo.getByText('Open editor to export').waitFor();
    if (await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth)) throw Error('Horizontal overflow at '+width);
    if (errors.length) throw Error(errors.join('\n'));
    await demo.screenshot({path:'output/playwright/demo-'+width+'-'+reducedMotion+'.png'});
    await page.screenshot({fullPage:true,path:'output/playwright/page-'+width+'-'+reducedMotion+'.png'});
    await page.close();
    console.log(width,reducedMotion,'six steps and layout passed');
  }
} finally { await browser.close(); }

}
void main().catch(error => { console.error(error); process.exitCode = 1; });
