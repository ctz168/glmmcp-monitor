import puppeteer from 'puppeteer-core';

async function debugLogin() {
  try {
    // 连接到 Chrome
    const browser = await puppeteer.connect({
      browserWSEndpoint: 'ws://127.0.0.1:9222/devtools/browser/dc3712a7-71e8-485b-ac7f-de671fb47d8c',
      defaultViewport: null
    });
    
    const page = (await browser.pages())[0];
    console.log('Current URL:', page.url());
    
    // 导航到 ChatGLM 首页（如果不是的话）
    if (!page.url().includes('chatglm.cn')) {
      await page.goto('https://chatglm.cn', { waitUntil: 'networkidle0', timeout: 15000 });
    }
    
    // 执行登录检查（复制自 MCP 服务器）
    const bodyText = await page.evaluate(() => document.body.innerText);
    
    const loginIndicators = ['登录', '密码', '手机号', '验证码', '立即登录', 'sign in', 'login'];
    const hasLoginText = loginIndicators.some(indicator => bodyText.includes(indicator));
    
    const hasLoginForm = await page.$('input[type="password"], input[name*="password"], form[action*="login"]');
    
    console.log('Has login text:', hasLoginText);
    console.log('Has login form:', !!hasLoginForm);
    console.log('Is logged in (negated):', !(hasLoginText || hasLoginForm));
    
    // 输出页面关键部分
    console.log('\n=== Page content (first 800 chars) ===');
    console.log(bodyText.substring(0, 800));
    
    await browser.disconnect();
  } catch (err) {
    console.error('Error:', err.message);
  }
}

debugLogin().catch(console.error);
