const { runAsync, getAsync, allAsync, executeTransaction } = require('../config/database');
const { generateReportNo, formatDate } = require('../utils/helpers');
const AuditLog = require('./auditLog');
const Budget = require('./budget');
const Approval = require('./approval');
const Attachment = require('./attachment');

const STATUS_TRANSITIONS = {
  'draft': ['pending_manager', 'deleted'],
  'pending_manager': ['pending_finance', 'manager_rejected', 'returned'],
  'pending_finance': ['posted', 'finance_rejected'],
  'posted': [],
  'manager_rejected': [],
  'finance_rejected': [],
  'returned': ['draft']
};

class ExpenseReport {
  static canTransition(currentStatus, nextStatus) {
    const allowed = STATUS_TRANSITIONS[currentStatus] || [];
    return allowed.includes(nextStatus);
  }

  static async create(data, ip = null) {
    const { title, user_id, department, expense_date, description, items = [] } = data;
    
    const report_no = await generateReportNo();
    const total_amount = items.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
    
    return await executeTransaction(async ({ runAsync, getAsync }) => {
      const result = await runAsync(`
        INSERT INTO expense_reports (report_no, title, user_id, department, total_amount, expense_date, description, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'draft')
      `, [report_no, title, user_id, department, total_amount, formatDate(expense_date), description]);
      
      const reportId = result.lastID;
      
      if (items && items.length > 0) {
        for (const item of items) {
          await runAsync(`
            INSERT INTO expense_items (report_id, budget_id, category, amount, description)
            VALUES (?, ?, ?, ?, ?)
          `, [reportId, item.budget_id, item.category, item.amount, item.description]);
        }
      }
      
      await AuditLog.logAction(
        user_id,
        'create_report',
        'expense_report',
        reportId,
        report_no,
        null,
        { report_no, title, total_amount, items_count: items.length },
        ip
      );
      
      return this.getById(reportId);
    });
  }

  static async getById(id) {
    const report = await getAsync(`
      SELECT er.*, u.name as user_name, u.department as user_department,
             cu.name as current_approver_name
      FROM expense_reports er
      LEFT JOIN users u ON er.user_id = u.id
      LEFT JOIN users cu ON er.current_approver_id = cu.id
      WHERE er.id = ?
    `, [id]);
    
    if (report) {
      report.items = await this.getItems(id);
    }
    return report;
  }

  static async getByNo(reportNo) {
    const report = await getAsync(`
      SELECT er.*, u.name as user_name, u.department as user_department,
             cu.name as current_approver_name
      FROM expense_reports er
      LEFT JOIN users u ON er.user_id = u.id
      LEFT JOIN users cu ON er.current_approver_id = cu.id
      WHERE er.report_no = ?
    `, [reportNo]);
    
    if (report) {
      report.items = await this.getItems(report.id);
    }
    return report;
  }

  static async getItems(reportId) {
    return await allAsync(`
      SELECT ei.*, b.department as budget_department, b.category as budget_category, b.year as budget_year
      FROM expense_items ei
      LEFT JOIN budgets b ON ei.budget_id = b.id
      WHERE ei.report_id = ?
      ORDER BY ei.id
    `, [reportId]);
  }

  static async getReportsByUser(userId, filters = {}, page = 1, pageSize = 20) {
    const { limit, offset } = require('../utils/helpers').pagination(page, pageSize);
    
    const conditions = ['er.user_id = ?'];
    const params = [userId];
    
    if (filters.status) {
      conditions.push('er.status = ?');
      params.push(filters.status);
    }
    if (filters.startDate) {
      conditions.push('er.expense_date >= ?');
      params.push(filters.startDate);
    }
    if (filters.endDate) {
      conditions.push('er.expense_date <= ?');
      params.push(filters.endDate);
    }
    
    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    
    const { total } = await getAsync(`
      SELECT COUNT(*) as total FROM expense_reports er ${whereClause}
    `, params);
    
    const reports = await allAsync(`
      SELECT er.*, u.name as user_name, cu.name as current_approver_name
      FROM expense_reports er
      LEFT JOIN users u ON er.user_id = u.id
      LEFT JOIN users cu ON er.current_approver_id = cu.id
      ${whereClause}
      ORDER BY er.created_at DESC
      LIMIT ? OFFSET ?
    `, [...params, limit, offset]);
    
    return {
      list: reports,
      total,
      page: parseInt(page, 10) || 1,
      pageSize: limit
    };
  }

  static async getReportsForApproval(approverId, role, filters = {}, page = 1, pageSize = 20) {
    const { limit, offset } = require('../utils/helpers').pagination(page, pageSize);
    
    const conditions = [];
    const params = [];
    
    if (role === 'manager') {
      conditions.push("er.status = 'pending_manager'");
      conditions.push('u.department = (SELECT department FROM users WHERE id = ?)');
      params.push(approverId);
    } else if (role === 'finance') {
      conditions.push("er.status = 'pending_finance'");
    } else if (role === 'admin') {
      conditions.push("er.status IN ('pending_manager', 'pending_finance')");
    } else {
      return { list: [], total: 0, page: 1, pageSize: limit };
    }
    
    if (filters.startDate) {
      conditions.push('er.expense_date >= ?');
      params.push(filters.startDate);
    }
    if (filters.endDate) {
      conditions.push('er.expense_date <= ?');
      params.push(filters.endDate);
    }
    
    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    
    const { total } = await getAsync(`
      SELECT COUNT(*) as total FROM expense_reports er
      LEFT JOIN users u ON er.user_id = u.id
      ${whereClause}
    `, params);
    
    const reports = await allAsync(`
      SELECT er.*, u.name as user_name, u.department as user_department
      FROM expense_reports er
      LEFT JOIN users u ON er.user_id = u.id
      ${whereClause}
      ORDER BY er.created_at ASC
      LIMIT ? OFFSET ?
    `, [...params, limit, offset]);
    
    return {
      list: reports,
      total,
      page: parseInt(page, 10) || 1,
      pageSize: limit
    };
  }

  static async getAllReports(filters = {}, page = 1, pageSize = 20) {
    const { limit, offset } = require('../utils/helpers').pagination(page, pageSize);
    
    const conditions = [];
    const params = [];
    
    if (filters.status) {
      conditions.push('er.status = ?');
      params.push(filters.status);
    }
    if (filters.department) {
      conditions.push('er.department = ?');
      params.push(filters.department);
    }
    if (filters.userId) {
      conditions.push('er.user_id = ?');
      params.push(filters.userId);
    }
    if (filters.startDate) {
      conditions.push('er.expense_date >= ?');
      params.push(filters.startDate);
    }
    if (filters.endDate) {
      conditions.push('er.expense_date <= ?');
      params.push(filters.endDate);
    }
    
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    
    const { total } = await getAsync(`
      SELECT COUNT(*) as total FROM expense_reports er ${whereClause}
    `, params);
    
    const reports = await allAsync(`
      SELECT er.*, u.name as user_name, cu.name as current_approver_name
      FROM expense_reports er
      LEFT JOIN users u ON er.user_id = u.id
      LEFT JOIN users cu ON er.current_approver_id = cu.id
      ${whereClause}
      ORDER BY er.created_at DESC
      LIMIT ? OFFSET ?
    `, [...params, limit, offset]);
    
    return {
      list: reports,
      total,
      page: parseInt(page, 10) || 1,
      pageSize: limit
    };
  }

  static async update(id, data, userId, ip = null) {
    const report = await this.getById(id);
    if (!report) {
      throw new Error('报销单不存在');
    }
    
    if (report.status !== 'draft' && report.status !== 'returned') {
      throw new Error('只有草稿或退回状态的报销单可以修改');
    }
    
    return await executeTransaction(async ({ runAsync, getAsync }) => {
      const fields = [];
      const values = [];
      
      if (data.title !== undefined) {
        fields.push('title = ?');
        values.push(data.title);
      }
      if (data.expense_date !== undefined) {
        fields.push('expense_date = ?');
        values.push(formatDate(data.expense_date));
      }
      if (data.description !== undefined) {
        fields.push('description = ?');
        values.push(data.description);
      }
      if (data.department !== undefined) {
        fields.push('department = ?');
        values.push(data.department);
      }
      
      if (data.items !== undefined) {
        await runAsync('DELETE FROM expense_items WHERE report_id = ?', [id]);
        
        if (data.items && data.items.length > 0) {
          for (const item of data.items) {
            await runAsync(`
              INSERT INTO expense_items (report_id, budget_id, category, amount, description)
              VALUES (?, ?, ?, ?, ?)
            `, [id, item.budget_id, item.category, item.amount, item.description]);
          }
        }
        
        const total_amount = (data.items || []).reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
        fields.push('total_amount = ?');
        values.push(total_amount);
      }
      
      if (fields.length > 0) {
        fields.push('updated_at = CURRENT_TIMESTAMP');
        values.push(id);
        
        await runAsync(`
          UPDATE expense_reports SET ${fields.join(', ')} WHERE id = ?
        `, values);
      }
      
      await AuditLog.logAction(
        userId,
        'update_report',
        'expense_report',
        id,
        report.report_no,
        report,
        data,
        ip
      );
      
      return this.getById(id);
    });
  }

  static async updateReportStatus(id, newStatus, approverId, role, comment = '', ip = null) {
    const report = await this.getById(id);
    if (!report) {
      throw new Error('报销单不存在');
    }
    
    if (!this.canTransition(report.status, newStatus)) {
      throw new Error(`无法从 ${report.status} 状态转换到 ${newStatus} 状态`);
    }
    
    const items = await this.getItems(id);
    
    return await executeTransaction(async ({ runAsync, getAsync }) => {
      const approvalType = report.status === 'pending_manager' ? 'manager' : 
                          report.status === 'pending_finance' ? 'finance' : 
                          newStatus === 'pending_manager' ? 'submit' : 'other';
      
      if (newStatus === 'pending_manager') {
        for (const item of items) {
          await Budget.freezeBudget(report.report_no, item.budget_id, item.amount, report.user_id, ip);
        }
        
        const manager = await getAsync(`
          SELECT id FROM users WHERE department = ? AND role = 'manager' LIMIT 1
        `, [report.department]);
        
        await runAsync(`
          UPDATE expense_reports 
          SET status = ?, current_approver_id = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `, [newStatus, manager ? manager.id : null, id]);
        
        if (manager) {
          await Approval.create({
            report_id: id,
            approver_id: manager.id,
            approval_type: 'manager',
            status: 'pending',
            comment: null
          }, ip);
        }
      } else if (newStatus === 'pending_finance') {
        const latestApproval = await Approval.getLatestByReportAndType(id, 'manager');
        if (latestApproval) {
          await Approval.update(latestApproval.id, { status: 'approved', comment }, approverId, ip);
        }
        
        const finance = await getAsync(`
          SELECT id FROM users WHERE role = 'finance' LIMIT 1
        `);
        
        await runAsync(`
          UPDATE expense_reports 
          SET status = ?, current_approver_id = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `, [newStatus, finance ? finance.id : null, id]);
        
        if (finance) {
          await Approval.create({
            report_id: id,
            approver_id: finance.id,
            approval_type: 'finance',
            status: 'pending',
            comment: null
          }, ip);
        }
      } else if (newStatus === 'posted') {
        const latestApproval = await Approval.getLatestByReportAndType(id, 'finance');
        if (latestApproval) {
          await Approval.update(latestApproval.id, { status: 'approved', comment }, approverId, ip);
        }
        
        for (const item of items) {
          await Budget.postBudget(report.report_no, item.budget_id, item.amount, approverId, ip);
        }
        
        await runAsync(`
          UPDATE expense_reports 
          SET status = ?, current_approver_id = NULL, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `, [newStatus, id]);
      } else if (newStatus === 'manager_rejected' || newStatus === 'finance_rejected') {
        const latestApproval = await Approval.getLatestByReportAndType(id, approvalType);
        if (latestApproval) {
          await Approval.update(latestApproval.id, { status: 'rejected', comment }, approverId, ip);
        }
        
        for (const item of items) {
          await Budget.rejectBudget(report.report_no, item.budget_id, item.amount, approverId, ip);
        }
        
        await runAsync(`
          UPDATE expense_reports 
          SET status = ?, current_approver_id = NULL, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `, [newStatus, id]);
      } else if (newStatus === 'returned') {
        const latestApproval = await Approval.getLatestByReportAndType(id, 'manager');
        if (latestApproval) {
          await Approval.update(latestApproval.id, { status: 'returned', comment }, approverId, ip);
        }
        
        for (const item of items) {
          await Budget.unfreezeBudget(report.report_no, item.budget_id, item.amount, approverId, ip);
        }
        
        await runAsync(`
          UPDATE expense_reports 
          SET status = ?, current_approver_id = NULL, returned_count = returned_count + 1, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `, [newStatus, id]);
      } else if (newStatus === 'draft') {
        await runAsync(`
          UPDATE expense_reports 
          SET status = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `, [newStatus, id]);
      }
      
      await AuditLog.logAction(
        approverId,
        `status_change_${report.status}_to_${newStatus}`,
        'expense_report',
        id,
        report.report_no,
        { status: report.status },
        { status: newStatus, comment },
        ip
      );
      
      return this.getById(id);
    });
  }

  static async submit(id, userId, ip = null) {
    const report = await this.getById(id);
    if (!report) {
      throw new Error('报销单不存在');
    }
    
    if (report.status !== 'draft') {
      throw new Error('只有草稿状态的报销单可以提交');
    }
    
    const items = await this.getItems(id);
    if (items.length === 0) {
      throw new Error('报销单至少需要一条费用明细');
    }
    
    for (const item of items) {
      const checkResult = await Budget.checkBudgetAvailable(item.budget_id, item.amount);
      if (!checkResult.sufficient) {
        throw new Error(`预算不足: ${item.category}，可用余额: ${checkResult.available}，申请金额: ${item.amount}`);
      }
    }
    
    return this.updateReportStatus(id, 'pending_manager', userId, 'user', '', ip);
  }

  static async managerApprove(id, approverId, comment = '', ip = null) {
    return this.updateReportStatus(id, 'pending_finance', approverId, 'manager', comment, ip);
  }

  static async managerReject(id, approverId, comment = '', ip = null) {
    return this.updateReportStatus(id, 'manager_rejected', approverId, 'manager', comment, ip);
  }

  static async managerReturn(id, approverId, comment = '', ip = null) {
    return this.updateReportStatus(id, 'returned', approverId, 'manager', comment, ip);
  }

  static async financeApprove(id, approverId, comment = '', ip = null) {
    return this.updateReportStatus(id, 'posted', approverId, 'finance', comment, ip);
  }

  static async financeReject(id, approverId, comment = '', ip = null) {
    return this.updateReportStatus(id, 'finance_rejected', approverId, 'finance', comment, ip);
  }

  static async resubmit(id, userId, ip = null) {
    const report = await this.getById(id);
    if (!report) {
      throw new Error('报销单不存在');
    }
    
    if (report.status !== 'returned') {
      throw new Error('只有退回状态的报销单可以重新提交');
    }
    
    await this.updateReportStatus(id, 'draft', userId, 'user', '', ip);
    return this.updateReportStatus(id, 'pending_manager', userId, 'user', '', ip);
  }

  static async delete(id, userId, ip = null) {
    const report = await this.getById(id);
    if (!report) {
      throw new Error('报销单不存在');
    }
    
    if (report.status !== 'draft') {
      throw new Error('只有草稿状态的报销单可以删除');
    }
    
    return await executeTransaction(async ({ runAsync }) => {
      await Attachment.deleteByReportId(id, userId, ip);
      
      await runAsync('DELETE FROM expense_items WHERE report_id = ?', [id]);
      
      await runAsync('DELETE FROM approvals WHERE report_id = ?', [id]);
      
      await runAsync('DELETE FROM expense_reports WHERE id = ?', [id]);
      
      await AuditLog.logAction(
        userId,
        'delete_report',
        'expense_report',
        id,
        report.report_no,
        report,
        null,
        ip
      );
    }).then(() => true);
  }

  static async addItem(reportId, item, userId, ip = null) {
    const report = await this.getById(reportId);
    if (!report) {
      throw new Error('报销单不存在');
    }
    
    if (report.status !== 'draft' && report.status !== 'returned') {
      throw new Error('只有草稿或退回状态的报销单可以添加明细');
    }
    
    const result = await runAsync(`
      INSERT INTO expense_items (report_id, budget_id, category, amount, description)
      VALUES (?, ?, ?, ?, ?)
    `, [reportId, item.budget_id, item.category, item.amount, item.description]);
    
    await runAsync(`
      UPDATE expense_reports 
      SET total_amount = total_amount + ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [item.amount, reportId]);
    
    await AuditLog.logAction(
      userId,
      'add_report_item',
      'expense_item',
      result.lastID,
      report.report_no,
      null,
      item,
      ip
    );
    
    return this.getById(reportId);
  }

  static async updateItem(itemId, data, userId, ip = null) {
    const item = await getAsync('SELECT * FROM expense_items WHERE id = ?', [itemId]);
    
    if (!item) {
      throw new Error('费用明细不存在');
    }
    
    const report = await this.getById(item.report_id);
    if (!report) {
      throw new Error('报销单不存在');
    }
    
    if (report.status !== 'draft' && report.status !== 'returned') {
      throw new Error('只有草稿或退回状态的报销单可以修改明细');
    }
    
    return await executeTransaction(async ({ runAsync }) => {
      const fields = [];
      const values = [];
      
      if (data.budget_id !== undefined) {
        fields.push('budget_id = ?');
        values.push(data.budget_id);
      }
      if (data.category !== undefined) {
        fields.push('category = ?');
        values.push(data.category);
      }
      if (data.amount !== undefined) {
        const amountDiff = data.amount - item.amount;
        fields.push('amount = ?');
        values.push(data.amount);
        
        await runAsync(`
          UPDATE expense_reports 
          SET total_amount = total_amount + ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `, [amountDiff, item.report_id]);
      }
      if (data.description !== undefined) {
        fields.push('description = ?');
        values.push(data.description);
      }
      
      if (fields.length > 0) {
        values.push(itemId);
        
        await runAsync(`
          UPDATE expense_items SET ${fields.join(', ')} WHERE id = ?
        `, values);
      }
      
      await AuditLog.logAction(
        userId,
        'update_report_item',
        'expense_item',
        itemId,
        report.report_no,
        item,
        data,
        ip
      );
    }).then(() => this.getById(item.report_id));
  }

  static async deleteItem(itemId, userId, ip = null) {
    const item = await getAsync('SELECT * FROM expense_items WHERE id = ?', [itemId]);
    
    if (!item) {
      throw new Error('费用明细不存在');
    }
    
    const report = await this.getById(item.report_id);
    if (!report) {
      throw new Error('报销单不存在');
    }
    
    if (report.status !== 'draft' && report.status !== 'returned') {
      throw new Error('只有草稿或退回状态的报销单可以删除明细');
    }
    
    return await executeTransaction(async ({ runAsync }) => {
      await runAsync('DELETE FROM expense_items WHERE id = ?', [itemId]);
      
      await runAsync(`
        UPDATE expense_reports 
        SET total_amount = total_amount - ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [item.amount, item.report_id]);
      
      await AuditLog.logAction(
        userId,
        'delete_report_item',
        'expense_item',
        itemId,
        report.report_no,
        item,
        null,
        ip
      );
    }).then(() => this.getById(item.report_id));
  }
}

module.exports = ExpenseReport;
