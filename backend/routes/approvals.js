const express = require('express');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { ExpenseReport, Approval } = require('../models');

const router = express.Router();

const STATUS_PENDING_MANAGER = 'pending_manager';
const STATUS_PENDING_FINANCE = 'pending_finance';
const STATUS_POSTED = 'posted';
const STATUS_MANAGER_REJECTED = 'manager_rejected';
const STATUS_FINANCE_REJECTED = 'finance_rejected';
const STATUS_RETURNED = 'returned';

function getClientIp(req) {
  return req.ip || req.connection.remoteAddress || null;
}

router.get('/pending', authenticateToken, requireRole('manager', 'finance', 'admin'), async (req, res) => {
  try {
    const { page, pageSize, startDate, endDate } = req.query;
    const approverId = req.user.id;
    const role = req.user.role;

    const filters = {};
    if (startDate) filters.startDate = startDate;
    if (endDate) filters.endDate = endDate;

    const result = await ExpenseReport.getReportsForApproval(
      approverId,
      role,
      filters,
      page,
      pageSize
    );

    const list = result.list.map(r => ({
      id: r.id,
      reportNo: r.report_no,
      title: r.title,
      userId: r.user_id,
      userName: r.user_name,
      department: r.department,
      userDepartment: r.user_department,
      totalAmount: r.total_amount,
      expenseDate: r.expense_date,
      description: r.description,
      status: r.status,
      currentApproverId: r.current_approver_id,
      currentApproverName: r.current_approver_name,
      returnedCount: r.returned_count,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    }));

    res.json({
      success: true,
      data: {
        list,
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
    console.error('获取待审批列表错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '获取待审批列表失败: ' + err.message
    });
  }
});

router.post('/:id/approve', authenticateToken, requireRole('manager', 'finance'), async (req, res) => {
  try {
    const { id } = req.params;
    const { comment } = req.body;
    const approverId = req.user.id;
    const role = req.user.role;
    const userDepartment = req.user.department;
    const ip = getClientIp(req);

    const report = await ExpenseReport.getById(id);
    if (!report) {
      return res.status(404).json({
        success: false,
        data: null,
        message: '报销单不存在'
      });
    }

    if (report.user_id === approverId) {
      return res.status(400).json({
        success: false,
        data: null,
        message: '不能审批自己的报销单'
      });
    }

    if (role === 'manager') {
      if (report.department !== userDepartment) {
        return res.status(403).json({
          success: false,
          data: null,
          message: '无权审批其他部门的报销单'
        });
      }
      if (report.status !== STATUS_PENDING_MANAGER) {
        return res.status(400).json({
          success: false,
          data: null,
          message: '该报销单不在待主管审批状态'
        });
      }
    } else if (role === 'finance') {
      if (report.status !== STATUS_PENDING_FINANCE) {
        return res.status(400).json({
          success: false,
          data: null,
          message: '该报销单不在待财务复核状态'
        });
      }
    }

    let updatedReport;
    if (role === 'manager') {
      updatedReport = await ExpenseReport.managerApprove(id, approverId, comment || '', ip);
    } else if (role === 'finance') {
      updatedReport = await ExpenseReport.financeApprove(id, approverId, comment || '', ip);
    }

    res.json({
      success: true,
      data: updatedReport,
      message: role === 'manager' ? '主管审批通过' : '财务复核通过，已入账'
    });
  } catch (err) {
    console.error('审批错误:', err);
    res.status(400).json({
      success: false,
      data: null,
      message: '审批失败: ' + err.message
    });
  }
});

router.post('/:id/reject', authenticateToken, requireRole('manager', 'finance'), async (req, res) => {
  try {
    const { id } = req.params;
    const { comment } = req.body;
    const approverId = req.user.id;
    const role = req.user.role;
    const userDepartment = req.user.department;
    const ip = getClientIp(req);

    if (!comment || comment.trim() === '') {
      return res.status(400).json({
        success: false,
        data: null,
        message: '拒绝原因不能为空'
      });
    }

    const report = await ExpenseReport.getById(id);
    if (!report) {
      return res.status(404).json({
        success: false,
        data: null,
        message: '报销单不存在'
      });
    }

    if (report.user_id === approverId) {
      return res.status(400).json({
        success: false,
        data: null,
        message: '不能拒绝自己的报销单'
      });
    }

    if (role === 'manager') {
      if (report.department !== userDepartment) {
        return res.status(403).json({
          success: false,
          data: null,
          message: '无权拒绝其他部门的报销单'
        });
      }
      if (report.status !== STATUS_PENDING_MANAGER) {
        return res.status(400).json({
          success: false,
          data: null,
          message: '该报销单不在待主管审批状态'
        });
      }
    } else if (role === 'finance') {
      if (report.status !== STATUS_PENDING_FINANCE) {
        return res.status(400).json({
          success: false,
          data: null,
          message: '该报销单不在待财务复核状态'
        });
      }
    }

    let updatedReport;
    if (role === 'manager') {
      updatedReport = await ExpenseReport.managerReject(id, approverId, comment.trim(), ip);
    } else if (role === 'finance') {
      updatedReport = await ExpenseReport.financeReject(id, approverId, comment.trim(), ip);
    }

    res.json({
      success: true,
      data: updatedReport,
      message: '已拒绝，冻结金额已释放'
    });
  } catch (err) {
    console.error('拒绝错误:', err);
    res.status(400).json({
      success: false,
      data: null,
      message: '拒绝失败: ' + err.message
    });
  }
});

router.post('/:id/return', authenticateToken, requireRole('manager'), async (req, res) => {
  try {
    const { id } = req.params;
    const { comment } = req.body;
    const approverId = req.user.id;
    const userDepartment = req.user.department;
    const ip = getClientIp(req);

    if (!comment || comment.trim() === '') {
      return res.status(400).json({
        success: false,
        data: null,
        message: '退回原因不能为空'
      });
    }

    const report = await ExpenseReport.getById(id);
    if (!report) {
      return res.status(404).json({
        success: false,
        data: null,
        message: '报销单不存在'
      });
    }

    if (report.user_id === approverId) {
      return res.status(400).json({
        success: false,
        data: null,
        message: '不能退回自己的报销单'
      });
    }

    if (report.department !== userDepartment) {
      return res.status(403).json({
        success: false,
        data: null,
        message: '无权退回其他部门的报销单'
      });
    }

    if (report.status !== STATUS_PENDING_MANAGER) {
      return res.status(400).json({
        success: false,
        data: null,
        message: '该报销单不在待主管审批状态'
      });
    }

    const updatedReport = await ExpenseReport.managerReturn(id, approverId, comment.trim(), ip);

    res.json({
      success: true,
      data: updatedReport,
      message: '已退回修改，冻结金额已释放'
    });
  } catch (err) {
    console.error('退回错误:', err);
    res.status(400).json({
      success: false,
      data: null,
      message: '退回失败: ' + err.message
    });
  }
});

module.exports = router;
