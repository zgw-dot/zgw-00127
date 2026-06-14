const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { getAsync, runAsync } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const { formatDateTime } = require('../utils/helpers');

const router = express.Router();

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        data: null,
        message: '用户名和密码不能为空'
      });
    }

    const user = await getAsync('SELECT * FROM users WHERE username = ?', [username]);

    if (!user) {
      return res.status(401).json({
        success: false,
        data: null,
        message: '用户名或密码错误'
      });
    }

    const isValid = await bcrypt.compare(password, user.password);

    if (!isValid) {
      return res.status(401).json({
        success: false,
        data: null,
        message: '用户名或密码错误'
      });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    await runAsync(
      'INSERT INTO audit_logs (user_id, action, target_type, target_id, ip_address) VALUES (?, ?, ?, ?, ?)',
      [user.id, 'login', 'user', user.id, req.ip]
    );

    res.json({
      success: true,
      data: {
        token,
        user: {
          id: user.id,
          username: user.username,
          name: user.name,
          role: user.role,
          department: user.department,
          createdAt: formatDateTime(user.created_at),
          updatedAt: formatDateTime(user.updated_at)
        }
      },
      message: '登录成功'
    });
  } catch (err) {
    console.error('登录错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '登录失败: ' + err.message
    });
  }
});

router.get('/me', authenticateToken, async (req, res) => {
  try {
    const user = req.user;
    res.json({
      success: true,
      data: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        department: user.department
      },
      message: '获取成功'
    });
  } catch (err) {
    console.error('获取用户信息错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '获取用户信息失败: ' + err.message
    });
  }
});

router.post('/logout', authenticateToken, async (req, res) => {
  try {
    await runAsync(
      'INSERT INTO audit_logs (user_id, action, target_type, target_id, ip_address) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, 'logout', 'user', req.user.id, req.ip]
    );

    res.json({
      success: true,
      data: null,
      message: '登出成功'
    });
  } catch (err) {
    console.error('登出错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '登出失败: ' + err.message
    });
  }
});

module.exports = router;
