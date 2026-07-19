const express = require('express');
const { get, all, run } = require('../models/db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// 获取用户列表（用于排行榜）
router.get('/ranking', async (req, res) => {
  try {
    const { type = 'total', limit = 100 } = req.query;
    
    let orderBy = 'score DESC';
    if (type === 'wins') {
      orderBy = 'wins DESC';
    } else if (type === 'winRate') {
      orderBy = 'CAST(wins AS FLOAT) / NULLIF(games_played, 0) DESC';
    }

    const users = await all(
      `SELECT id, username, nickname, avatar, score, wins, losses, games_played,
        CASE 
          WHEN games_played > 0 THEN ROUND(CAST(wins AS FLOAT) / games_played * 100, 1)
          ELSE 0 
        END as win_rate
       FROM users 
       WHERE games_played > 0
       ORDER BY ${orderBy}
       LIMIT ?`,
      [parseInt(limit)]
    );

    // 添加排名
    const rankedUsers = users.map((user, index) => ({
      rank: index + 1,
      ...user
    }));

    res.json({
      success: true,
      data: {
        type,
        users: rankedUsers
      }
    });
  } catch (error) {
    console.error('获取排行榜错误:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

// 获取指定用户信息
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const user = await get(
      `SELECT id, username, nickname, avatar, score, wins, losses, games_played,
        CASE 
          WHEN games_played > 0 THEN ROUND(CAST(wins AS FLOAT) / games_played * 100, 1)
          ELSE 0 
        END as win_rate
       FROM users WHERE id = ?`,
      [id]
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }

    res.json({
      success: true,
      data: { user }
    });
  } catch (error) {
    console.error('获取用户信息错误:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

// 更新用户信息
router.put('/profile', authMiddleware, async (req, res) => {
  try {
    const { nickname, avatar } = req.body;
    const userId = req.user.id;

    const updates = [];
    const params = [];

    if (nickname !== undefined) {
      updates.push('nickname = ?');
      params.push(nickname);
    }

    if (avatar !== undefined) {
      updates.push('avatar = ?');
      params.push(avatar);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: '没有要更新的字段'
      });
    }

    params.push(userId);

    await run(
      `UPDATE users SET ${updates.join(', ')} WHERE id = ?`,
      params
    );

    const user = await get(
      'SELECT id, username, nickname, avatar, score, wins, losses, games_played FROM users WHERE id = ?',
      [userId]
    );

    res.json({
      success: true,
      message: '更新成功',
      data: { user }
    });
  } catch (error) {
    console.error('更新用户信息错误:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

// 获取用户游戏历史
router.get('/:id/history', async (req, res) => {
  try {
    const { id } = req.params;
    const { page = 1, limit = 20 } = req.query;

    const offset = (parseInt(page) - 1) * parseInt(limit);

    const games = await all(
      `SELECT gr.* FROM game_records gr
       WHERE gr.players LIKE ?
       ORDER BY gr.created_at DESC
       LIMIT ? OFFSET ?`,
      [`%"id":${id}%`, parseInt(limit), offset]
    );

    const total = await get(
      `SELECT COUNT(*) as count FROM game_records WHERE players LIKE ?`,
      [`%"id":${id}%`]
    );

    res.json({
      success: true,
      data: {
        games: games.map(g => ({
          ...g,
          players: JSON.parse(g.players),
          result: JSON.parse(g.result),
          scores: JSON.parse(g.scores)
        })),
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: total.count
        }
      }
    });
  } catch (error) {
    console.error('获取游戏历史错误:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

module.exports = router;
