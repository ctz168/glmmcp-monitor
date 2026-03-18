import puppeteer from 'puppeteer-core';

async function checkChatGLM() {
  // 获取 WebSocket endpoint
  const fetch = (await import('node-fetch')).default;
  const versionRes = await fetch('http://127.0.0.1:9222/json/version');
  const versionData = await versionRes.json();
  const browserWSEndpoint = versionData.webSocketDebuggerUrl;
  
  const browser = await puppeteer.connect({ 
    browserWSEndpoint, 
    defaultViewport: null 
  });
  
  const page = (await browser.pages())[0];
  console.log('Page URL:', page.url());
  
  // 检查登录按钮
  const hasLoginBtn = await page.evaluate(() => {
    return !!document.querySelector('a[href*="login"], button:has-text("登录")');
  });
  
  // 检查用户菜单
  const hasUserMenu = await page.evaluate(() => {
    return !!document.querySelector('[class*="user"], [class*="avatar"], .user-avatar');
  });
  
  console.log('Has login button:', hasLoginBtn);
  console.log('Has user menu:', hasUserMenu);
  
  // 获取页面文本片段
  const text = await page.evaluate(() => document.body.innerText.substring(0, 1500));
  console.log('\n=== Page text preview (first 1500 chars) ===');
  console.log(text);
  
  // 检查关键文本
  console.log('\n=== Key indicators ===');
  console.log('Contains "智谱清言":', text.includes('智谱清言'));
  console.log('Contains "登录":', text.includes('登录'));
  console.log('Contains "回答中":', text.includes('回答中'));
  
  if (!hasLoginBtn && hasUserMenu) {
    console.log('\n✅ Page appears to be logged in!');
  } else if (hasLoginBtn) {
    console.log('\n⚠️ Login button detected - need to login');
  } else {
    console.log('\n❓ Unclear status');
  }
  
  await browser.disconnect();
}

checkChatGLM().catch(console.error);
