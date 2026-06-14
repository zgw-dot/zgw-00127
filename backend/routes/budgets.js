const express = require('express');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { pagination, formatDateTime } = require('../utils/helpers');
const { Budget } = require('../models');
const { getAsync } = require('../config/database');

const router = express.Router();

router.get('/', authenticateToken, requireRole('admin', 'finance'), async (req, res) => {
  try {
    const { department, year, page, pageSize } = req.query;

    const filters = {};
    if (department) filters.department = department;
    if (year) filters.year = year;

    const result = await Budget.getBudgets(filters, page, pageSize);

    const budgets = result.list.map(b => ({
      id: b.id,
      department: b.department,
      year: b.year,
      category: b.category,
      totalAmount: b.total_amount,
      availableAmount: b.available_amount,
      frozenAmount: b.frozen_amount,
      postedAmount: b.posted_amount,
      description: b.description,
      createdBy: b.created_by,
      createdByName: b.created_by_name,
      createdAt: formatDateTime(b.created_at),
      updatedAt: formatDateTime(b.updated_at)
    }));

    res.json({
      success: true,
      data: {
        list: budgets,
        pagination: {
          total: result.total,
          page: result.page,
          pageSize: result.pageSize,
          totalPages: Math.ceil(result.total / result.pageSize)
        }
      },
      message: '获取成功'
    });
  } catch (err) {
    console.error('获取预算列表错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '获取预算列表失败: ' + err.message
    });
  }
});

router.get('/:id', authenticateToken, requireRole('admin', 'finance'), async (req, res) => {
  try {
    const { id } = req.params;

    const budget = await Budget.getBudgetById(id);

    if (!budget) {
      return res.status(404).json({
        success: false,
        data: null,
        message: '预算不存在'
      });
    }

    res.json({
      success: true,
      data: {
        id: budget.id,
        department: budget.department,
        year: budget.year,
        category: budget.category,
        totalAmount: budget.total_amount,
        availableAmount: budget.available_amount,
        frozenAmount: budget.frozen_amount,
        postedAmount: budget.posted_amount,
        description: budget.description,
        createdBy: budget.created_by,
        createdByName: budget.created_by_name,
        createdAt: formatDateTime(budget.created_at),
        updatedAt: formatDateTime(budget.updated_at)
      },
      message: '获取成功'
    });
  } catch (err) {
    console.error('获取预算详情错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '获取预算详情失败: ' + err.message
    });
  }
});

router.get('/:id/transactions', authenticateToken, requireRole('admin', 'finance'), async (req, res) => {
  try {
    const { id } = req.params;
    const { page, pageSize } = req.query;

    const budget = await getAsync('SELECT id FROM budgets WHERE id = ?', [id]);
    if (!budget) {
      return res.status(404).json({
        success: false,
        data: null,
        message: '预算不存在'
      });
    }

    const result = await Budget.getTransactions(id, page, pageSize);

    const transactions = result.list.map(t => ({
      id: t.id,
      budgetId: t.budget_id,
      reportNo: t.report_no,
      transactionType: t.transaction_type,
      amount: t.amount,
      balanceBefore: t.balance_before,
      balanceAfter: t.balance_after,
      remark: t.remark,
      createdBy: t.created_by,
      createdByName: t.created_by_name,
      createdAt: formatDateTime(t.created_at)
    }));

    res.json({
      success: true,
      data: {
        list: transactions,
        pagination: {
          total: result.total,
          page: result.page,
          pageSize: result.pageSize,
          totalPages: Math.ceil(result.total / result.pageSize)
        }
      },
      message: '获取成功'
    });
  } catch (err) {
    console.error('获取预算流水错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '获取预算流水失败: ' + err.message
    });
  }
});

router.post('/', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const { department, year, category, totalAmount, description } = req.body;
    const ip = req.ip || req.connection.remoteAddress;

    if (!department || !year || !category || totalAmount === undefined || totalAmount === null) {
      return res.status(400).json({
        success: false,
        data: null,
        message: '部门、年份、类别、总金额不能为空'
      });
    }

    if (totalAmount <= 0) {
      return res.status(400).json({
        success: false,
        data: null,
        message: '预算总金额必须大于0'
      });
    }

    const existing = await Budget.getBudgetByDeptAndCategory(department, category, year);

    if (existing) {
      return res.status(400).json({
        success: false,
        data: null,
        message: '该部门此年份该类别的预算已存在'
      });
    }

    const budget = await Budget.create({
      department,
      year,
      category,
      total_amount: totalAmount,
      description
    }, req.user.id, ip);

    res.json({
      success: true,
      data: { id: budget.id },
      message: '预算创建成功'
    });
  } catch (err) {
    console.error('创建预算错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '创建预算失败: ' + err.message
    });
  }
});

router.put('/:id', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const { department, year, category, totalAmount, description } = req.body;
    const ip = req.ip || req.connection.remoteAddress;

    const budget = await Budget.getBudgetById(id);
    if (!budget) {
      return res.status(404).json({
        success: false,
        data: null,
        message: '预算不存在'
      });
    }

    if (totalAmount !== undefined && totalAmount !== null) {
      if (totalAmount <= 0) {
        return res.status(400).json({
          success: false,
          data: null,
          message: '预算总金额必须大于0'
        });
      }

      const usedAmount = budget.posted_amount + budget.frozen_amount;
      if (totalAmount < usedAmount) {
        return res.status(400).json({
          success: false,
          data: null,
          message: `预算总金额不能小于已使用金额(${usedAmount})`
        });
      }
    }

    if (department && year && category) {
      const existing = await getAsync(
        'SELECT id FROM budgets WHERE department = ? AND year = ? AND category = ? AND id != ?',
        [department, year, category, id]
      );

      if (existing) {
        return res.status(400).json({
          success: false,
          data: null,
          message: '该部门此年份该类别的预算已存在'
        });
      }
    }

    const updateData = {};
    if (department !== undefined) updateData.department = department;
    if (year !== undefined) updateData.year = year;
    if (category !== undefined) updateData.category = category;
    if (totalAmount !== undefined && totalAmount !== null) updateData.total_amount = totalAmount;
    if (description !== undefined) updateData.description = description;

    await Budget.update(id, updateData, req.user.id, ip);

    res.json({
      success: true,
      data: null,
      message: '预算更新成功'
    });
  } catch (err) {
    console.error('更新预算错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '更新预算失败: ' + err.message
    });
  }
});

module.exports = router;
