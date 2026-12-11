import { fileURLToPath } from 'node:url';
import { expect,test } from '@playwright/test';

test('rejects empty and spoofed files and opens a valid local video',async({page})=>{
  await page.goto('/workbench');
  const upload=page.locator('input[type=file]');
  await upload.setInputFiles({name:'empty.mp4',mimeType:'video/mp4',buffer:Buffer.alloc(0)});
  await expect(page.getByText('The selected video is empty.',{exact:true})).toBeVisible();
  await upload.setInputFiles({name:'spoof.mp4',mimeType:'video/mp4',buffer:Buffer.from('fake video')});
  await expect(page.getByText('This file has an unsupported video container.',{exact:true})).toBeVisible();
  await upload.setInputFiles(fileURLToPath(new URL('../public/videos/finance-0.mp4',import.meta.url)));
  await expect(page).toHaveURL(/\/preview$/);
  await expect(page.locator('video').first()).toBeVisible();
  const saveDraft=page.getByRole('button',{name:'Save draft',exact:true});
  await expect(saveDraft).toBeEnabled();
  await saveDraft.click();
});

test('opens tutorials and support from the mobile workspace',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/workbench');
  await page.getByRole('link',{name:'Tutorials'}).click();
  await expect(page.getByRole('heading',{name:'Learn the editor'})).toBeVisible();
  await page.getByRole('link',{name:'Help & support'}).click();
  await page.getByText('Where are local videos saved?').click();
  await expect(page.getByText(/saves the active file and edits/)).toBeVisible();
});
