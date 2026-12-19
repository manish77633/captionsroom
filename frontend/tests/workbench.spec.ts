import { expect,test } from '@playwright/test';

test('workbench sends uploads to Studio and keeps the sample available',async({page})=>{
  await page.goto('/workbench');
  await expect(page.locator('input[type=file]')).toHaveCount(0);
  await expect(page.getByRole('link',{name:'Open Studio'})).toHaveAttribute('href','/studio');
  await page.getByRole('link',{name:'Open sample'}).click();
  await expect(page).toHaveURL(/\/preview$/);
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
