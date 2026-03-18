import puppeteer from 'puppeteer-core';

async function testConnection() {
  try {
    const browser = await puppeteer.connect({
      browserWSEndpoint: 'ws://127.0.0.1:9222/devtools/browser/dc3712a7-71e8-485b-ac7f-de671fb47d8c',
      defaultViewport: null
    });
    
    console.log('✅ Connected to Chrome');
    const pages = await browser.pages();
    console.log(`Found ${pages.length} pages`);
    
    const page = pages[0];
    console.log('Page URL:', page.url());
    console.log('Page title:', await page.title());
    
    // Check login
    const hasLoginBtn = await page.evaluate(() => {
      return !!document.querySelector('a[href*="login"], button:has-text("登录")');
    });
    console.log('Has login button:', hasLoginBtn);
    
    await browser.disconnect();
    console.log('✅ Test complete');
  } catch (err) {
    console.error('❌ Error:', err.message);
  }
}

testConnection().catch(console.error);
