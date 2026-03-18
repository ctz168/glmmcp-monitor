import puppeteer from 'puppeteer-core';

async function test() {
  try {
    // 使用正确的 endpoint
    const browser = await puppeteer.connect({
      browserWSEndpoint: 'ws://127.0.0.1:9222/devtools/browser/dc3712a7-71e8-485b-ac7f-de671fb47d8c',
      defaultViewport: null
    });
    
    console.log('✅ Connected');
    const pages = await browser.pages();
    console.log('Pages:', pages.length);
    
    const page = pages[0];
    console.log('URL:', page.url());
    
    const hasLoginBtn = await page.evaluate(() => {
      return !!document.querySelector('a[href*="login"], button:has-text("登录")');
    });
    console.log('Has login button:', hasLoginBtn);
    
    await browser.disconnect();
  } catch (err) {
    console.error('Error:', err.message);
  }
}

test();
