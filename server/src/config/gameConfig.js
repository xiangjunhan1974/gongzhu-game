/**
 * 游戏配置管理
 * 配置保存在 config/game-settings.json 文件中
 */
const fs = require('fs');
const path = require('path');

const CONFIG_FILE = path.join(__dirname, 'config', 'game-settings.json');

// 默认配置
const DEFAULT_CONFIG = {
  // 心跳相关
  heartbeat: {
    timeout: 300000,      // 心跳超时时间（毫秒），默认 300 秒
    interval: 30000,      // 心跳检查间隔（毫秒），默认 30 秒
    clientInterval: 30000 // 客户端发送心跳间隔（毫秒），默认 30 秒
  },
  
  // 游戏相关
  game: {
    maxPlayers: 4,         // 最大玩家数
    minPlayers: 2,        // 开始游戏最小玩家数
    maxSpectators: 50,    // 最大旁观者数
    aiThinkingDelay: 1000 // AI 思考延迟（毫秒）
  },
  
  // 语音相关
  voice: {
    enabled: true,        // 是否启用语音
    maxParticipants: 4     // 最大语音参与者数
  },
  
  // 房间相关
  room: {
    maxRooms: 100,        // 最大房间数
    defaultAllowSpectator: true, // 默认允许旁观
    passwordRequired: false, // 默认是否需要密码
    // 房主心跳相关
    hostHeartbeat: {
      enabled: true,        // 是否启用房主心跳检测
      timeout: 300000,      // 房主心跳超时时间（毫秒），默认 300 秒
      interval: 30000,      // 检查间隔（毫秒），默认 30 秒
      clientInterval: 30000 // 客户端发送间隔（毫秒），默认 30 秒
    }
  }
};

// 内存中的配置
let currentConfig = { ...DEFAULT_CONFIG };

// 确保配置目录存在
function ensureConfigDir() {
  const configDir = path.dirname(CONFIG_FILE);
  if (!fs.existsSync(configDir)) {
    fs.mkdirSync(configDir, { recursive: true });
  }
}

// 加载配置
function loadConfig() {
  try {
    ensureConfigDir();
    if (fs.existsSync(CONFIG_FILE)) {
      const data = fs.readFileSync(CONFIG_FILE, 'utf-8');
      const savedConfig = JSON.parse(data);
      // 合并配置，保留默认值
      currentConfig = deepMerge(DEFAULT_CONFIG, savedConfig);
      console.log('[Config] 配置已加载:', CONFIG_FILE);
    } else {
      // 首次使用，保存默认配置
      saveConfig(DEFAULT_CONFIG);
      console.log('[Config] 已创建默认配置文件:', CONFIG_FILE);
    }
  } catch (error) {
    console.error('[Config] 加载配置失败:', error);
    currentConfig = { ...DEFAULT_CONFIG };
  }
  return currentConfig;
}

// 保存配置
function saveConfig(config) {
  try {
    ensureConfigDir();
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf-8');
    currentConfig = config;
    console.log('[Config] 配置已保存');
    return true;
  } catch (error) {
    console.error('[Config] 保存配置失败:', error);
    return false;
  }
}

// 获取配置
function getConfig() {
  return currentConfig;
}

// 获取特定配置项
function get(key) {
  const keys = key.split('.');
  let value = currentConfig;
  for (const k of keys) {
    if (value && typeof value === 'object' && k in value) {
      value = value[k];
    } else {
      return undefined;
    }
  }
  return value;
}

// 设置特定配置项
function set(key, value) {
  const keys = key.split('.');
  let obj = currentConfig;
  
  for (let i = 0; i < keys.length - 1; i++) {
    const k = keys[i];
    if (!(k in obj) || typeof obj[k] !== 'object') {
      obj[k] = {};
    }
    obj = obj[k];
  }
  
  obj[keys[keys.length - 1]] = value;
  return saveConfig(currentConfig);
}

// 深度合并对象
function deepMerge(target, source) {
  const result = { ...target };
  for (const key in source) {
    if (source[key] instanceof Object && key in target) {
      result[key] = deepMerge(target[key], source[key]);
    } else {
      result[key] = source[key];
    }
  }
  return result;
}

// 重置为默认配置
function resetConfig() {
  currentConfig = { ...DEFAULT_CONFIG };
  return saveConfig(DEFAULT_CONFIG);
}

// 初始化
loadConfig();

module.exports = {
  getConfig,
  get,
  set,
  saveConfig,
  resetConfig,
  DEFAULT_CONFIG
};
