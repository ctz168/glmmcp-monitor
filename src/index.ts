import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from '@modelcontextprotocol/sdk/types.js'
import puppeteer from 'puppeteer-core'
import * as fs from 'fs'
import * as path from 'path'

const CONFIG_DIR = process.env.CONFIG_DIR || path.join(process.env.HOME || process.env.USERPROFILE || '.', '.glmmcp-monitor')
const SESSION_FILE = path.join(CONFIG_DIR, 'monitor-session.json')

interface ChatSession {
  id: string
  url?: string
  createdAt: string
  lastChecked: string
  messages: MessageRecord[]
  status: 'idle' | 'creating' | 'ready' | 'sending' | 'waiting' | 'completed' | 'error'
  error?: string
}

interface MessageRecord {
  timestamp: string
  content: string
  type: 'user' | 'agent' | 'system'
}

class ChatGLMMonitor {
  private server: Server
  private sessions: Map<string, ChatSession> = new Map()
  private browser: any = null
  private page: any = null
  private sessionFile: string

  constructor() {
    this.server = new Server(
      {
        name: 'ctz168-glmmcp-monitor',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    )
    this.sessionFile = SESSION_FILE
    this.loadSessions()
    this.setupHandlers()
  }

  private loadSessions(): void {
    try {
      if (fs.existsSync(this.sessionFile)) {
        const data = fs.readFileSync(this.sessionFile, 'utf-8')
        const sessions = JSON.parse(data)
        this.sessions = new Map(Object.entries(sessions).map(([id, session]: [string, any]) => [id, session]))
        console.log(`📂 已加载 ${this.sessions.size} 个会话`)
      }
    } catch (err) {
      console.error('加载会话失败:', err)
    }
  }

  private saveSessions(): void {
    try {
      if (!fs.existsSync(CONFIG_DIR)) {
        fs.mkdirSync(CONFIG_DIR, { recursive: true })
      }
      const sessionsObj: { [key: string]: ChatSession } = {}
      this.sessions.forEach((session, id) => {
        sessionsObj[id] = session
      })
      fs.writeFileSync(this.sessionFile, JSON.stringify(sessionsObj, null, 2))
    } catch (err) {
      console.error('保存会话失败:', err)
    }
  }

  private generateChatId(): string {
    return `chat_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
  }

  private async ensureBrowser(): Promise<any> {
    if (this.browser && this.browser.isConnected) {
      return this.browser
    }

    console.log('🔧 正在连接到 Chrome...')

    // 获取 browser WebSocket endpoint
    const browserWSEndpoint = await this.getBrowserWSEndpoint();
    
    // 仅尝试连接到已存在的 Chrome（不自动启动新的）
    this.browser = await puppeteer.connect({
      browserWSEndpoint: browserWSEndpoint,
      defaultViewport: null,
    })
    console.log('✅ 成功连接到 Chrome')

    // 获取或创建页面
    const pages = await this.browser.pages()
    if (pages.length > 0) {
      this.page = pages[0]
    } else {
      this.page = await this.browser.newPage()
    }

    // 设置用户代理
    await this.page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36')

    return this.browser
  }

  private async getBrowserWSEndpoint(): Promise<string> {
    // 只从现有 Chrome 获取 WebSocket endpoint，不启动新的
    const http = await import('http');
    return new Promise((resolve, reject) => {
      // 先尝试从 /json/version 获取 browser endpoint（更稳定）
      http.get('http://127.0.0.1:9222/json/version', (res: any) => {
        let data = '';
        res.on('data', (chunk: any) => data += chunk);
        res.on('end', () => {
          try {
            const versionData = JSON.parse(data);
            if (versionData.webSocketDebuggerUrl) {
              console.log('✅ 从 /json/version 获取 endpoint:', versionData.webSocketDebuggerUrl);
              resolve(versionData.webSocketDebuggerUrl);
            } else {
              // 回退到 /json/list
              this.getFromList(http).then(resolve).catch(reject);
            }
          } catch (e) {
            // 解析失败，回退到 /json/list
            this.getFromList(http).then(resolve).catch(reject);
          }
        });
      }).on('error', (err: any) => {
        // 连接失败，回退到 /json/list
        this.getFromList(http).then(resolve).catch(reject);
      });
    });
  }

  private async getFromList(http: any): Promise<string> {
    return new Promise((resolve, reject) => {
      http.get('http://127.0.0.1:9222/json/list', (res: any) => {
        let data = '';
        res.on('data', (chunk: any) => data += chunk);
        res.on('end', () => {
          try {
            const pages = JSON.parse(data);
            if (pages && pages.length > 0 && pages[0] && pages[0].webSocketDebuggerUrl) {
              const browserWs = pages[0].webSocketDebuggerUrl.replace('/devtools/page/', '/devtools/browser/');
              console.log('✅ 从 /json/list 获取 endpoint:', browserWs);
              resolve(browserWs);
            } else {
              reject(new Error('没有找到可用的页面。请先启动 Chrome: google-chrome --remote-debugging-port=9222 --user-data-dir=/tmp/chrome-debug https://chatglm.cn'));
            }
          } catch (e) {
            reject(e);
          }
        });
      }).on('error', (err: any) => {
        reject(new Error('无法连接到 Chrome 调试端口 9222。请先启动 Chrome:\n google-chrome --remote-debugging-port=9222 --user-data-dir=/tmp/chrome-debug https://chatglm.cn'));
      });
    });
  }

  private async navigateToChatGLM(): Promise<void> {
    await this.page.goto('https://chatglm.cn', { waitUntil: 'networkidle0', timeout: 30000 })
  }

  private async isLoggedIn(): Promise<boolean> {
    try {
      // 简化的登录检查：检查 URL 是否指向登录页
      const url = this.page.url();
      const isLoginPage = url.includes('/login') || url.includes('/signin') || url.includes('login?');
      
      if (isLoginPage) {
        return false;
      }
      
      // 额外检查：页面是否包含"智谱清言"或其他已登录的特征
      const bodyText = await this.page.evaluate(() => document.body.innerText);
      const hasChatGLMBrand = bodyText.includes('智谱清言') || bodyText.includes('ChatGLM');
      
      // 如果在 ChatGLM 主站且有品牌标识，认为已登录
      return hasChatGLMBrand;
    } catch (err) {
      console.error('登录检查出错:', err);
      return false;
    }
  }

  private async createNewChatInternal(): Promise<string> {
    const chatId = this.generateChatId()
    const session: ChatSession = {
      id: chatId,
      createdAt: new Date().toISOString(),
      lastChecked: new Date().toISOString(),
      messages: [],
      status: 'creating',
    }
    this.sessions.set(chatId, session)

    try {
      // 方法1: 点击"新对话"按钮
      const selectors = [
        'button:has-text("新对话")',
        'button:has-text("新建对话")',
        'button:has-text("新聊天")',
        'button.new-chat',
        'a[href*="/chat/new"]',
        '[class*="new-chat"]',
        '[class*="new-dialog"]',
      ]

      for (const selector of selectors) {
        try {
          const btn = await this.page.$(selector)
          if (btn) {
            await btn.click()
            await this.page.waitForTimeout(2000)
            session.url = this.page.url()
            session.status = 'ready'
            this.saveSessions()
            return chatId
          }
        } catch {
          continue
        }
      }

      // 方法2: 直接导航
      await this.page.goto('https://chatglm.cn/chat/new', { waitUntil: 'networkidle0' })
      await this.page.waitForTimeout(2000)
      session.url = this.page.url()
      session.status = 'ready'
      this.saveSessions()
      return chatId

    } catch (err: any) {
      session.status = 'error'
      session.error = `创建聊天失败: ${err.message}`
      this.saveSessions()
      throw err
    }
  }

  private async findMessageInput(): Promise<any> {
    // 针对 ChatGLM 页面的优化选择器
    const selectors = [
      'textarea.scroll-display-none',  // 当前页面使用的 class
      'textarea[placeholder*="输入"]',
      'textarea',
      '[contenteditable="true"]',
      '.input-area textarea',
      'div[contenteditable]',
      '.chat-input textarea',
      '[class*="input"] textarea',
    ]

    for (const selector of selectors) {
      const el = await this.page.$(selector)
      if (el) return el
    }
    return null
  }

  private async findSendButton(): Promise<any> {
    // ChatGLM 可能使用回车发送，但也可能有发送按钮
    const selectors = [
      'button[type="submit"]',
      '.send-btn',
      'button[class*="send"]',
      'button[aria-label*="发送"]',
      'button[title*="发送"]',
      'button[class*="提交"]',
      'button[class*="submit"]',
    ]
    
    for (const selector of selectors) {
      const el = await this.page.$(selector)
      if (el) return el
    }
    
    // 查找任何可能是发送按钮的元素（包含发送/提交文本）
    const possibleButtons = await this.page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      return buttons.find(btn => {
        const text = (btn.textContent || '').toLowerCase();
        return text.includes('发送') || text.includes('提交') || text.includes('send') || text.includes('submit');
      });
    });
    
    if (possibleButtons) {
      // 通过 XPath 获取这个元素
      const element = await this.page.$x('//button[contains(translate(text(), "ABCDEFGHIJKLMNOPQRSTUVWXYZ", "abcdefghijklmnopqrstuvwxyz"), "发送") or contains(translate(text(), "ABCDEFGHIJKLMNOPQRSTUVWXYZ", "abcdefghijklmnopqrstuvwxyz"), "提交") or contains(translate(text(), "ABCDEFGHIJKLMNOPQRSTUVWXYZ", "abcdefghijklmnopqrstuvwxyz"), "send") or contains(translate(text(), "ABCDEFGHIJKLMNOPQRSTUVWXYZ", "abcdefghijklmnopqrstuvwxyz"), "submit")]');
      if (element.length > 0) return element[0];
    }
    
    return null
  }

  private async captureNewMessages(chatId: string): Promise<MessageRecord[]> {
    const session = this.sessions.get(chatId)
    if (!session) {
      throw new Error(`会话 ${chatId} 不存在`)
    }

    const newMessages: MessageRecord[] = []
    
    try {
      // 获取页面上的所有消息 - 针对 ChatGLM 优化
      const pageMessages = await this.page.evaluate(() => {
        const result: {text: string, type: string}[] = []
        
        // ChatGLM 特定的消息选择器
        const selectors = [
          '[class*="message-item"]',
          '[class*="chat-item"]',
          '[class*="bubble"]',
          '[class*="response"]',
          '[class*="answer"]',
          '[class*="question"]',
          '.message',
          '.chat-message',
          '[data-message]',
          '[class*="ai-message"]',
          '[class*="user-message"]',
          // 包含主要内容区域的元素
          'main .content',
          '.chat-container > *',
          // 更通用的文本容器
          'p', 'div[role="text"]', 'span[role="text"]',
        ]
        
        for (const selector of selectors) {
          const elements = document.querySelectorAll(selector)
          if (elements.length > 0) {
            elements.forEach(el => {
              const text = (el.textContent || '').trim()
              if (text && text.length > 5) { // 降低过滤阈值，至少5个字符
                const className = el.className || ''
                const isUser = className.includes('user') || className.includes('right') || className.includes('question') || className.includes('输入')
                result.push({
                  text,
                  type: isUser ? 'user' : 'agent'
                })
              }
            })
            // 不 break，收集所有匹配的元素
          }
        }
        
        // 去重（基于文本内容）
        const seen = new Set<string>()
        return result.filter(item => {
          if (seen.has(item.text)) return false
          seen.add(item.text)
          return true
        })
      })

      // 找出新消息（基于长度和时间戳）
      const existingContents = new Set(session.messages.map(m => m.content))
      
      for (const msg of pageMessages) {
        if (!existingContents.has(msg.text) && msg.text.length > 20) {
          newMessages.push({
            timestamp: new Date().toISOString(),
            content: msg.text,
            type: msg.type as 'user' | 'agent',
          })
        }
      }

      // 更新会话
      if (newMessages.length > 0) {
        session.messages.push(...newMessages)
        session.lastChecked = new Date().toISOString()
        this.saveSessions()
      }

    } catch (err: any) {
      console.error('捕获消息失败:', err)
    }

    return newMessages
  }

  private setupHandlers(): void {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: 'create_chat',
            description: '创建新的聊天会话',
            inputSchema: { type: 'object', properties: {} },
          },
          {
            name: 'send_message',
            description: '向当前聊天发送消息',
            inputSchema: {
              type: 'object',
              properties: {
                chat_id: { type: 'string', description: '聊天ID' },
                message: { type: 'string', description: '要发送的消息' },
              },
              required: ['chat_id', 'message'],
            },
          },
          {
            name: 'get_updates',
            description: '获取指定聊天的更新（新消息）',
            inputSchema: {
              type: 'object',
              properties: {
                chat_id: { type: 'string', description: '聊天ID' },
              },
              required: ['chat_id'],
            },
          },
          {
            name: 'get_chat_status',
            description: '获取聊天状态和统计信息',
            inputSchema: {
              type: 'object',
              properties: {
                chat_id: { type: 'string', description: '聊天ID' },
              },
              required: ['chat_id'],
            },
          },
          {
            name: 'list_chats',
            description: '列出所有聊天会话',
            inputSchema: { type: 'object', properties: {} },
          },
          {
            name: 'monitor_chat',
            description: '监控聊天（创建+发送+等待完成，返回完整对话）',
            inputSchema: {
              type: 'object',
              properties: {
                message: { type: 'string', description: '要发送的消息' },
                timeout_seconds: { type: 'number', description: '等待超时时间（秒）', default: 60 },
              },
              required: ['message'],
            },
          },
        ],
      }
    })

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params
      let browser: any = null
      let chatId: string | null = null

      try {
        browser = await this.ensureBrowser()
        const page = this.page || (await browser.pages())[0]

        if (!page) {
          throw new Error('没有可用页面')
        }

        // 检查是否在 ChatGLM 域名下，如果不是则导航
        const currentUrl = page.url();
        if (!currentUrl.includes('chatglm.cn')) {
          console.log('当前不在 ChatGLM 页面，正在导航...');
          await this.navigateToChatGLM();
        }

        // 检查登录
        const loggedIn = await this.isLoggedIn()
        if (!loggedIn) {
          return {
            content: [{
              type: 'text',
              text: '❌ 未检测到登录状态。请先在浏览器中手动登录 ChatGLM，然后重试。',
            }],
          }
        }

        switch (name) {
          case 'create_chat': {
            chatId = await this.createNewChatInternal()
            return {
              content: [{
                type: 'text',
                text: `✅ 聊天已创建\nChat ID: ${chatId}\nStatus: ready`,
              }],
            }
          }

          case 'send_message': {
            const { chat_id, message } = args as { chat_id: string; message: string }
            const session = this.sessions.get(chat_id)
            
            if (!session) {
              return { content: [{ type: 'text', text: `❌ 聊天 ${chat_id} 不存在` }] }
            }

            if (session.status !== 'ready') {
              return { content: [{ type: 'text', text: `❌ 聊天状态不正确: ${session.status}` }] }
            }

            session.status = 'sending'
            this.saveSessions()

            // 找到输入框并发送消息
            const textarea = await this.findMessageInput()
            if (!textarea) {
              session.status = 'error'
              session.error = '未找到输入框'
              this.saveSessions()
              throw new Error('未找到输入框')
            }

            await textarea.click({ clickCount: 3 })
            await page.keyboard.press('Backspace')
            await textarea.type(message, { delay: 30 })

            const sendBtn = await this.findSendButton()
            if (sendBtn) {
              await sendBtn.click()
            } else {
              await page.keyboard.press('Enter')
            }

            // 记录用户消息
            session.messages.push({
              timestamp: new Date().toISOString(),
              content: message,
              type: 'user',
            })
            session.status = 'waiting'
            session.lastChecked = new Date().toISOString()
            this.saveSessions()

            return {
              content: [{
                type: 'text',
                text: `✅ 消息已发送\nChat ID: ${chat_id}\nStatus: waiting for response`,
              }],
            }
          }

          case 'get_updates': {
            const { chat_id } = args as { chat_id: string }
            const session = this.sessions.get(chat_id)
            
            if (!session) {
              return { content: [{ type: 'text', text: `❌ 聊天 ${chat_id} 不存在` }] }
            }

            const newMessages = await this.captureNewMessages(chat_id)
            
            if (newMessages.length === 0) {
              return {
                content: [{
                  type: 'text',
                  text: `📊 聊天 ${chat_id}\n状态: ${session.status}\n新消息: 0 条`,
                }],
              }
            }

            const messageText = newMessages.map((msg, i) => 
              `[${msg.type === 'user' ? '👤' : '🤖'}] ${msg.content.substring(0, 200)}${msg.content.length > 200 ? '...' : ''}`
            ).join('\n\n')

            return {
              content: [{
                type: 'text',
                text: `📨 聊天 ${chat_id}\n新消息: ${newMessages.length} 条\n\n${messageText}`,
              }],
            }
          }

          case 'get_chat_status': {
            const { chat_id } = args as { chat_id: string }
            const session = this.sessions.get(chat_id)
            
            if (!session) {
              return { content: [{ type: 'text', text: `❌ 聊天 ${chat_id} 不存在` }] }
            }

            const totalUserMessages = session.messages.filter(m => m.type === 'user').length
            const totalAgentMessages = session.messages.filter(m => m.type === 'agent').length

            // 检查当前页面状态
            const hasAnswerIndicator = await page.evaluate(() => {
              return document.body.innerText.includes('回答中') || 
                     document.body.innerText.includes('生成中') ||
                     document.body.innerText.includes('Thinking');
            })

            const currentStatus = session.status === 'waiting' && !hasAnswerIndicator ? 'completed' : session.status

            return {
              content: [{
                type: 'text',
                text: `📊 聊天状态报告\n` +
                      `ID: ${chat_id}\n` +
                      `状态: ${currentStatus}\n` +
                      `创建时间: ${session.createdAt}\n` +
                      `最后更新: ${session.lastChecked}\n` +
                      `总消息数: ${session.messages.length}\n` +
                      `  - 用户: ${totalUserMessages}\n` +
                      `  - Agent: ${totalAgentMessages}\n` +
                      `URL: ${session.url || 'N/A'}`,
              }],
            }
          }

          case 'list_chats': {
            const chatList = Array.from(this.sessions.values()).map(s => ({
              id: s.id,
              status: s.status,
              createdAt: s.createdAt,
              messageCount: s.messages.length,
            }))

            const text = chatList.length === 0 
              ? '📭 暂无聊天会话'
              : `📋 聊天会话列表 (${chatList.length}):\n\n` +
                chatList.map((c, i) => 
                  `${i+1}. ${c.id}\n   状态: ${c.status}\n   消息: ${c.messageCount} 条\n   创建: ${c.createdAt}`
                ).join('\n\n')

            return { content: [{ type: 'text', text }] }
          }

          case 'monitor_chat': {
            const { message, timeout_seconds = 60 } = args as { message: string; timeout_seconds?: number }
            
            // 1. 创建新聊天
            const chatId = await this.createNewChatInternal()
            
            // 2. 发送消息
            await this.sendMessageInternal(chatId, message)
            
            // 3. 等待并收集响应
            const startTime = Date.now()
            let lastCount = 0
            let noChangeCount = 0
            
            return new Promise((resolve, reject) => {
              const interval = setInterval(async () => {
                try {
                  const newMessages = await this.captureNewMessages(chatId)
                  const session = this.sessions.get(chatId)!
                  
                  // 更新状态
                  const hasAnswerIndicator = await page.evaluate(() => {
                    return document.body.innerText.includes('回答中') || 
                           document.body.innerText.includes('生成中') ||
                           document.body.innerText.includes('Thinking');
                  })
                  
                  if (!hasAnswerIndicator && session.status === 'waiting') {
                    session.status = 'completed'
                    this.saveSessions()
                  }
                  
                  // 检查是否有新消息
                  if (newMessages.length > 0) {
                    noChangeCount = 0
                    // 返回最新消息
                    const latestAgentMessages = session.messages
                      .filter(m => m.type === 'agent')
                      .slice(-3) // 最后3条
                    
                    resolve({
                      content: [{
                        type: 'text',
                        text: `📊 监控更新 - ${chatId}\n` +
                              `状态: ${session.status}\n` +
                              `新消息: ${newMessages.length} 条\n` +
                              `累计响应: ${session.messages.filter(m => m.type === 'agent').length} 条\n\n` +
                              latestAgentMessages.map(m => m.content).join('\n\n---\n\n') +
                              (session.status === 'completed' ? '\n\n✅ 响应完成' : ''),
                      }],
                    })
                    clearInterval(interval)
                    return
                  }
                  
                  noChangeCount++
                  
                  // 超时检查
                  if (Date.now() - startTime > timeout_seconds * 1000) {
                    clearInterval(interval)
                    session.status = 'error'
                    session.error = '监控超时'
                    this.saveSessions()
                    resolve({
                      content: [{
                        type: 'text',
                        text: `⏰ 监控超时\n` +
                              `聊天ID: ${chatId}\n` +
                              `已收集 ${session.messages.filter(m => m.type === 'agent').length} 条消息\n` +
                              `请使用 get_updates 继续检查`,
                      }],
                    })
                  }
                } catch (err: any) {
                  clearInterval(interval)
                  reject(err)
                }
              }, 2000) // 每2秒检查一次
            })
          }

          default:
            return {
              content: [{ type: 'text', text: `❌ 未知工具: ${name}` }],
            }
        }
      } catch (err: any) {
        console.error('工具执行错误:', err)
        return {
          content: [{
            type: 'text',
            text: `❌ 错误: ${err.message || String(err)}`,
          }],
        }
      }
    })
  }

  private async sendMessageInternal(chatId: string, message: string): Promise<void> {
    const session = this.sessions.get(chatId)
    if (!session) {
      throw new Error(`会话 ${chatId} 不存在`)
    }

    if (session.status !== 'ready') {
      throw new Error(`会话状态不正确: ${session.status}`)
    }

    session.status = 'sending'
    this.saveSessions()

    const textarea = await this.findMessageInput()
    if (!textarea) {
      throw new Error('未找到输入框')
    }

    await textarea.click({ clickCount: 3 })
    await this.page.keyboard.press('Backspace')
    await textarea.type(message, { delay: 30 })

    const sendBtn = await this.findSendButton()
    if (sendBtn) {
      await sendBtn.click()
    } else {
      await this.page.keyboard.press('Enter')
    }

    session.messages.push({
      timestamp: new Date().toISOString(),
      content: message,
      type: 'user',
    })
    session.status = 'waiting'
    session.lastChecked = new Date().toISOString()
    this.saveSessions()
  }

  async run(): Promise<void> {
    const transport = new StdioServerTransport()
    await this.server.connect(transport)

    console.error('🚀 ctz168-glmmcp-monitor v1.0.0 started')
    console.error('Config dir:', CONFIG_DIR)
  }
}

const server = new ChatGLMMonitor()
server.run().catch((err) => {
  console.error('Server error:', err)
  process.exit(1)
})
