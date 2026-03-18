import puppeteer from 'puppeteer-core';

async function testSelectors() {
  try {
    // 连接到现有的 ChatGLM 页面
    const browser = await puppeteer.connect({
      browserWSEndpoint: 'ws://127.0.0.1:9222/devtools/browser/dc3712a7-71e8-485b-ac7f-de671fb47d8c',
      defaultViewport: null
    });
    
    const page = (await browser.pages())[0];
    console.log('Page URL:', page.url());
    
    // 查找常见的按钮
    const buttons = await page.evaluate(() => {
      const allButtons = Array.from(document.querySelectorAll('button'));
      const result = [];
      allButtons.forEach(btn => {
        const text = btn.textContent?.trim() || '';
        const className = btn.className || '';
        if (text || className) {
          result.push({ text: text.substring(0, 50), className: className.substring(0, 50) });
        }
      });
      return result.slice(0, 20);
    });
    
    console.log('\n=== Buttons found ===');
    buttons.forEach((btn, i) => {
      console.log(`${i+1}. "${btn.text}" - class: ${btn.className}`);
    });
    
    await browser.disconnect();
  } catch (err) {
    console.error('Error:', err.message);
  }
}

testSelectors().catch(console.error);
