const express = require('express');
const ExcelJS = require('exceljs');
const { getAsync, allAsync, runAsync } = require('../config/database');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { pagination, formatDate, formatDateTime, getStatusText } = require('../utils/helpers');

const router = express.Router();

router.get('/export', authenticateToken, requireRole('admin', 'manager', 'finance'), async (req, res) => {
  try {
    const { type, department, year, startDate, endDate } = req.query;
    const userId = req.user.id;
    const userRole = req.user.role;
    const userDepartment = req.user.department;

    if (!type) {
      return res.status(400).json({
        success: false,
        data: null,
        message: '请指定导出类型: budget 或 expense'
      });
    }

    if (type !== 'budget' && type !== 'expense') {
      return res.status(400).json({
        success: false,
        data: null,
        message: '导出类型只能是 budget 或 expense'
      });
    }

    if (userRole === 'manager' && department && department !== userDepartment) {
      return res.status(403).json({
        success: false,
        data: null,
        message: '主管只能导出本部门数据'
      });
    }

    const exportDepartment = userRole === 'manager' ? userDepartment : department;

    const workbook = new ExcelJS.Workbook();
    workbook.creator = '报销管理系统';
    workbook.created = new Date();

    if (type === 'budget') {
      if (!year) {
        return res.status(400).json({
          success: false,
          data: null,
          message: '导出预算账本必须指定年份'
        });
      }

      let whereClauses = ['year = ?'];
      let params = [year];

      if (exportDepartment) {
        whereClauses.push('department = ?');
        params.push(exportDepartment);
      }

      const whereSql = 'WHERE ' + whereClauses.join(' AND ');

      const budgets = await allAsync(`
        SELECT b.*, u.name as created_by_name
        FROM budgets b
        LEFT JOIN users u ON b.created_by = u.id
        ${whereSql}
        ORDER BY b.department, b.category
      `, params);

      const transactions = await allAsync(`
        SELECT bt.*, u.name as created_by_name
        FROM budget_transactions bt
        LEFT JOIN users u ON bt.created_by = u.id
        LEFT JOIN budgets b ON bt.budget_id = b.id
        WHERE b.year = ? ${exportDepartment ? 'AND b.department = ?' : ''}
        ORDER BY bt.created_at
      `, params);

      const budgetSheet = workbook.addWorksheet('预算账本');
      budgetSheet.columns = [
        { header: '部门', key: 'department', width: 15 },
        { header: '年份', key: 'year', width: 10 },
        { header: '类别', key: 'category', width: 15 },
        { header: '预算总额', key: 'total_amount', width: 15, numFmt: '#,##0.00' },
        { header: '可用余额', key: 'available_amount', width: 15, numFmt: '#,##0.00' },
        { header: '冻结金额', key: 'frozen_amount', width: 15, numFmt: '#,##0.00' },
        { header: '已入账金额', key: 'posted_amount', width: 15, numFmt: '#,##0.00' },
        { header: '描述', key: 'description', width: 30 },
        { header: '创建人', key: 'created_by_name', width: 12 },
        { header: '创建时间', key: 'created_at', width: 20 }
      ];

      budgets.forEach(b => {
        budgetSheet.addRow({
          department: b.department,
          year: b.year,
          category: b.category,
          total_amount: b.total_amount,
          available_amount: b.available_amount,
          frozen_amount: b.frozen_amount,
          posted_amount: b.posted_amount,
          description: b.description || '',
          created_by_name: b.created_by_name || '',
          created_at: formatDateTime(b.created_at)
        });
      });

      const transactionSheet = workbook.addWorksheet('预算变动流水');
      transactionSheet.columns = [
        { header: '流水ID', key: 'id', width: 10 },
        { header: '预算ID', key: 'budget_id', width: 10 },
        { header: '报销单号', key: 'report_no', width: 20 },
        { header: '变动类型', key: 'transaction_type', width: 12 },
        { header: '金额', key: 'amount', width: 15, numFmt: '#,##0.00' },
        { header: '变动前余额', key: 'balance_before', width: 15, numFmt: '#,##0.00' },
        { header: '变动后余额', key: 'balance_after', width: 15, numFmt: '#,##0.00' },
        { header: '备注', key: 'remark', width: 25 },
        { header: '操作人', key: 'created_by_name', width: 12 },
        { header: '操作时间', key: 'created_at', width: 20 }
      ];

      const typeMap = {
        'freeze': '冻结',
        'unfreeze': '释放',
        'post': '入账'
      };

      transactions.forEach(t => {
        transactionSheet.addRow({
          id: t.id,
          budget_id: t.budget_id,
          report_no: t.report_no,
          transaction_type: typeMap[t.transaction_type] || t.transaction_type,
          amount: t.amount,
          balance_before: t.balance_before,
          balance_after: t.balance_after,
          remark: t.remark || '',
          created_by_name: t.created_by_name || '',
          created_at: formatDateTime(t.created_at)
        });
      });

      const totalUsed = budgets.reduce((sum, b) => sum + b.posted_amount, 0);
      const totalFrozen = budgets.reduce((sum, b) => sum + b.frozen_amount, 0);
      const totalAvailable = budgets.reduce((sum, b) => sum + b.available_amount, 0);
      const totalBudget = budgets.reduce((sum, b) => sum + b.total_amount, 0);

      const summarySheet = workbook.addWorksheet('汇总');
      summarySheet.columns = [
        { header: '项目', key: 'item', width: 30 },
        { header: '金额', key: 'amount', width: 20, numFmt: '#,##0.00' },
        { header: '占比', key: 'percentage', width: 15, numFmt: '0.00%' }
      ];

      summarySheet.addRow({ item: '预算总额', amount: totalBudget, percentage: 1 });
      summarySheet.addRow({ item: '已入账金额', amount: totalUsed, percentage: totalBudget > 0 ? totalUsed / totalBudget : 0 });
      summarySheet.addRow({ item: '冻结金额', amount: totalFrozen, percentage: totalBudget > 0 ? totalFrozen / totalBudget : 0 });
      summarySheet.addRow({ item: '可用余额', amount: totalAvailable, percentage: totalBudget > 0 ? totalAvailable / totalBudget : 0 });

      budgetSheet.getRow(1).font = { bold: true };
      transactionSheet.getRow(1).font = { bold: true };
      summarySheet.getRow(1).font = { bold: true };

      budgetSheet.getColumn('total_amount').font = { bold: true };
      summarySheet.getColumn('amount').font = { bold: true };

    } else if (type === 'expense') {
      let whereClauses = [];
      let params = [];

      if (exportDepartment) {
        whereClauses.push('er.department = ?');
        params.push(exportDepartment);
      }

      if (startDate) {
        whereClauses.push('er.expense_date >= ?');
        params.push(startDate);
      }

      if (endDate) {
        whereClauses.push('er.expense_date <= ?');
        params.push(endDate);
      }

      const whereSql = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : '';

      const reports = await allAsync(`
        SELECT er.*, u.name as user_name, ca.name as current_approver_name
        FROM expense_reports er
        LEFT JOIN users u ON er.user_id = u.id
        LEFT JOIN users ca ON er.current_approver_id = ca.id
        ${whereSql}
        ORDER BY er.expense_date DESC, er.created_at DESC
      `, params);

      const reportIds = reports.map(r => r.id);
      const itemsSql = reportIds.length > 0
        ? `WHERE ei.report_id IN (${reportIds.join(',')})`
        : '';

      const items = await allAsync(`
        SELECT ei.*, b.department as budget_department, b.category as budget_category
        FROM expense_items ei
        LEFT JOIN budgets b ON ei.budget_id = b.id
        ${itemsSql}
        ORDER BY ei.report_id, ei.created_at
      `);

      const expenseSheet = workbook.addWorksheet('报销明细');
      expenseSheet.columns = [
        { header: '报销单号', key: 'report_no', width: 20 },
        { header: '标题', key: 'title', width: 30 },
        { header: '申请人', key: 'user_name', width: 12 },
        { header: '部门', key: 'department', width: 15 },
        { header: '报销日期', key: 'expense_date', width: 12 },
        { header: '总金额', key: 'total_amount', width: 15, numFmt: '#,##0.00' },
        { header: '状态', key: 'status', width: 12 },
        { header: '当前审批人', key: 'current_approver_name', width: 12 },
        { header: '描述', key: 'description', width: 30 },
        { header: '创建时间', key: 'created_at', width: 20 }
      ];

      reports.forEach(r => {
        expenseSheet.addRow({
          report_no: r.report_no,
          title: r.title,
          user_name: r.user_name,
          department: r.department,
          expense_date: formatDate(r.expense_date),
          total_amount: r.total_amount,
          status: getStatusText(r.status),
          current_approver_name: r.current_approver_name || '',
          description: r.description || '',
          created_at: formatDateTime(r.created_at)
        });
      });

      const itemSheet = workbook.addWorksheet('报销项明细');
      itemSheet.columns = [
        { header: '报销单号', key: 'report_no', width: 20 },
        { header: '预算部门', key: 'budget_department', width: 15 },
        { header: '预算类别', key: 'budget_category', width: 15 },
        { header: '费用类别', key: 'category', width: 15 },
        { header: '金额', key: 'amount', width: 15, numFmt: '#,##0.00' },
        { header: '描述', key: 'description', width: 30 }
      ];

      const reportNoMap = new Map(reports.map(r => [r.id, r.report_no]));
      items.forEach(item => {
        itemSheet.addRow({
          report_no: reportNoMap.get(item.report_id) || '',
          budget_department: item.budget_department || '',
          budget_category: item.budget_category || '',
          category: item.category,
          amount: item.amount,
          description: item.description || ''
        });
      });

      const totalPosted = reports.filter(r => r.status === 'posted')
        .reduce((sum, r) => sum + r.total_amount, 0);
      const totalPending = reports.filter(r => r.status === 'pending_manager' || r.status === 'pending_finance')
        .reduce((sum, r) => sum + r.total_amount, 0);
      const totalRejected = reports.filter(r => r.status === 'manager_rejected' || r.status === 'finance_rejected')
        .reduce((sum, r) => sum + r.total_amount, 0);
      const totalReturned = reports.filter(r => r.status === 'returned')
        .reduce((sum, r) => sum + r.total_amount, 0);
      const totalDraft = reports.filter(r => r.status === 'draft')
        .reduce((sum, r) => sum + r.total_amount, 0);

      const summarySheet = workbook.addWorksheet('汇总');
      summarySheet.columns = [
        { header: '项目', key: 'item', width: 30 },
        { header: '金额', key: 'amount', width: 20, numFmt: '#,##0.00' },
        { header: '份数', key: 'count', width: 15 }
      ];

      summarySheet.addRow({ item: '报销单总数', amount: '', count: reports.length });
      summarySheet.addRow({ item: '已入账金额', amount: totalPosted, count: reports.filter(r => r.status === 'posted').length });
      summarySheet.addRow({ item: '待审批金额', amount: totalPending, count: reports.filter(r => r.status === 'pending_manager' || r.status === 'pending_finance').length });
      summarySheet.addRow({ item: '已拒绝金额', amount: totalRejected, count: reports.filter(r => r.status === 'manager_rejected' || r.status === 'finance_rejected').length });
      summarySheet.addRow({ item: '退回修改金额', amount: totalReturned, count: reports.filter(r => r.status === 'returned').length });
      summarySheet.addRow({ item: '草稿金额', amount: totalDraft, count: reports.filter(r => r.status === 'draft').length });

      expenseSheet.getRow(1).font = { bold: true };
      itemSheet.getRow(1).font = { bold: true };
      summarySheet.getRow(1).font = { bold: true };

      expenseSheet.getColumn('total_amount').font = { bold: true };
      itemSheet.getColumn('amount').font = { bold: true };
      summarySheet.getColumn('amount').font = { bold: true };
    }

    await runAsync(
      'INSERT INTO audit_logs (user_id, action, target_type, new_value, ip_address) VALUES (?, ?, ?, ?, ?)',
      [userId, 'export_report', type, JSON.stringify({ type, department: exportDepartment, year, startDate, endDate }), req.ip]
    );

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    const fileName = type === 'budget'
      ? `预算账本_${exportDepartment || '全部'}_${year || ''}.xlsx`
      : `报销明细_${exportDepartment || '全部'}_${startDate || ''}_${endDate || ''}.xlsx`.replace(/_+/g, '_');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`);

    await workbook.xlsx.write(res);
    res.end();

  } catch (err) {
    console.error('导出报表错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '导出报表失败: ' + err.message
    });
  }
});

router.get('/audit-logs', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const { action, targetType, userId, startDate, endDate, page, pageSize } = req.query;
    const { limit, offset, currentPage } = pagination(page, pageSize);

    let whereClauses = [];
    let params = [];

    if (action) {
      whereClauses.push('al.action = ?');
      params.push(action);
    }

    if (targetType) {
      whereClauses.push('al.target_type = ?');
      params.push(targetType);
    }

    if (userId) {
      whereClauses.push('al.user_id = ?');
      params.push(userId);
    }

    if (startDate) {
      whereClauses.push('al.created_at >= ?');
      params.push(startDate);
    }

    if (endDate) {
      whereClauses.push('al.created_at <= ?');
      params.push(endDate + ' 23:59:59');
    }

    const whereSql = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : '';

    const { total } = await getAsync(`SELECT COUNT(*) as total FROM audit_logs al ${whereSql}`, params);

    const logs = await allAsync(`
      SELECT al.*, u.name as user_name
      FROM audit_logs al
      LEFT JOIN users u ON al.user_id = u.id
      ${whereSql}
      ORDER BY al.created_at DESC
      LIMIT ? OFFSET ?
    `, [...params, limit, offset]);

    const formattedLogs = logs.map(log => ({
      id: log.id,
      userId: log.user_id,
      userName: log.user_name || '',
      action: log.action,
      targetType: log.target_type,
      targetId: log.target_id,
      reportNo: log.report_no,
      oldValue: log.old_value ? JSON.parse(log.old_value) : null,
      newValue: log.new_value ? JSON.parse(log.new_value) : null,
      ipAddress: log.ip_address,
      createdAt: formatDateTime(log.created_at)
    }));

    const actions = (await allAsync('SELECT DISTINCT action FROM audit_logs ORDER BY action')).map(a => a.action);
    const targetTypes = (await allAsync('SELECT DISTINCT target_type FROM audit_logs WHERE target_type IS NOT NULL ORDER BY target_type')).map(t => t.target_type);

    res.json({
      success: true,
      data: {
        list: formattedLogs,
        pagination: {
          total,
          page: currentPage,
          pageSize: limit,
          totalPages: Math.ceil(total / limit)
        },
        filters: {
          actions,
          targetTypes
        }
      },
      message: '获取成功'
    });
  } catch (err) {
    console.error('获取审计日志错误:', err);
    res.status(500).json({
      success: false,
      data: null,
      message: '获取审计日志失败: ' + err.message
    });
  }
});

module.exports = router;
