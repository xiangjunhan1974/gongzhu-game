const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'gongzhu-game-secret-key-2024';

// 生成JWT
const generateToken = (user) => {
  return jwt.sign(
    { 
      id: user.id, 
      username: user.username,
      isAdmin: user.isAdmin || false 
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
};

// 验证JWT中间件
const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: '未提供认证令牌' });
  }

  const token = authHeader.substring(7);

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: '令牌无效或已过期' });
  }
};

// 可选认证（不强制要求登录）
const optionalAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      req.user = decoded;
    } catch (error) {
      // 忽略错误，继续
    }
  }
  
  next();
};

// 管理员权限检查
const adminMiddleware = (req, res, next) => {
  if (!req.user || !req.user.isAdmin) {
    return res.status(403).json({ success: false, message: '需要管理员权限' });
  }
  next();
};

module.exports = {
  JWT_SECRET,
  generateToken,
  authMiddleware,
  optionalAuth,
  adminMiddleware
};
