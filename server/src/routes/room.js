const express = require('express');
const { authMiddleware } = require('../middleware/auth');
const roomManager = require('../socket').roomManager;

const router = express.Router();

// 获取房间列表
router.get('/list', (req, res) => {
  try {
    const rooms = roomManager.getRoomList();
    res.json({
      success: true,
      data: { rooms }
    });
  } catch (error) {
    console.error('获取房间列表错误:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

// 获取房间信息
router.get('/:roomId', (req, res) => {
  try {
    const { roomId } = req.params;
    const room = roomManager.getRoom(roomId);
    
    if (!room) {
      return res.status(404).json({
        success: false,
        message: '房间不存在'
      });
    }

    res.json({
      success: true,
      data: { room: room.getInfo() }
    });
  } catch (error) {
    console.error('获取房间信息错误:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

// 获取房间游戏状态
router.get('/:roomId/game', authMiddleware, (req, res) => {
  try {
    const { roomId } = req.params;
    const room = roomManager.getRoom(roomId);
    
    if (!room) {
      return res.status(404).json({
        success: false,
        message: '房间不存在'
      });
    }

    const gameState = room.getGameState();
    console.log('[GET /api/rooms/:roomId/game] players:', gameState.players.map((p, i) => p ? `${i}:${p.nickname}` : `${i}:null`).join(', '));
    
    // 只返回当前用户的手牌
    const playerHand = room.getPlayerHand(req.user.id);

    res.json({
      success: true,
      data: { 
        gameState,
        myHand: playerHand
      }
    });
  } catch (error) {
    console.error('获取游戏状态错误:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

// 退房
router.delete('/:roomId', authMiddleware, (req, res) => {
  try {
    const { roomId } = req.params;
    const room = roomManager.getRoom(roomId);
    
    if (!room) {
      return res.status(404).json({
        success: false,
        message: '房间不存在'
      });
    }

    const result = room.destroyRoom(req.user.id);
    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: result.reason
      });
    }

    // 删除房间
    roomManager.removeRoom(roomId);
    console.log(`[DELETE /api/rooms/:roomId] 房间 ${roomId} 已被房主 ${req.user.id} 退房`);

    res.json({
      success: true,
      message: '退房成功'
    });
  } catch (error) {
    console.error('退房错误:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

// 获取回放数据
router.get('/:roomId/replay', (req, res) => {
  try {
    const { roomId } = req.params;
    const room = roomManager.getRoom(roomId);
    
    if (!room) {
      return res.status(404).json({
        success: false,
        message: '房间不存在'
      });
    }

    if (room.status !== 'ended') {
      return res.status(400).json({
        success: false,
        message: '游戏尚未结束，无法查看回放'
      });
    }

    const replayData = room.getReplayData();

    res.json({
      success: true,
      data: { replay: replayData }
    });
  } catch (error) {
    console.error('获取回放数据错误:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

module.exports = router;
