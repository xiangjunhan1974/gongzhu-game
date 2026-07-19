const express = require('express');
const http = require('http');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const { initDatabase } = require('./models/db');
const { initSocketIO } = require('./socket');
const gameConfig = require('./config/gameConfig');

// 路由
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');
const roomRoutes = require('./routes/room');
const adminRoutes = require('./routes/admin');

const app = express();
const server = http.createServer(app);

// 中间件
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 静态文件
app.use('/static', express.static(path.join(__dirname, '../public')));

// API路由
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/admin', adminRoutes);

// 公开配置（客户端需要）
app.get('/api/config', (req, res) => {
  const heartbeat = gameConfig.get('heartbeat') || {};
  res.json({
    success: true,
    data: {
      heartbeat: {
        timeout: heartbeat.timeout || 300000,
        clientInterval: heartbeat.clientInterval || 30000
      }
    }
  });
});

// 健康检查
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 初始化Socket.IO
const io = initSocketIO(server);
app.set('io', io);

// 错误处理
app.use((err, req, res, next) => {
  console.error('服务器错误:', err);
  res.status(500).json({
    success: false,
    message: '服务器内部错误'
  });
});

// 初始化数据库并启动服务器
const PORT = process.env.PORT || 3000;

initDatabase();

server.listen(PORT, () => {
  console.log(`🎮 哲别拱猪游戏服务器运行在端口 ${PORT}`);
  console.log(`📡 API地址: http://localhost:${PORT}/api`);
  console.log(`💻 Socket.IO 已启用`);
});

module.exports = { app, server };
