/**
 * 语音控制服务 - Phase 1
 * 使用 Web Speech API 实现语音控制出牌
 */

export interface VoiceCommand {
  text: string;        // 原始识别文本
  card?: {             // 解析出的牌（如果有）
    suit: 'HEART' | 'SPADE' | 'CLUB' | 'DIAMOND';
    rank: number;
  };
  isValid: boolean;    // 是否有效命令
  message: string;     // 状态/错误消息
}

// 花色映射（支持多种说法）
const SUIT_PATTERNS: Record<string, string> = {
  'HEART': ['红桃', '洪桃', '红逃', '宏桃', '红挑', '红', '♥', '红心'],
  'SPADE': ['黑桃', '黑逃', '黑挑', '黑', '♠', '黑心'],
  'CLUB': ['梅花', '木花', '没花', '梅', '♣', '草花'],
  'DIAMOND': ['方块', '方片', '方', '♦', '砖头', '钻石']
};

// 数字映射（支持多种说法）
const RANK_PATTERNS: Record<number, string[]> = {
  3: ['三', '3', '撒'],
  4: ['四', '4', '死', '似'],
  5: ['五', '5', '舞'],
  6: ['六', '6', '溜', '留'],
  7: ['七', '7', '齐'],
  8: ['八', '8', '吧'],
  9: ['九', '9', '久'],
  10: ['十', 'T', '拾', '石'],
  11: ['J', 'j', '勾', '狗', '杰'],
  12: ['Q', 'q', '圈', 'Queen'],
  13: ['K', 'k', '开', 'King'],
  14: ['A', 'a', '尖', '爱']
};

export class VoiceControlService {
  private recognition: any = null;
  private isListening = false;
  private onResultCallback: ((cmd: VoiceCommand) => void) | null = null;
  private onStatusChangeCallback: ((status: string) => void) | null = null;
  private isNetworkAvailable: boolean | null = null;  // 缓存网络可用性检测结果

  constructor() {
    this.initRecognition();
  }

  /**
   * 检查浏览器是否支持语音识别
   */
  isSupported(): boolean {
    return !!(window.SpeechRecognition || (window as any).webkitSpeechRecognition);
  }

  /**
   * 检测语音识别是否可用（浏览器支持 + 网络可达）
   * 返回 Promise<boolean>
   */
  async checkAvailability(): Promise<boolean> {
    // 如果已检测过，直接返回缓存结果
    if (this.isNetworkAvailable !== null) {
      return this.isNetworkAvailable;
    }

    // 检查浏览器支持
    if (!this.isSupported()) {
      this.isNetworkAvailable = false;
      return false;
    }

    // 尝试发起一次短时识别测试网络连通性
    return new Promise((resolve) => {
      const SpeechRecognition = window.SpeechRecognition || (window as any).webkitSpeechRecognition;
      const testRecognition = new SpeechRecognition();
      
      testRecognition.lang = 'zh-CN';
      testRecognition.continuous = false;
      testRecognition.interimResults = false;
      testRecognition.timeout = 3000;  // 3秒超时

      const timeoutId = setTimeout(() => {
        console.log('[VoiceControl] 网络检测超时，语音功能不可用');
        this.isNetworkAvailable = false;
        resolve(false);
      }, 3000);

      testRecognition.onerror = (event: any) => {
        clearTimeout(timeoutId);
        console.log('[VoiceControl] 网络检测失败:', event.error);
        this.isNetworkAvailable = false;
        resolve(false);
      };

      testRecognition.onend = () => {
        clearTimeout(timeoutId);
        // 正常结束也算可用
        console.log('[VoiceControl] 网络检测成功，语音功能可用');
        this.isNetworkAvailable = true;
        resolve(true);
      };

      try {
        testRecognition.start();
      } catch (e) {
        clearTimeout(timeoutId);
        console.log('[VoiceControl] 网络检测异常:', e);
        this.isNetworkAvailable = false;
        resolve(false);
      }
    });
  }

  /**
   * 重置网络可用性缓存（需要重新检测时调用）
   */
  resetNetworkCheck() {
    this.isNetworkAvailable = null;
  }

  /**
   * 初始化语音识别
   */
  private initRecognition() {
    const SpeechRecognition = window.SpeechRecognition || (window as any).webkitSpeechRecognition;
    
    if (!SpeechRecognition) {
      console.warn('[VoiceControl] 当前浏览器不支持语音识别');
      return;
    }

    this.recognition = new SpeechRecognition();
    this.recognition.continuous = false;        // 单次识别
    this.recognition.interimResults = false;    // 只返回最终结果
    this.recognition.lang = 'zh-CN';            // 中文
    this.recognition.maxAlternatives = 3;        // 最多返回3个候选

    this.recognition.onresult = (event: any) => {
      const results = event.results[0];
      console.log('[VoiceControl] 识别结果:', results);
      
      // 尝试解析每个候选
      for (const alt of results) {
        const cmd = this.parseCommand(alt.transcript);
        if (cmd.isValid) {
          this.onResultCallback?.(cmd);
          return;
        }
      }
      
      // 所有候选都解析失败
      this.onResultCallback?.({
        text: results[0]?.transcript || '',
        isValid: false,
        message: '无法识别，请说如：出红桃六'
      });
    };

    this.recognition.onerror = (event: any) => {
      console.error('[VoiceControl] 识别错误:', event.error);
      this.isListening = false;
      this.onStatusChangeCallback?.('error');
      
      if (event.error === 'no-speech') {
        this.onResultCallback?.({
          text: '',
          isValid: false,
          message: '没有检测到语音，请重试'
        });
      } else if (event.error === 'not-allowed') {
        this.onResultCallback?.({
          text: '',
          isValid: false,
          message: '请允许麦克风权限'
        });
      }
    };

    this.recognition.onend = () => {
      this.isListening = false;
      this.onStatusChangeCallback?.('idle');
    };
  }

  /**
   * 开始监听
   */
  start(onResult: (cmd: VoiceCommand) => void, onStatusChange?: (status: string) => void) {
    if (!this.recognition) {
      onResult({
        text: '',
        isValid: false,
        message: '当前浏览器不支持语音识别'
      });
      return;
    }

    // 如果已经在监听，先停止
    if (this.isListening) {
      this.recognition.abort();  // 使用 abort 而不是 stop，避免状态冲突
    }

    this.onResultCallback = onResult;
    this.onStatusChangeCallback = onStatusChange || null;
    this.isListening = true;
    
    try {
      this.recognition.start();
      this.onStatusChangeCallback?.('listening');
      console.log('[VoiceControl] 开始监听...');
    } catch (e) {
      console.error('[VoiceControl] 启动失败:', e);
      this.isListening = false;
      onResult({
        text: '',
        isValid: false,
        message: '启动语音识别失败'
      });
    }
  }

  /**
   * 停止监听
   */
  stop() {
    if (this.recognition && this.isListening) {
      this.recognition.stop();
    }
    this.isListening = false;
    this.onStatusChangeCallback?.('idle');
  }

  /**
   * 解析命令
   */
  parseCommand(text: string): VoiceCommand {
    const trimmed = text.trim().replace(/[出牌]/g, ''); // 去掉"出"、"牌"等前缀
    
    // 解析花色
    let suit: string | null = null;
    for (const [suitName, patterns] of Object.entries(SUIT_PATTERNS)) {
      for (const pattern of patterns) {
        if (trimmed.includes(pattern)) {
          suit = suitName;
          break;
        }
      }
      if (suit) break;
    }

    if (!suit) {
      return {
        text,
        isValid: false,
        message: '没有听清热桃/黑桃等花色'
      };
    }

    // 解析数字
    let rank: number | null = null;
    for (const [rankNum, patterns] of Object.entries(RANK_PATTERNS)) {
      for (const pattern of patterns) {
        if (trimmed.includes(pattern)) {
          rank = parseInt(rankNum);
          break;
        }
      }
      if (rank !== null) break;
    }

    if (rank === null) {
      return {
        text,
        isValid: false,
        message: '没有听清数字，请说如：红桃六'
      };
    }

    return {
      text,
      card: {
        suit: suit as any,
        rank
      },
      isValid: true,
      message: `识别：${this.getSuitName(suit)}${this.getRankName(rank)}`
    };
  }

  /**
   * 获取花色中文名
   */
  private getSuitName(suit: string): string {
    const names: Record<string, string> = {
      'HEART': '红桃',
      'SPADE': '黑桃',
      'CLUB': '梅花',
      'DIAMOND': '方块'
    };
    return names[suit] || suit;
  }

  /**
   * 获取牌面中文名
   */
  private getRankName(rank: number): string {
    if (rank <= 10) return String(rank);
    const names: Record<number, string> = {
      11: 'J',
      12: 'Q',
      13: 'K',
      14: 'A'
    };
    return names[rank] || String(rank);
  }

  /**
   * 检查玩家手牌中是否存在指定的牌
   */
  static findCardInHand(hand: any[], suit: string, rank: number): any | null {
    // rank 可能是数字或字符串，需要转换为字符串比较
    return hand.find(c => c.suit === suit && String(c.rank) === String(rank)) || null;
  }
}

// 导出单例
export const voiceControl = new VoiceControlService();
