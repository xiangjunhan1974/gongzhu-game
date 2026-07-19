const express = require('express');
const bcrypt = require('bcryptjs');
const { get, all, run } = require('../models/db');
const { authMiddleware, adminMiddleware, generateToken } = require('../middleware/auth');
const roomManager = require('../socket').roomManager;
const gameConfig = require('../config/gameConfig');

const router = express.Router();

// 管理员登录
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: '用户名和密码不能为空'
      });
    }

    const admin = await get(
      'SELECT id, username, password, role, permissions FROM admins WHERE username = ?',
      [username]
    );

    if (!admin) {
      return res.status(401).json({
        success: false,
        message: '用户名或密码错误'
      });
    }

    const isValid = await bcrypt.compare(password, admin.password);
    if (!isValid) {
      return res.status(401).json({
        success: false,
        message: '用户名或密码错误'
      });
    }

    const token = generateToken({
      id: admin.id,
      username: admin.username,
      isAdmin: true,
      role: admin.role
    });

    res.json({
      success: true,
      message: '登录成功',
      data: {
        token,
        admin: {
          id: admin.id,
          username: admin.username,
          role: admin.role,
          permissions: admin.permissions ? JSON.parse(admin.permissions) : []
        }
      }
    });
  } catch (error) {
    console.error('管理员登录错误:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

// 获取仪表盘数据
router.get('/dashboard', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    // 统计数据
    const totalUsers = await get('SELECT COUNT(*) as count FROM users');
    const totalGames = await get('SELECT COUNT(*) as count FROM game_records');
    const onlineUsers = roomManager.getRoomList().reduce((sum, r) => sum + r.playerCount, 0);
    
    // 今日数据
    const todayGames = await get(
      "SELECT COUNT(*) as count FROM game_records WHERE DATE(created_at) = DATE('now')"
    );

    // 最近7天游戏趋势
    const weeklyTrend = await all(`
      SELECT DATE(created_at) as date, COUNT(*) as count
      FROM game_records
      WHERE created_at >= DATE('now', '-7 days')
      GROUP BY DATE(created_at)
      ORDER BY date
    `);

    res.json({
      success: true,
      data: {
        stats: {
          totalUsers: totalUsers.count,
          totalGames: totalGames.count,
          onlineUsers,
          todayGames: todayGames.count
        },
        weeklyTrend
      }
    });
  } catch (error) {
    console.error('获取仪表盘数据错误:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

// 获取玩家列表
router.get('/users', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { page = 1, limit = 20, search = '' } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let whereClause = '';
    let params = [];

    if (search) {
      whereClause = 'WHERE username LIKE ? OR nickname LIKE ?';
      params = [`%${search}%`, `%${search}%`];
    }

    const users = await all(
      `SELECT id, username, nickname, score, wins, losses, games_played, 
        created_at, last_login
       FROM users ${whereClause}
       ORDER BY id DESC
       LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), offset]
    );

    const total = await get(
      `SELECT COUNT(*) as count FROM users ${whereClause}`,
      params
    );

    res.json({
      success: true,
      data: {
        users,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: total.count
        }
      }
    });
  } catch (error) {
    console.error('获取玩家列表错误:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

// 获取牌局列表
router.get('/games', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { page = 1, limit = 20, startDate, endDate } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let whereClause = '';
    let params = [];

    if (startDate && endDate) {
      whereClause = 'WHERE created_at BETWEEN ? AND ?';
      params = [startDate, endDate];
    }

    const games = await all(
      `SELECT id, room_id, players, result, created_at
       FROM game_records ${whereClause}
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), offset]
    );

    const total = await get(
      `SELECT COUNT(*) as count FROM game_records ${whereClause}`,
      params
    );

    res.json({
      success: true,
      data: {
        games: games.map(g => ({
          ...g,
          players: JSON.parse(g.players),
          result: JSON.parse(g.result)
        })),
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: total.count
        }
      }
    });
  } catch (error) {
    console.error('获取牌局列表错误:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

// 获取管理员列表
router.get('/admins', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const admins = await all(
      'SELECT id, username, role, created_at FROM admins ORDER BY id'
    );

    res.json({
      success: true,
      data: { admins }
    });
  } catch (error) {
    console.error('获取管理员列表错误:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

// 创建管理员（仅超级管理员）
router.post('/admins', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { username, password, role = 'normal', permissions = [] } = req.body;

    // 检查是否为超级管理员
    const currentAdmin = await get('SELECT role FROM admins WHERE id = ?', [req.user.id]);
    if (currentAdmin.role !== 'super') {
      return res.status(403).json({
        success: false,
        message: '只有超级管理员可以创建管理员'
      });
    }

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: '用户名和密码不能为空'
      });
    }

    const existing = await get('SELECT id FROM admins WHERE username = ?', [username]);
    if (existing) {
      return res.status(409).json({
        success: false,
        message: '用户名已存在'
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await run(
      'INSERT INTO admins (username, password, role, permissions) VALUES (?, ?, ?, ?)',
      [username, hashedPassword, role, JSON.stringify(permissions)]
    );

    res.json({
      success: true,
      message: '管理员创建成功'
    });
  } catch (error) {
    console.error('创建管理员错误:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

// 删除管理员
router.delete('/admins/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    // 检查是否为超级管理员
    const currentAdmin = await get('SELECT role FROM admins WHERE id = ?', [req.user.id]);
    if (currentAdmin.role !== 'super') {
      return res.status(403).json({
        success: false,
        message: '只有超级管理员可以删除管理员'
      });
    }

    // 不能删除自己
    if (parseInt(id) === req.user.id) {
      return res.status(400).json({
        success: false,
        message: '不能删除自己'
      });
    }

    await run('DELETE FROM admins WHERE id = ?', [id]);

    res.json({
      success: true,
      message: '管理员删除成功'
    });
  } catch (error) {
    console.error('删除管理员错误:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

// ===== 游戏配置管理 =====

// 获取游戏配置
router.get('/config', authMiddleware, adminMiddleware, (req, res) => {
  try {
    const config = gameConfig.getConfig();
    res.json({
      success: true,
      data: config
    });
  } catch (error) {
    console.error('获取配置错误:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

// 更新游戏配置
router.put('/config', authMiddleware, adminMiddleware, (req, res) => {
  try {
    const { key, value } = req.body;
    
    if (!key) {
      return res.status(400).json({
        success: false,
        message: '配置键不能为空'
      });
    }
    
    const success = gameConfig.set(key, value);
    
    if (success) {
      console.log(`[Admin] 配置更新: ${key} = ${JSON.stringify(value)}`);
      res.json({
        success: true,
        message: '配置更新成功',
        data: {
          key,
          value,
          newConfig: gameConfig.getConfig()
        }
      });
    } else {
      res.status(500).json({
        success: false,
        message: '配置保存失败'
      });
    }
  } catch (error) {
    console.error('更新配置错误:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

// 重置配置为默认值
router.post('/config/reset', authMiddleware, adminMiddleware, (req, res) => {
  try {
    gameConfig.resetConfig();
    console.log('[Admin] 配置已重置为默认值');
    res.json({
      success: true,
      message: '配置已重置为默认值',
      data: gameConfig.getConfig()
    });
  } catch (error) {
    console.error('重置配置错误:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

module.exports = router;
