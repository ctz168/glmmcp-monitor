import puppeteer from 'puppeteer-core';

async function test() {
  try {
    const browser = await puppeteer.connect({
      browserWSEndpoint: 'ws://127.0.0.1:9222/devtools/browser/dc3712a7-71e8-485b-ac7f-de671fb47d8c',
      defaultViewport: null
    });
    
    console.log('✅ Connected');
    const pages = await browser.pages();
    const page = pages[0];
    console.log('URL:', page.url());
    
    // Check login status by looking for common login indicators
    const bodyText = await page.evaluate(() => document.body.innerText);
    const hasLoginBtn = bodyText.includes('登录') && (bodyText.includes('密码') || bodyText.includes('手机号'));
    const hasUserMenu = !hasLoginBtn && (bodyText.includes('退出') || bodyText.includes('个人中心') || bodyText.includes('智谱清言'));
    
    console.log('Has login button text:', hasLoginBtn);
    console.log('Has user menu/text:', hasUserMenu);
    
    // Get a preview
    console.log('\n=== Preview (first 500 chars) ===');
    console.log(bodyText.substring(0, 500));
    
    await browser.disconnect();
    console.log('\n✅ Disconnected');
  } catch (err) {
    console.error('❌ Error:', err.message);
  }
}

test();
