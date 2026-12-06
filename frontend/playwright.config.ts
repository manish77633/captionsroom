import { defineConfig } from '@playwright/test';
const existing=process.env.PLAYWRIGHT_EXISTING_URL;
export default defineConfig({
  testDir:'./tests',
  use:{baseURL:existing || 'http://localhost:3100',trace:'retain-on-failure',
    launchOptions:{executablePath:process.env.PLAYWRIGHT_CHROMIUM_PATH}},
  webServer:existing?undefined:{command:'npm run dev -- --port 3100',url:'http://localhost:3100',timeout:120000,
    env:{CAPTIONROOM_NEXT_DIST:'.next-test'}},
  reporter:'list',
});
