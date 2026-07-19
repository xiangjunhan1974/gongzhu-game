# 哲别拱猪游戏

一款面向熟人社交场景的四人拱猪纸牌游戏Web版，支持浏览器直接游玩。

## 功能特性

- 🎮 **四人联机对战**：支持创建房间、加入房间，与好友实时对战
- 🤖 **AI陪玩**：支持1-3名AI填充空位，三种难度可选（新手/普通/高手）
- 🏆 **积分排行榜**：实时更新的好友榜和总榜
- 📊 **牌局回放**：记录完整牌局，支持复盘学习
- 🔐 **管理员后台**：数据统计、玩家管理、牌局管理

## 技术栈

### 后端
- Node.js + Express
- Socket.IO（实时通信）
- SQLite（数据库）
- JWT（认证）

### 游戏客户端
- Vue 3 + TypeScript
- TailwindCSS
- Socket.IO Client
- Pinia（状态管理）

### 管理后台
- Vue 3 + TypeScript
- Element Plus
- ECharts（图表）

## 项目结构

```
gongzhu-game/
├── server/                 # 后端服务
│   ├── src/
│   │   ├── routes/         # REST API路由
│   │   ├── models/         # 数据模型
│   │   ├── game/           # 游戏核心逻辑
│   │   │   ├── Card.js         # 牌的定义
│   │   │   ├── GameEngine.js   # 游戏规则引擎
│   │   │   ├── AIPlayer.js     # AI出牌逻辑
│   │   │   └── GameRoom.js     # 房间管理
│   │   ├── socket/         # WebSocket事件
│   │   └── middleware/     # 中间件
│   └── package.json
├── client/                 # 游戏客户端
│   ├── src/
│   │   ├── views/          # 页面
│   │   ├── components/     # 组件
│   │   ├── stores/         # Pinia状态
│   │   └── socket/         # Socket封装
│   └── package.json
└── admin/                  # 管理后台
    ├── src/
    │   └── views/          # 管理页面
    └── package.json
```

## 快速开始

### 1. 安装依赖

```bash
# 后端
cd server
npm install

# 游戏客户端
cd client
npm install

# 管理后台
cd admin
npm install
```

### 2. 启动服务

```bash
# 启动后端（端口3000）
cd server
npm start

# 启动游戏客户端（端口5173）
cd client
npm run dev

# 启动管理后台（端口5174）
cd admin
npm run dev
```

### 3. 访问

- 游戏客户端：http://localhost:5173
- 管理后台：http://localhost:5174

## 游戏规则

### 基本规则
- 使用一副扑克牌，去掉大小王，共52张
- 四人游戏，每人发13张牌
- 座位1和座位3为A队，座位2和座位4为B队

### 得分规则
| 牌型 | 分值 | 说明 |
|------|------|------|
| 猪（♠Q） | -100 | 获得则本队记负分 |
| 羊（♦J） | +100 | 获得则本队记正分 |
| 变压器（♣10） | 翻倍 | 本队所有得分翻倍 |
| 红桃 | -10/张 | 全收13张则-260分（翻倍惩罚） |

### 特殊规则
- **亮牌**：发牌后可选择亮猪/羊/变压器，亮后对应得分翻倍
- **变压器加倍**：获得梅花10的队伍，最终总分翻倍

## 管理员账号

首次使用需要创建管理员账号，可通过以下方式：

1. 直接在数据库中插入管理员记录
2. 使用API创建（需要超级管理员权限）

默认超级管理员：
- 用户名：admin
- 密码：admin123

## 部署说明

### 生产环境部署

1. 构建前端
```bash
cd client
npm run build

cd admin
npm run build
```

2. 配置环境变量
```bash
# server/.env
PORT=3000
JWT_SECRET=your-secret-key
NODE_ENV=production
```

3. 使用PM2启动
```bash
cd server
pm2 start src/app.js --name gongzhu-server
```

## 开发计划

- [x] 核心游戏逻辑
- [x] AI陪玩系统
- [x] 房间管理
- [x] 排行榜
- [x] 管理后台
- [ ] 牌局回放（详细版）
- [ ] 微信登录
- [ ] 语音通话

## License

MIT
