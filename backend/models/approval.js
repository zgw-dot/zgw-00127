const { runAsync, getAsync, allAsync } = require('../config/database');
const AuditLog = require('./auditLog');

class Approval {
  static async create(data, ip = null) {
    const { report_id, approver_id, approval_type, status, comment } = data;
    
    const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const result = await runAsync(`
      INSERT INTO approvals (report_id, approver_id, approval_type, status, comment, approved_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `, [report_id, approver_id, approval_type, status, comment, 
      ['approved', 'rejected', 'returned'].includes(status) ? now : null]);
    
    const approvalId = result.lastID;
    
    await AuditLog.logAction(
      approver_id,
      `approval_${status}`,
      'approval',
      approvalId,
      null,
      null,
      { report_id, approval_type, status, comment },
      ip
    );
    
    return this.getById(approvalId);
  }

  static async getById(id) {
    return await getAsync(`
      SELECT a.*, u.name as approver_name
      FROM approvals a
      LEFT JOIN users u ON a.approver_id = u.id
      WHERE a.id = ?
    `, [id]);
  }

  static async getByReportId(reportId) {
    return await allAsync(`
      SELECT a.*, u.name as approver_name
      FROM approvals a
      LEFT JOIN users u ON a.approver_id = u.id
      WHERE a.report_id = ?
      ORDER BY a.created_at DESC
    `, [reportId]);
  }

  static async getByApproverId(approverId, filters = {}, page = 1, pageSize = 20) {
    const { limit, offset } = require('../utils/helpers').pagination(page, pageSize);
    
    const conditions = ['a.approver_id = ?'];
    const params = [approverId];
    
    if (filters.status) {
      conditions.push('a.status = ?');
      params.push(filters.status);
    }
    if (filters.approval_type) {
      conditions.push('a.approval_type = ?');
      params.push(filters.approval_type);
    }
    
    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    
    const { total } = await getAsync(`
      SELECT COUNT(*) as total FROM approvals a ${whereClause}
    `, params);
    
    const approvals = await allAsync(`
      SELECT a.*, u.name as approver_name, er.report_no, er.title, er.total_amount, er.status as report_status
      FROM approvals a
      LEFT JOIN users u ON a.approver_id = u.id
      LEFT JOIN expense_reports er ON a.report_id = er.id
      ${whereClause}
      ORDER BY a.created_at DESC
      LIMIT ? OFFSET ?
    `, [...params, limit, offset]);
    
    return {
      list: approvals,
      total,
      page: parseInt(page, 10) || 1,
      pageSize: limit
    };
  }

  static async getLatestByReportAndType(reportId, approvalType) {
    return await getAsync(`
      SELECT a.*, u.name as approver_name
      FROM approvals a
      LEFT JOIN users u ON a.approver_id = u.id
      WHERE a.report_id = ? AND a.approval_type = ?
      ORDER BY a.created_at DESC
      LIMIT 1
    `, [reportId, approvalType]);
  }

  static async update(id, data, userId, ip = null) {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error('审批记录不存在');
    }
    
    const fields = [];
    const values = [];
    
    if (data.status !== undefined) {
      fields.push('status = ?');
      values.push(data.status);
    }
    if (data.comment !== undefined) {
      fields.push('comment = ?');
      values.push(data.comment);
    }
    if (data.status && ['approved', 'rejected', 'returned'].includes(data.status)) {
      fields.push('approved_at = ?');
      values.push(new Date().toISOString().replace('T', ' ').substring(0, 19));
    }
    
    if (fields.length === 0) {
      return existing;
    }
    
    fields.push('created_at = created_at');
    values.push(id);
    
    await runAsync(`
      UPDATE approvals SET ${fields.join(', ')} WHERE id = ?
    `, values);
    
    await AuditLog.logAction(
      userId,
      'update_approval',
      'approval',
      id,
      null,
      existing,
      data,
      ip
    );
    
    return this.getById(id);
  }
}

module.exports = Approval;
