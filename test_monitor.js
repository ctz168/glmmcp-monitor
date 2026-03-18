#!/usr/bin/env node
/**
 * 测试 MCP 监控服务器
 */

const { spawn } = require('child_process');
const readline = require('readline');

class MCPClient {
  constructor(serverPath) {
    this.serverPath = serverPath;
    this.process = null;
    this.rl = null;
    this.requestId = 0;
    this.pendingRequests = new Map();
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.process = spawn('node', [this.serverPath], {
        stdio: ['pipe', 'pipe', 'pipe']
      });

      this.rl = readline.createInterface({
        input: this.process.stdout,
        output: this.process.stdin,
        terminal: false
      });

      this.process.stderr.on('data', (data) => {
        console.error(`[SERVER] ${data.toString().trim()}`);
      });

      this.process.on('close', (code) => {
        console.log(`Server exited with code ${code}`);
      });

      // 简化的 MCP 协议实现（仅用于测试）
      this.rl.on('line', (line) => {
        try {
          const msg = JSON.parse(line);
          this.handleMessage(msg);
        } catch (e) {
          // 忽略非 JSON 行（如日志输出）
        }
      });

      resolve();
    });
  }

  handleMessage(msg) {
    if (msg.id && this.pendingRequests.has(msg.id)) {
      const { resolve, reject } = this.pendingRequests.get(msg.id);
      this.pendingRequests.delete(msg.id);
      
      if (msg.error) {
        reject(new Error(msg.error.message || msg.error));
      } else {
        resolve(msg.result);
      }
    }
  }

  async callTool(name, arguments = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.requestId;
      this.pendingRequests.set(id, { resolve, reject });

      const request = {
        jsonrpc: '2.0',
        id,
        method: 'tools/call',
        params: {
          name,
          arguments
        }
      };

      this.process.stdin.write(JSON.stringify(request) + '\n');
    });
  }

  async listTools() {
    return new Promise((resolve, reject) => {
      const id = ++this.requestId;
      this.pendingRequests.set(id, { resolve, reject });

      const request = {
        jsonrpc: '2.0',
        id,
        method: 'tools/list'
      };

      this.process.stdin.write(JSON.stringify(request) + '\n');
    });
  }

  disconnect() {
    if (this.process) {
      this.process.kill();
    }
  }
}

async function testMonitor() {
  const client = new MCPClient('/root/.openclaw/workspace/ctz168-glmmcp-monitor/dist/index.js');

  try {
    console.log('🔌 连接到 MCP 监控服务器...');
    await client.connect();
    console.log('✅ 已连接\n');

    // 1. 列出可用工具
    console.log('📋 获取工具列表...');
    const tools = await client.listTools();
    console.log(`发现 ${tools.tools.length} 个工具:\n`);
    tools.tools.forEach(t => {
      console.log(`  • ${t.name}: ${t.description || '(无描述)'}`);
    });
    console.log('');

    // 2. 创建新聊天
    console.log('🆕 创建新聊天...');
    const createResult = await client.callTool('create_chat');
    console.log(createResult.content[0].text);
    console.log('');

    // 提取 chat_id
    const chatIdMatch = createResult.content[0].text.match(/Chat ID: (.+)/);
    if (!chatIdMatch) {
      console.error('❌ 无法获取 chat_id');
      return;
    }
    const chatId = chatIdMatch[1];
    console.log(`📌 Chat ID: ${chatId}\n`);

    // 3. 发送消息
    const message = '你好，请简单介绍一下你自己，用一句话。';
    console.log(`📤 发送消息: "${message}"`);
    const sendResult = await client.callTool('send_message', { chat_id: chatId, message });
    console.log(sendResult.content[0].text);
    console.log('');

    // 4. 监控聊天（等待响应）
    console.log('⏳ 开始监控聊天（等待响应）...\n');
    
    // 模拟监控：每2秒检查一次更新，持续30秒
    const startTime = Date.now();
    const timeout = 30000;
    const checkInterval = 2000;

    const monitor = setInterval(async () => {
      try {
        const updates = await client.callTool('get_updates', { chat_id: chatId });
        console.log(`[${new Date().toLocaleTimeString()}] ${updates.content[0].text}`);
        
        // 检查状态
        const status = await client.callTool('get_chat_status', { chat_id });
        const statusText = status.content[0].text;
        
        if (statusText.includes('completed') || statusText.includes('completed')) {
          clearInterval(monitor);
          console.log('\n✅ 聊天完成！');
          console.log('\n📊 最终状态:');
          console.log(statusText);
        }
      } catch (err) {
        console.error('监控错误:', err.message);
      }
    }, checkInterval);

    // 设置超时
    setTimeout(() => {
      clearInterval(monitor);
      console.log('\n⏰ 监控超时');
      client.disconnect();
    }, timeout);

  } catch (err) {
    console.error('❌ 测试失败:', err);
    client.disconnect();
  }
}

testMonitor().catch(console.error);
