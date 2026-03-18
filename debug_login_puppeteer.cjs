const { chromium } = require('puppeteer-core');

(async () => {
  // 连接到已存在的 Chrome
  const browser = await chromium.connectOverCDP('ws://127.0.0.1:9222/devtools/browser/dc3712a7-71e8-485b-ac7f-de671fb47d8c');
  const page = (await browser.pages())[0];
  
  console.log('URL:', page.url());
  
  const text = await page.evaluate(() => document.body.innerText);
  
  // 检查登录状态
  const hasLoginText = ['登录', '密码', '手机号', '验证码', '立即登录'].some(k => text.includes(k));
  const hasExitText = text.includes('退出') || text.includes('个人中心');
  
  console.log('Has login text:', hasLoginText);
  console.log('Has exit/personal center:', hasExitText);
  console.log('Probably logged in:', !hasLoginText || hasExitText);
  
  await browser.disconnect();
})().catch(console.error);
