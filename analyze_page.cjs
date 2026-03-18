const puppeteer = require('puppeteer-core');

(async () => {
  try {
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
    console.log('Current URL:', page.url());
    
    // 分析页面结构
    const analysis = await page.evaluate(() => {
      const result = {
        // 查找所有可能的输入框
        textareas: Array.from(document.querySelectorAll('textarea')).map(ta => ({
          placeholder: ta.placeholder || '',
          className: ta.className || '',
          id: ta.id || '',
          rows: ta.rows
        })),
        
        // 查找所有按钮
        buttons: Array.from(document.querySelectorAll('button')).map(btn => ({
          text: (btn.textContent || '').trim().substring(0, 50),
          className: btn.className || '',
          type: btn.type || '',
          ariaLabel: btn.getAttribute('aria-label') || ''
        })),
        
        // 查找所有可编辑区域
        editables: Array.from(document.querySelectorAll('[contenteditable]')).map(el => ({
          tagName: el.tagName,
          className: el.className || '',
          text: (el.textContent || '').trim().substring(0, 50)
        })),
        
        // 查找消息区域
        messageContainers: Array.from(document.querySelectorAll('[class*="message"], [class*="chat"], [class*="bubble"], [data-message]')).map(el => ({
          className: el.className || '',
          tagName: el.tagName,
          textPreview: (el.textContent || '').trim().substring(0, 100)
        }))
      };
      return result;
    });
    
    console.log('\n=== TEXTAREAS ===');
    analysis.textareas.forEach((t, i) => console.log(i+1 + '.', t.placeholder, '-', t.className));
    
    console.log('\n=== BUTTONS ===');
    analysis.buttons.forEach((b, i) => console.log(i+1 + '.', b.text || '(no text)', `[${b.type}]`, b.className));
    
    console.log('\n=== EDITABLES ===');
    analysis.editables.forEach((e, i) => console.log(i+1 + '.', e.tagName, e.className, '-', e.text));
    
    console.log('\n=== MESSAGE CONTAINERS (first 10) ===');
    analysis.messageContainers.slice(0, 10).forEach((m, i) => console.log(i+1 + '.', m.className, '-', m.textPreview));
    
    await browser.disconnect();
  } catch (err) {
    console.error('Error:', err.message);
  }
})();
