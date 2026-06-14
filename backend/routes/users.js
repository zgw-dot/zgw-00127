const express = require('express');
const { allAsync } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const { getRoleText } = require('../utils/helpers');

const router = express.Router();

router.get('/', authenticateToken, async (req, res) => {
  try {
    const { role, department } = req.query;
    let conditions = [];
    let params = [];

    if (role) {
      conditions.push('role = ?');
      params.push(role);
    }
    if (department) {
      conditions.push('department = ?');
      params.push(department);
    }

    const whereSql = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';

    const users = (await allAsync(`
      SELECT id, username, name, role, department, created_at
      FROM users
      ${whereSql}
      ORDER BY department, name
    `, params)).map(u => ({
      id: u.id,
      username: u.username,
      name: u.name,
      role: u.role,
      roleText: getRoleText(u.role),
      department: u.department,
      createdAt: u.created_at
    }));

    res.json({
      success: true,
      data: users,
      message: '获取成功'
    });
  } catch (err) {
    console.error('获取用户列表错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '获取用户列表失败: ' + err.message
    });
  }
});

router.get('/managers', authenticateToken, async (req, res) => {
  try {
    const users = (await allAsync(`
      SELECT id, username, name, role, department, created_at
      FROM users
      WHERE role = 'manager'
      ORDER BY department, name
    `)).map(u => ({
      id: u.id,
      username: u.username,
      name: u.name,
      role: u.role,
      roleText: getRoleText(u.role),
      department: u.department,
      createdAt: u.created_at
    }));

    res.json({
      success: true,
      data: users,
      message: '获取成功'
    });
  } catch (err) {
    console.error('获取主管列表错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '获取主管列表失败: ' + err.message
    });
  }
});

router.get('/departments', authenticateToken, async (req, res) => {
  try {
    const departments = (await allAsync(`
      SELECT DISTINCT department FROM users WHERE department IS NOT NULL ORDER BY department
    `)).map(d => d.department);

    res.json({
      success: true,
      data: departments,
      message: '获取成功'
    });
  } catch (err) {
    console.error('获取部门列表错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '获取部门列表失败: ' + err.message
    });
  }
});

module.exports = router;
