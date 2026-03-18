const puppeteer = require('puppeteer-core');

(async () => {
  const browser = await puppeteer.connect({
    browserWSEndpoint: 'ws://127.0.0.1:9222/devtools/browser/dc3712a7-71e8-485b-ac7f-de671fb47d8c',
    defaultViewport: null
  });
  
  const page = (await browser.pages())[0];
  
  // 查找所有按钮和输入框
  const elements = await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button')).map(btn => ({
      tag: 'button',
      text: (btn.textContent || '').trim().substring(0, 50),
      class: (btn.className || '').substring(0, 50),
      type: btn.type || ''
    }));
    
    const inputs = Array.from(document.querySelectorAll('input')).map(inp => ({
      tag: 'input',
      type: inp.type || '',
      placeholder: inp.placeholder || '',
      class: (inp.className || '').substring(0, 50)
    }));
    
    const textareas = Array.from(document.querySelectorAll('textarea')).map(ta => ({
      tag: 'textarea',
      placeholder: ta.placeholder || '',
      class: (ta.className || '').substring(0, 50)
    }));
    
    return { buttons, inputs, textareas };
  });
  
  console.log('\n=== Buttons ===');
  elements.buttons.forEach((b, i) => console.log(i+1 + '.', b.text || '(no text)', `[${b.type}]`, b.class));
  
  console.log('\n=== Inputs ===');
  elements.inputs.forEach((inp, i) => console.log(i+1 + '.', inp.type, inp.placeholder, inp.class));
  
  console.log('\n=== Textareas ===');
  elements.textareas.forEach((ta, i) => console.log(i+1 + '.', ta.placeholder, ta.class));
  
  await browser.disconnect();
})().catch(console.error);
