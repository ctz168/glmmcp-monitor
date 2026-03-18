const puppeteer = require('puppeteer-core');
const fetch = require('node-fetch');

(async () => {
  const version = await (await fetch('http://127.0.0.1:9222/json/version')).json();
  const browser = await puppeteer.connect({ browserWSEndpoint: version.webSocketDebuggerUrl, defaultViewport: null });
  const page = (await browser.pages())[0];
  
  console.log('URL:', page.url());
  
  const text = await page.evaluate(() => document.body.innerText);
  
  // 检查登录状态
  const hasLoginText = ['登录', '密码', '手机号', '验证码', '立即登录'].some(k => text.includes(k));
  const hasExitText = text.includes('退出') || text.includes('个人中心');
  
  console.log('Has login text:', hasLoginText);
  console.log('Has exit/personal center:', hasExitText);
  console.log('Probably logged in:', !hasLoginText || hasExitText);
  
  // 输出关键部分
  console.log('\n=== Text preview (first 1000 chars) ===');
  console.log(text.substring(0, 1000));
  
  await browser.disconnect();
})().catch(console.error);
