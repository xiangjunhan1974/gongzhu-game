const { Server } = require('socket.io');
const { RoomManager } = require('../game/GameRoom');
const { AI_LEVELS, AI_CHARACTERS } = require('../game/AIPlayer');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../middleware/auth');
const { get: getConfig } = require('../config/gameConfig');

// 创建全局房间管理器
const roomManager = new RoomManager();

// 在线用户映射 socketId -> { userId, roomId, lastHeartbeat }
const onlineUsers = new Map();

// 从配置获取心跳设置
const getHeartbeatConfig = () => {
  const heartbeat = getConfig('heartbeat') || {};
  return {
    timeout: heartbeat.timeout || 300000,           // 默认 300 秒
    interval: heartbeat.interval || 30000,          // 默认 30 秒
    clientInterval: heartbeat.clientInterval || 30000 // 客户端心跳间隔
  };
};

// io 实例（供 GameRoom.js 使用）
let io = null;

function initSocketIO(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST']
    }
  });

  // 认证中间件
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    
    if (!token) {
      return next(new Error('未提供认证令牌'));
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      socket.userId = decoded.id;
      socket.username = decoded.username;
      next();
    } catch (error) {
      next(new Error('令牌无效'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`用户连接: ${socket.username} (${socket.id})`);
    
    onlineUsers.set(socket.id, {
      userId: socket.userId,
      username: socket.username,
      socketId: socket.id,
      roomId: null,
      isSpectator: false,
      lastHeartbeat: Date.now()
    });

    // ===== 房间相关事件 =====

    // 创建房间
    socket.on('room:create', (data, callback) => {
      try {
        const { password, gameMode, allowSpectator } = data;
        
        // 创建临时玩家对象
        const player = {
          id: socket.userId,
          username: socket.username,
          nickname: socket.username,
          socketId: socket.id
        };

        const room = roomManager.createRoom(player, { password, gameMode, allowSpectator });
        
        socket.join(room.id);
        onlineUsers.get(socket.id).roomId = room.id;

        callback({
          success: true,
          data: {
            room: room.getInfo()
          }
        });

        // 广播房间列表更新
        io.emit('room:list:update', roomManager.getRoomList());
      } catch (error) {
        console.error('创建房间错误:', error);
        callback({ success: false, message: error.message });
      }
    });

    // 加入房间
    socket.on('room:join', (data, callback) => {
      try {
        const { roomId, password } = data;
        
        const room = roomManager.getRoom(roomId);
        if (!room) {
          return callback({ success: false, message: '房间不存在' });
        }

        console.log(`[room:join] user: ${socket.username}, roomId: ${roomId}, room.status: ${room.status}`);
        console.log(`[room:join] room.seats before:`, room.seats.map((p, i) => p ? `${i}:${p.nickname}` : `${i}:null`).join(', '));
        console.log(`[room:join] room.gameEngine.players before:`, room.gameEngine.players.map((p, i) => p ? `${i}:${p.nickname}` : `${i}:null`).join(', '));

        // 检查密码
        // 房主免密加入自己的房间（刷新页面后重新连接）
        const isHostJoining = room.hostId === socket.userId;
        if (room.password && room.password !== password && !isHostJoining) {
          console.log(`[room:join] password mismatch! room.password: ${room.password}, provided: ${password}, isHostJoining: ${isHostJoining}`);
          return callback({ success: false, message: '房间密码错误' });
        }

        // 如果游戏已结束，重置房间状态
        if (room.status === 'ended') {
          console.log(`[room:join] room status is 'ended', calling resetForNewGame`);
          room.resetForNewGame();
        }

        // 检查该用户是否已在房间中（通过 userId 检查）
        if (room.players.has(socket.userId)) {
          // 检查是否是多设备登录（该 socket 已经在房间中）
          const existingPlayer = room.players.get(socket.userId);
          console.log(`[room:join] player ${socket.username} already in room, existing socketId: ${existingPlayer.socketId}, current socketId: ${socket.id}`);
          if (existingPlayer.socketId === socket.id) {
            // 同一个连接，不需要重复加入
            console.log(`[room:join] same socket, returning success`);
            return callback({
              success: true,
              data: {
                room: room.getInfo(),
                mySeat: existingPlayer.seat
              }
            });
          }
          // 不同 socket，说明之前连接断开了，移除旧记录
          console.log(`[room:join] different socket, removing old player`);
          room.removePlayer(socket.userId);
          console.log(`[room:join] 移除旧连接 ${existingPlayer.socketId}，允许新连接 ${socket.id} 加入`);
        }

        // 创建玩家对象
        const player = {
          id: socket.userId,
          username: socket.username,
          nickname: socket.username,
          socketId: socket.id
        };

        const result = room.addPlayer(player);
        if (!result.success) {
          return callback({ success: false, message: result.reason });
        }

        socket.join(roomId);
        onlineUsers.get(socket.id).roomId = roomId;

        // 通知房间内其他玩家
        socket.to(roomId).emit('room:player:join', {
          player: {
            seat: result.seat,
            id: player.id,
            nickname: player.nickname
          }
        });

        callback({
          success: true,
          data: {
            room: room.getInfo(),
            mySeat: result.seat
          }
        });

        // 广播房间列表更新
        io.emit('room:list:update', roomManager.getRoomList());
      } catch (error) {
        console.error('加入房间错误:', error);
        callback({ success: false, message: error.message });
      }
    });

    // 离开房间
    socket.on('room:leave', (data, callback) => {
      try {
        const { roomId } = data;
        const room = roomManager.getRoom(roomId);
        
        if (room) {
          room.removePlayer(socket.userId);
          socket.leave(roomId);
          
          // 通知其他玩家
          socket.to(roomId).emit('room:player:leave', {
            playerId: socket.userId
          });

          // 如果房间空了，删除房间
          if (room.getPlayerCount() === 0) {
            roomManager.removeRoom(roomId);
          }
        }

        onlineUsers.get(socket.id).roomId = null;

        if (callback) callback({ success: true });
        
        // 广播房间列表更新
        io.emit('room:list:update', roomManager.getRoomList());
      } catch (error) {
        console.error('离开房间错误:', error);
        if (callback) callback({ success: false, message: error.message });
      }
    });
    
    // 玩家主动离开座位（游戏中退出，但不删除房间）
    socket.on('room:leave-seat', (data, callback) => {
      try {
        const { roomId } = data;
        const room = roomManager.getRoom(roomId);
        
        if (!room) {
          return callback({ success: false, message: '房间不存在' });
        }
        
        const result = room.leaveSeat(socket.userId);
        if (!result.success) {
          return callback({ success: false, message: result.reason });
        }
        
        console.log(`[room:leave-seat] ${socket.username} 离开座位 ${result.seat}`);
        
        // 通知房间内所有玩家座位变化
        io.to(roomId).emit('room:seat:empty', {
          seat: result.seat,
          nickname: result.nickname,
          seatsStatus: room.getSeatsStatus()
        });
        
        // 广播房间列表更新（显示座位变化）
        io.emit('room:list:update', roomManager.getRoomList());
        
        // 离开语音（如果有）
        room.leaveVoice(socket.userId);
        
        // 将用户标记为旁观者身份
        onlineUsers.get(socket.id).roomId = null;
        onlineUsers.get(socket.id).isSpectator = false;
        
        if (callback) callback({ success: true });
      } catch (error) {
        console.error('离开座位错误:', error);
        if (callback) callback({ success: false, message: error.message });
      }
    });

    // 围观房间
    socket.on('room:watch', (data, callback) => {
      try {
        const { roomId, password, targetSeat } = data;
        const room = roomManager.getRoom(roomId);
        
        if (!room) {
          return callback({ success: false, message: '房间不存在' });
        }

        // 检查是否允许围观
        if (!room.allowSpectator) {
          return callback({ success: false, message: '该房间不允许围观' });
        }

        // 检查密码
        const isHost = room.hostId === socket.userId;
        if (room.password && room.password !== password && !isHost) {
          return callback({ success: false, message: '房间密码错误' });
        }

        // 检查是否已经是玩家
        if (room.players.has(socket.userId)) {
          return callback({ success: false, message: '您已是玩家，无法围观' });
        }
        
        // 额外检查：玩家是否曾经是这个房间的玩家（已离开座位）
        const watchCheck = room.canWatchAsSpectator(socket.userId);
        if (!watchCheck.can) {
          return callback({ success: false, message: watchCheck.reason });
        }

        // 创建围观者对象
        const spectator = {
          id: socket.userId,
          nickname: socket.username,
          socketId: socket.id,
          targetSeat: targetSeat !== undefined ? targetSeat : null  // 围观的目标座位
        };

        const result = room.addSpectator(spectator);
        if (!result.success) {
          return callback({ success: false, message: result.reason });
        }

        socket.join(roomId);
        onlineUsers.get(socket.id).roomId = roomId;
        onlineUsers.get(socket.id).isSpectator = true;

        // 通知房间内所有玩家（有人开始围观）
        io.to(roomId).emit('room:spectator:join', {
          spectator: { id: spectator.id, nickname: spectator.nickname, targetSeat: spectator.targetSeat }
        });

        console.log(`[room:watch] ${socket.username} 开始围观房间 ${roomId}，目标座位: ${spectator.targetSeat}`);

        callback({
          success: true,
          data: {
            room: room.getInfo(),
            gameState: room.getGameState(),
            targetSeat: spectator.targetSeat
          }
        });
      } catch (error) {
        console.error('围观房间错误:', error);
        callback({ success: false, message: error.message });
      }
    });

    // 退出围观
    socket.on('room:leave-watch', (data, callback) => {
      try {
        const { roomId } = data;
        const room = roomManager.getRoom(roomId);
        
        if (room) {
          const removed = room.removeSpectator(socket.userId);
          socket.leave(roomId);
          
          if (removed) {
            // 通知其他玩家
            socket.to(roomId).emit('room:spectator:leave', {
              spectatorId: socket.userId
            });
          }
        }

        onlineUsers.get(socket.id).roomId = null;
        onlineUsers.get(socket.id).isSpectator = false;
        
        if (callback) callback({ success: true });
      } catch (error) {
        console.error('退出围观错误:', error);
        if (callback) callback({ success: false, message: error.message });
      }
    });

    // 添加AI
    socket.on('room:add-ai', (data, callback) => {
      try {
        const { roomId, level = AI_LEVELS.NORMAL, character } = data;
        const room = roomManager.getRoom(roomId);
        
        if (!room) {
          return callback({ success: false, message: '房间不存在' });
        }

        // 检查是否是房主
        if (room.hostId !== socket.userId) {
          return callback({ success: false, message: '只有房主可以添加AI' });
        }

        const result = room.addAI(level, character);
        
        if (result.success) {
          // 通知房间内所有玩家
          io.to(roomId).emit('room:player:join', {
            player: {
              seat: result.seat,
              id: result.ai.id,
              nickname: result.ai.nickname,
              isAI: true,
              aiLevel: level,
              character: result.ai.character,
              emoji: AI_CHARACTERS[result.ai.character]?.emoji || '🤖',
              avatar: result.ai.avatar
            }
          });

          callback({ success: true, data: { ai: result.ai } });
        } else {
          callback({ success: false, message: result.reason });
        }
      } catch (error) {
        console.error('添加AI错误:', error);
        callback({ success: false, message: error.message });
      }
    });

    // 移除AI
    socket.on('room:remove-ai', (data, callback) => {
      try {
        const { roomId, seat } = data;
        const room = roomManager.getRoom(roomId);
        
        if (!room) {
          return callback({ success: false, message: '房间不存在' });
        }

        // 检查是否是房主
        if (room.hostId !== socket.userId) {
          return callback({ success: false, message: '只有房主可以移除AI' });
        }

        const removed = room.removeAI(seat);
        
        if (removed) {
          io.to(roomId).emit('room:player:leave', { seat });
          callback({ success: true });
        } else {
          callback({ success: false, message: '移除失败' });
        }
      } catch (error) {
        console.error('移除AI错误:', error);
        callback({ success: false, message: error.message });
      }
    });

    // 开始游戏
    socket.on('room:start', (data, callback) => {
      try {
        const { roomId } = data;
        const room = roomManager.getRoom(roomId);
        
        if (!room) {
          return callback({ success: false, message: '房间不存在' });
        }

        // 检查是否是房主
        if (room.hostId !== socket.userId) {
          return callback({ success: false, message: '只有房主可以开始游戏' });
        }

        const result = room.startGame();
        
        if (result.success) {
          // 向房间内所有玩家发送游戏开始事件
          const gameState = room.getGameState();
          console.log('[room:start] emitting game:start with players:', gameState.players.map((p, i) => p ? `${i}:${p.nickname}` : `${i}:null`).join(', '));
          console.log('[room:start] gameEngine.players:', room.gameEngine.players.map((p, i) => p ? `${i}:${p.nickname}` : `${i}:null`).join(', '));
          io.to(roomId).emit('game:start', {
            gameState: gameState
          });

          // 发送手牌给每个玩家
          for (let i = 0; i < 4; i++) {
            const player = room.gameEngine.players[i];
            if (player && !player.isAI) {
              const socketId = onlineUsers.get(player.socketId)?.socketId;
              if (socketId) {
                io.to(socketId).emit('game:hand', {
                  hand: room.getPlayerHand(player.id)
                });
              }
            }
          }

          callback({ success: true });
        } else {
          callback({ success: false, message: result.reason });
        }
      } catch (error) {
        console.error('开始游戏错误:', error);
        callback({ success: false, message: error.message });
      }
    });

    // ===== 游戏相关事件 =====

    // 选择亮牌（仅记录选择，不立即执行）
    socket.on('game:expose', (data, callback) => {
      try {
        const { roomId, cardType } = data;
        const room = roomManager.getRoom(roomId);
        
        if (!room) {
          return callback({ success: false, message: '房间不存在' });
        }

        // 检查是否是围观者
        if (room.isSpectator(socket.userId)) {
          console.log(`[game:expose] 围观者 ${socket.username} 试图亮牌，被拒绝`);
          return callback({ success: false, message: '围观者不能进行操作' });
        }

        const result = room.playerExposeCard(socket.userId, cardType);
        
        if (result.success) {
          // 广播玩家选择的亮牌（仅用于UI显示选中状态）
          io.to(roomId).emit('game:expose-choice', {
            playerId: socket.userId,
            choices: result.choices
          });
        }

        callback(result);
      } catch (error) {
        console.error('亮牌错误:', error);
        callback({ success: false, message: error.message });
      }
    });

    // 确认亮牌选择
    socket.on('game:confirm-expose', (data, callback) => {
      try {
        const { roomId } = data;
        const room = roomManager.getRoom(roomId);
        
        if (!room) {
          return callback({ success: false, message: '房间不存在' });
        }

        // 检查是否是围观者
        if (room.isSpectator(socket.userId)) {
          console.log(`[game:confirm-expose] 围观者 ${socket.username} 试图确认亮牌，被拒绝`);
          return callback({ success: false, message: '围观者不能进行操作' });
        }

        const result = room.playerConfirmExpose(socket.userId);
        
        if (result.success) {
          // 获取玩家的选择并广播亮牌事件
          const player = room.players.get(socket.userId);
          if (player) {
            io.to(roomId).emit('game:exposed', {
              playerId: socket.userId,
              choices: result.choices || [],
              forcedExpose: result.forcedExpose || null,
              exposedCards: room.gameEngine.exposedCards
            });
          }
        }

        callback(result);
      } catch (error) {
        console.error('确认亮牌错误:', error);
        callback({ success: false, message: error.message });
      }
    });

    // 跳过亮牌
    socket.on('game:skip-expose', (data, callback) => {
      try {
        const { roomId } = data;
        const room = roomManager.getRoom(roomId);
        
        if (!room) {
          return callback({ success: false, message: '房间不存在' });
        }

        // 检查是否是围观者
        if (room.isSpectator(socket.userId)) {
          console.log(`[game:skip-expose] 围观者 ${socket.username} 试图跳过亮牌，被拒绝`);
          return callback({ success: false, message: '围观者不能进行操作' });
        }

        const result = room.playerSkipExpose(socket.userId);
        callback(result);
      } catch (error) {
        console.error('跳过亮牌错误:', error);
        callback({ success: false, message: error.message });
      }
    });

    // 出牌
    socket.on('game:play', (data, callback) => {
      try {
        const { roomId, card } = data;
        console.log('[game:play] roomId:', roomId, 'card:', card);
        const room = roomManager.getRoom(roomId);
        
        if (!room) {
          console.log('[game:play] room not found');
          return callback({ valid: false, reason: '房间不存在' });
        }

        // 检查是否是围观者
        if (room.isSpectator(socket.userId)) {
          console.log(`[game:play] 围观者 ${socket.username} 试图出牌，被拒绝`);
          return callback({ valid: false, reason: '围观者不能出牌' });
        }

        const result = room.playerPlayCard(socket.userId, card);
        console.log('[game:play] result:', result);
        
        if (result.valid) {
          // 广播出牌事件
          io.to(roomId).emit('game:played', {
            playerId: socket.userId,
            card: result.card,
            gameState: room.getGameState()
          });

          // 注意：game:end 事件由 GameRoom.endGame() 方法发送
        }

        callback(result);
      } catch (error) {
        console.error('出牌错误:', error);
        callback({ valid: false, reason: error.message });
      }
    });

    // 获取游戏状态
    socket.on('game:state', (data, callback) => {
      try {
        const { roomId } = data;
        const room = roomManager.getRoom(roomId);
        
        if (!room) {
          return callback({ success: false, message: '房间不存在' });
        }

        callback({
          success: true,
          data: {
            gameState: room.getGameState(),
            myHand: room.getPlayerHand(socket.userId)
          }
        });
      } catch (error) {
        console.error('获取游戏状态错误:', error);
        callback({ success: false, message: error.message });
      }
    });

    // 聊天消息
    socket.on('chat:message', (data) => {
      try {
        const { roomId, message } = data;
        const room = roomManager.getRoom(roomId);
        
        if (room) {
          io.to(roomId).emit('chat:message', {
            playerId: socket.userId,
            username: socket.username,
            message,
            timestamp: Date.now()
          });
        }
      } catch (error) {
        console.error('聊天消息错误:', error);
      }
    });

    // ===== 语音相关事件 =====

    // 加入语音
    socket.on('voice:join', (data, callback) => {
      try {
        const { roomId } = data;
        const room = roomManager.getRoom(roomId);
        
        if (!room) {
          return callback({ success: false, message: '房间不存在' });
        }

        const result = room.joinVoice(socket.userId, socket.username, socket.id);
        if (!result.success) {
          return callback({ success: false, message: result.reason });
        }

        // 获取当前语音参与者
        const participants = room.getVoiceParticipants();
        
        // 通知房间内所有在语音中的人
        io.to(roomId).emit('voice:user-joined', {
          userId: socket.userId,
          nickname: socket.username,
          participants: participants
        });

        callback({ success: true, data: { participants } });
      } catch (error) {
        console.error('加入语音错误:', error);
        callback({ success: false, message: error.message });
      }
    });

    // 离开语音
    socket.on('voice:leave', (data, callback) => {
      try {
        const { roomId } = data;
        const room = roomManager.getRoom(roomId);
        
        if (room) {
          room.leaveVoice(socket.userId);
          
          // 通知房间内所有人
          io.to(roomId).emit('voice:user-left', {
            userId: socket.userId,
            nickname: socket.username
          });
        }

        if (callback) callback({ success: true });
      } catch (error) {
        console.error('离开语音错误:', error);
        if (callback) callback({ success: false, message: error.message });
      }
    });

    // 静音/取消静音
    socket.on('voice:mute', (data) => {
      try {
        const { roomId, muted } = data;
        const room = roomManager.getRoom(roomId);
        
        if (room) {
          room.setVoiceMute(socket.userId, muted);
          io.to(roomId).emit('voice:mute-changed', {
            userId: socket.userId,
            muted: muted
          });
        }
      } catch (error) {
        console.error('语音静音错误:', error);
      }
    });

    // WebRTC 信令转发：offer
    socket.on('voice:offer', (data) => {
      try {
        const { roomId, targetSocketId, offer } = data;
        console.log(`[voice:offer] from ${socket.username} to ${targetSocketId}`);
        
        // 转发给目标用户
        io.to(targetSocketId).emit('voice:offer', {
          fromSocketId: socket.id,
          fromUsername: socket.username,
          offer: offer
        });
      } catch (error) {
        console.error('voice:offer 错误:', error);
      }
    });

    // WebRTC 信令转发：answer
    socket.on('voice:answer', (data) => {
      try {
        const { roomId, targetSocketId, answer } = data;
        console.log(`[voice:answer] from ${socket.username} to ${targetSocketId}`);
        
        // 转发给目标用户
        io.to(targetSocketId).emit('voice:answer', {
          fromSocketId: socket.id,
          fromUsername: socket.username,
          answer: answer
        });
      } catch (error) {
        console.error('voice:answer 错误:', error);
      }
    });

    // WebRTC 信令转发：ICE candidate
    socket.on('voice:ice-candidate', (data) => {
      try {
        const { roomId, targetSocketId, candidate } = data;
        
        // 转发给目标用户
        io.to(targetSocketId).emit('voice:ice-candidate', {
          fromSocketId: socket.id,
          candidate: candidate
        });
      } catch (error) {
        console.error('voice:ice-candidate 错误:', error);
      }
    });

    // 心跳事件
    socket.on('room:heartbeat', (data) => {
      const userInfo = onlineUsers.get(socket.id);
      if (userInfo) {
        userInfo.lastHeartbeat = Date.now();
        console.log(`[heartbeat] ${socket.username} heartbeat updated`);
      }
    });

    // 房主心跳事件
    socket.on('room:host:heartbeat', (data) => {
      const userInfo = onlineUsers.get(socket.id);
      if (userInfo && userInfo.roomId) {
        const room = roomManager.getRoom(userInfo.roomId);
        if (room && room.hostId === socket.userId) {
          room.handleHostHeartbeat();
        }
      }
    });

    // 断开连接
    socket.on('disconnect', () => {
      console.log(`用户断开: ${socket.username} (${socket.id})`);
      
      const userInfo = onlineUsers.get(socket.id);
      if (userInfo && userInfo.roomId) {
        const room = roomManager.getRoom(userInfo.roomId);
        if (room) {
          // 检查是否是游戏进行中的玩家
          if (!userInfo.isSpectator && room.players.has(socket.userId)) {
            // 游戏进行中，使用 leaveSeat 让座位空出来
            const result = room.leaveSeat(socket.userId);
            if (result.success) {
              console.log(`[disconnect] 游戏进行中，${socket.username} 断开连接，座位 ${result.seat} 空出`);
              
              io.to(userInfo.roomId).emit('room:seat:empty', {
                seat: result.seat,
                nickname: result.nickname,
                reason: 'disconnect',
                seatsStatus: room.getSeatsStatus()
              });
              
              // 离开语音
              room.leaveVoice(socket.userId);
            }
          } else {
            // 旁观者，直接移除
            room.removePlayer(socket.userId);
            socket.to(userInfo.roomId).emit('room:player:leave', {
              playerId: socket.userId
            });
          }
          
          if (room.getPlayerCount() === 0) {
            roomManager.removeRoom(userInfo.roomId);
          }
        }
      }
      
      onlineUsers.delete(socket.id);
      io.emit('room:list:update', roomManager.getRoomList());
    });
  });

  // 定期检查心跳超时
  let heartbeatCheckInterval = null;
  
  const startHeartbeatCheck = () => {
    const config = getHeartbeatConfig();
    
    // 如果已有定时器，先清除
    if (heartbeatCheckInterval) {
      clearInterval(heartbeatCheckInterval);
    }
    
    // 启动新的定时器
    heartbeatCheckInterval = setInterval(() => {
      const now = Date.now();
      const timeoutThreshold = now - config.timeout;
      
      onlineUsers.forEach((userInfo, socketId) => {
        // 只检查正在游戏中的玩家（roomId 存在且不是旁观者）
        if (userInfo.roomId && !userInfo.isSpectator) {
          if (userInfo.lastHeartbeat < timeoutThreshold) {
            console.log(`[heartbeat] ${userInfo.username} 心跳超时 (${Math.round((now - userInfo.lastHeartbeat) / 1000)}秒未响应)`);
            
            const room = roomManager.getRoom(userInfo.roomId);
            if (room) {
              // 使用 leaveSeat 而不是 removePlayer，保持游戏继续
              const result = room.leaveSeat(userInfo.userId);
              if (result.success) {
                console.log(`[heartbeat] ${userInfo.username} 因心跳超时离开座位 ${result.seat}`);
                
                // 通知房间内所有玩家
                io.to(userInfo.roomId).emit('room:seat:empty', {
                  seat: result.seat,
                  nickname: result.nickname,
                  reason: 'timeout',  // 标记为超时离开
                  seatsStatus: room.getSeatsStatus()
                });
                
                // 广播房间列表更新
                io.emit('room:list:update', roomManager.getRoomList());
                
                // 离开语音
                room.leaveVoice(userInfo.userId);
              }
            }
            
            // 从 onlineUsers 中移除
            userInfo.roomId = null;
            userInfo.isSpectator = false;
          }
        }
      });
    }, config.interval);
  };
  
  // 启动心跳检查
  startHeartbeatCheck();

  return io;
}

module.exports = {
  initSocketIO,
  roomManager,
  getIO: () => io
};
