const puppeteer = require('puppeteer-core');

(async () => {
  const browser = await puppeteer.connect({
    browserWSEndpoint: 'ws://127.0.0.1:9222/devtools/browser/dc3712a7-71e8-485b-ac7f-de671fb47d8c',
    defaultViewport: null
  });
  
  const page = (await browser.pages())[0];
  console.log('Current URL:', page.url());
  
  // 检查是否在 ChatGLM 域名下且不是登录页
  const url = page.url();
  const isChatGLM = url.includes('chatglm.cn');
  const isLoginPage = url.includes('/login') || url.includes('signin');
  
  console.log('Is ChatGLM:', isChatGLM);
  console.log('Is login page:', isLoginPage);
  
  // 简单检查：如果能访问到 chatglm.cn 的非登录页面，就认为已登录
  const loggedIn = isChatGLM && !isLoginPage;
  console.log('Logged in:', loggedIn);
  
  await browser.disconnect();
})().catch(console.error);
