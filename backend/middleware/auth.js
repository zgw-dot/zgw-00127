const jwt = require('jsonwebtoken');
const { getAsync } = require('../config/database');

async function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: '未提供认证令牌' });
  }

  try {
    const user = jwt.verify(token, process.env.JWT_SECRET);
    const dbUser = await getAsync('SELECT id, username, role, name, department FROM users WHERE id = ?', [user.id]);
    
    if (!dbUser) {
      return res.status(401).json({ error: '用户不存在' });
    }

    req.user = dbUser;
    next();
  } catch (err) {
    return res.status(403).json({ error: '认证令牌无效' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: '权限不足' });
    }
    next();
  };
}

module.exports = { authenticateToken, requireRole };
