#!/usr/bin/env node
// 检查 ChatGLM 登录状态
const puppeteer = require('puppeteer-core');
const fetch = require('node-fetch');

async function checkLogin() {
  const versionRes = await fetch('http://127.0.0.1:9222/json/version');
  const versionData = await versionRes.json();
  const browserWSEndpoint = versionData.webSocketDebuggerUrl;
  
  const browser = await puppeteer.connect({ 
    browserWSEndpoint, 
    defaultViewport: null 
  });
  
  const page = (await browser.pages())[0];
  console.log('Page URL:', page.url());
  
  const text = await page.evaluate(() => document.body.innerText);
  
  // 检查登录按钮
  const hasLoginBtn = await page.$('a[href*="login"], button:has-text("登录")');
  console.log('Has login button:', !!hasLoginBtn);
  
  // 检查用户头像/菜单
  const hasUserMenu = await page.$('[class*="user"], [class*="avatar"], .user-avatar');
  console.log('Has user menu:', !!hasUserMenu);
  
  // 输出关键部分
  console.log('\n=== Page text preview (first 2000 chars) ===');
  console.log(text.substring(0, 2000));
  
  await browser.disconnect();
}

checkLogin().catch(console.error);
