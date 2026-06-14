const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { runAsync } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const { ExpenseReport, Attachment } = require('../models');
const { formatDate, formatDateTime } = require('../utils/helpers');

const router = express.Router();

const VALID_STATUSES = [
  'draft',
  'pending_manager',
  'pending_finance',
  'posted',
  'manager_rejected',
  'finance_rejected',
  'returned'
];

const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const filename = `${uuidv4()}${ext}`;
    cb(null, filename);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|pdf|doc|docx|xls|xlsx/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (extname && mimetype) {
      return cb(null, true);
    }
    cb(new Error('只允许上传图片、PDF、Word、Excel文件'));
  }
});

function getClientIp(req) {
  return req.ip || req.connection.remoteAddress || null;
}

function validateAmountPositive(items) {
  if (!items || items.length === 0) {
    return { valid: false, message: '报销单至少需要一条费用明细' };
  }
  for (const item of items) {
    const amount = parseFloat(item.amount);
    if (!amount || amount <= 0) {
      return { valid: false, message: '每条费用明细的金额必须大于0' };
    }
  }
  const total = items.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
  if (total <= 0) {
    return { valid: false, message: '报销总金额必须大于0' };
  }
  return { valid: true, total };
}

function canViewReport(report, user) {
  if (!report) return false;
  if (report.user_id === user.id) return true;
  if (user.role === 'admin' || user.role === 'finance') return true;
  if (user.role === 'manager' && report.department === user.department) return true;
  return false;
}

function canEditReport(report, user) {
  if (!report) return false;
  if (report.user_id !== user.id) return false;
  return report.status === 'draft' || report.status === 'returned';
}

router.get('/', authenticateToken, async (req, res) => {
  try {
    const { type = 'mine', status, page, pageSize } = req.query;
    const userId = req.user.id;
    const userRole = req.user.role;
    const userDepartment = req.user.department;

    if (status && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        data: null,
        message: '无效的状态值'
      });
    }

    const filters = {};
    if (status) filters.status = status;

    let result;

    if (type === 'mine') {
      result = await ExpenseReport.getReportsByUser(userId, filters, page, pageSize);
    } else if (type === 'pending') {
      result = await ExpenseReport.getReportsForApproval(userId, userRole, filters, page, pageSize);
    } else if (type === 'all') {
      if (userRole === 'manager') {
        filters.department = userDepartment;
      }
      result = await ExpenseReport.getAllReports(filters, page, pageSize);
    } else {
      return res.status(400).json({
        success: false,
        data: null,
        message: '无效的类型参数，支持 mine/pending/all'
      });
    }

    res.json({
      success: true,
      data: {
        list: result.list,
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
    console.error('获取报销单列表错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '获取报销单列表失败: ' + err.message
    });
  }
});

router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const report = await ExpenseReport.getById(id);

    if (!report) {
      return res.status(404).json({
        success: false,
        data: null,
        message: '报销单不存在'
      });
    }

    if (!canViewReport(report, req.user)) {
      return res.status(403).json({
        success: false,
        data: null,
        message: '无权查看此报销单'
      });
    }

    const attachments = await Attachment.getByReportId(id);
    report.attachments = attachments;

    res.json({
      success: true,
      data: report,
      message: '获取成功'
    });
  } catch (err) {
    console.error('获取报销单详情错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '获取报销单详情失败: ' + err.message
    });
  }
});

router.post('/', authenticateToken, async (req, res) => {
  try {
    const { title, expense_date, expenseDate, description, items, reportNo } = req.body;
    const userId = req.user.id;
    const department = req.user.department;
    const ip = getClientIp(req);

    const finalExpenseDate = expense_date || expenseDate;

    if (!title || !finalExpenseDate) {
      return res.status(400).json({
        success: false,
        data: null,
        message: '标题和报销日期不能为空'
      });
    }

    const amountCheck = validateAmountPositive(items);
    if (!amountCheck.valid) {
      return res.status(400).json({
        success: false,
        data: null,
        message: amountCheck.message
      });
    }

    if (reportNo) {
      const existing = await ExpenseReport.getByNo(reportNo);
      if (existing) {
        return res.status(400).json({
          success: false,
          data: null,
          message: '报销单号已存在，不能重复导入'
        });
      }
    }

    const data = {
      title,
      user_id: userId,
      department,
      expense_date: finalExpenseDate,
      description: description || '',
      items
    };

    const report = await ExpenseReport.create(data, ip);

    if (reportNo && report.report_no !== reportNo) {
      await runAsync('UPDATE expense_reports SET report_no = ? WHERE id = ?', [reportNo, report.id]);
      const updatedReport = await ExpenseReport.getById(report.id);
      return res.status(201).json({
        success: true,
        data: updatedReport,
        message: '报销单创建成功'
      });
    }

    res.status(201).json({
      success: true,
      data: report,
      message: '报销单创建成功'
    });
  } catch (err) {
    console.error('创建报销单错误:', err);
    if (err.message.includes('UNIQUE') && err.message.includes('report_no')) {
      return res.status(400).json({
        success: false,
        data: null,
        message: '报销单号已存在，不能重复导入'
      });
    }
    res.status(500).json({
      success: false,
      data: null,
      message: '创建报销单失败: ' + err.message
    });
  }
});

router.put('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { title, expense_date, expenseDate, description, items } = req.body;
    const userId = req.user.id;
    const ip = getClientIp(req);

    const report = await ExpenseReport.getById(id);
    if (!report) {
      return res.status(404).json({
        success: false,
        data: null,
        message: '报销单不存在'
      });
    }

    if (report.user_id !== userId) {
      return res.status(403).json({
        success: false,
        data: null,
        message: '无权修改他人的报销单'
      });
    }

    if (report.status !== 'draft' && report.status !== 'returned') {
      return res.status(400).json({
        success: false,
        data: null,
        message: '只有草稿或退回状态的报销单可以修改'
      });
    }

    if (items !== undefined) {
      const amountCheck = validateAmountPositive(items);
      if (!amountCheck.valid) {
        return res.status(400).json({
          success: false,
          data: null,
          message: amountCheck.message
        });
      }
    }

    const updateData = {};
    if (title !== undefined) updateData.title = title;
    if (expense_date !== undefined || expenseDate !== undefined) {
      updateData.expense_date = expense_date !== undefined ? expense_date : expenseDate;
    }
    if (description !== undefined) updateData.description = description;
    if (items !== undefined) updateData.items = items;

    const updatedReport = await ExpenseReport.update(id, updateData, userId, ip);

    res.json({
      success: true,
      data: updatedReport,
      message: '报销单更新成功'
    });
  } catch (err) {
    console.error('更新报销单错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '更新报销单失败: ' + err.message
    });
  }
});

router.post('/:id/submit', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const ip = getClientIp(req);

    const report = await ExpenseReport.getById(id);
    if (!report) {
      return res.status(404).json({
        success: false,
        data: null,
        message: '报销单不存在'
      });
    }

    if (report.user_id !== userId) {
      return res.status(403).json({
        success: false,
        data: null,
        message: '无权提交他人的报销单'
      });
    }

    if (report.status !== 'draft') {
      return res.status(400).json({
        success: false,
        data: null,
        message: '只有草稿状态的报销单可以提交'
      });
    }

    const items = await ExpenseReport.getItems(id);
    const amountCheck = validateAmountPositive(items);
    if (!amountCheck.valid) {
      return res.status(400).json({
        success: false,
        data: null,
        message: amountCheck.message
      });
    }

    const submittedReport = await ExpenseReport.submit(id, userId, ip);

    res.json({
      success: true,
      data: submittedReport,
      message: '报销单提交成功'
    });
  } catch (err) {
    console.error('提交报销单错误:', err);
    if (err.message.includes('预算不足')) {
      return res.status(400).json({
        success: false,
        data: null,
        message: err.message
      });
    }
    res.status(500).json({
      success: false,
      data: null,
      message: '提交报销单失败: ' + err.message
    });
  }
});

router.post('/:id/resubmit', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const ip = getClientIp(req);

    const report = await ExpenseReport.getById(id);
    if (!report) {
      return res.status(404).json({
        success: false,
        data: null,
        message: '报销单不存在'
      });
    }

    if (report.user_id !== userId) {
      return res.status(403).json({
        success: false,
        data: null,
        message: '无权重新提交他人的报销单'
      });
    }

    if (report.status !== 'returned') {
      return res.status(400).json({
        success: false,
        data: null,
        message: '只有退回状态的报销单可以重新提交'
      });
    }

    const items = await ExpenseReport.getItems(id);
    const amountCheck = validateAmountPositive(items);
    if (!amountCheck.valid) {
      return res.status(400).json({
        success: false,
        data: null,
        message: amountCheck.message
      });
    }

    const resubmittedReport = await ExpenseReport.resubmit(id, userId, ip);

    res.json({
      success: true,
      data: resubmittedReport,
      message: '报销单重新提交成功'
    });
  } catch (err) {
    console.error('重新提交报销单错误:', err);
    if (err.message.includes('预算不足')) {
      return res.status(400).json({
        success: false,
        data: null,
        message: err.message
      });
    }
    res.status(500).json({
      success: false,
      data: null,
      message: '重新提交报销单失败: ' + err.message
    });
  }
});

router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const ip = getClientIp(req);

    const report = await ExpenseReport.getById(id);
    if (!report) {
      return res.status(404).json({
        success: false,
        data: null,
        message: '报销单不存在'
      });
    }

    if (report.user_id !== userId) {
      return res.status(403).json({
        success: false,
        data: null,
        message: '无权删除他人的报销单'
      });
    }

    if (report.status !== 'draft') {
      return res.status(400).json({
        success: false,
        data: null,
        message: '只有草稿状态的报销单可以删除'
      });
    }

    const attachments = await Attachment.getByReportId(id);
    for (const attachment of attachments) {
      const filePath = path.join(__dirname, '../', attachment.file_path);
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch (e) {
          console.error('删除附件文件失败:', e);
        }
      }
    }

    await ExpenseReport.delete(id, userId, ip);

    res.json({
      success: true,
      data: null,
      message: '报销单删除成功'
    });
  } catch (err) {
    console.error('删除报销单错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '删除报销单失败: ' + err.message
    });
  }
});

router.get('/:id/attachments', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const report = await ExpenseReport.getById(id);

    if (!report) {
      return res.status(404).json({
        success: false,
        data: null,
        message: '报销单不存在'
      });
    }

    if (!canViewReport(report, req.user)) {
      return res.status(403).json({
        success: false,
        data: null,
        message: '无权查看此报销单的附件'
      });
    }

    const attachments = await Attachment.getByReportId(id);

    res.json({
      success: true,
      data: attachments,
      message: '获取成功'
    });
  } catch (err) {
    console.error('获取附件列表错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '获取附件列表失败: ' + err.message
    });
  }
});

router.post('/:id/attachments', authenticateToken, upload.single('file'), async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const ip = getClientIp(req);

    const report = await ExpenseReport.getById(id);
    if (!report) {
      if (req.file) {
        try { fs.unlinkSync(req.file.path); } catch (e) {}
      }
      return res.status(404).json({
        success: false,
        data: null,
        message: '报销单不存在'
      });
    }

    if (report.user_id !== userId) {
      if (req.file) {
        try { fs.unlinkSync(req.file.path); } catch (e) {}
      }
      return res.status(403).json({
        success: false,
        data: null,
        message: '无权为他人的报销单上传附件'
      });
    }

    if (report.status !== 'draft' && report.status !== 'returned') {
      if (req.file) {
        try { fs.unlinkSync(req.file.path); } catch (e) {}
      }
      return res.status(400).json({
        success: false,
        data: null,
        message: '只能为草稿或退回状态的报销单上传附件'
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        data: null,
        message: '未上传文件'
      });
    }

    const relativePath = path.join('uploads', req.file.filename);

    const attachment = await Attachment.create({
      report_id: id,
      original_name: req.file.originalname,
      file_name: req.file.filename,
      file_path: relativePath,
      file_size: req.file.size,
      mime_type: req.file.mimetype,
      uploaded_by: userId
    }, ip);

    res.status(201).json({
      success: true,
      data: attachment,
      message: '附件上传成功'
    });
  } catch (err) {
    console.error('上传附件错误:', err);
    if (req.file) {
      try { fs.unlinkSync(req.file.path); } catch (e) {
        console.error('删除临时文件失败:', e);
      }
    }
    res.status(500).json({
      success: false,
      data: null,
      message: '上传附件失败: ' + err.message
    });
  }
});

router.delete('/:id/attachments/:aid', authenticateToken, async (req, res) => {
  try {
    const { id, aid } = req.params;
    const userId = req.user.id;
    const ip = getClientIp(req);

    const report = await ExpenseReport.getById(id);
    if (!report) {
      return res.status(404).json({
        success: false,
        data: null,
        message: '报销单不存在'
      });
    }

    const attachment = await Attachment.getById(aid);
    if (!attachment || attachment.report_id !== parseInt(id)) {
      return res.status(404).json({
        success: false,
        data: null,
        message: '附件不存在'
      });
    }

    if (attachment.uploaded_by !== userId) {
      return res.status(403).json({
        success: false,
        data: null,
        message: '无权删除他人上传的附件'
      });
    }

    if (report.status !== 'draft' && report.status !== 'returned') {
      return res.status(400).json({
        success: false,
        data: null,
        message: '只能删除草稿或退回状态报销单的附件'
      });
    }

    const filePath = path.join(__dirname, '../', attachment.file_path);
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch (e) {
        console.error('删除附件文件失败:', e);
      }
    }

    await Attachment.delete(aid, userId, ip);

    res.json({
      success: true,
      data: null,
      message: '附件删除成功'
    });
  } catch (err) {
    console.error('删除附件错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '删除附件失败: ' + err.message
    });
  }
});

module.exports = router;
