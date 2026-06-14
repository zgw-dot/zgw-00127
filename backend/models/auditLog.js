const { runAsync, getAsync, allAsync } = require('../config/database');

class AuditLog {
  static async logAction(userId, action, targetType, targetId, reportNo, oldValue, newValue, ip) {
    const oldValueStr = oldValue !== undefined && oldValue !== null 
      ? (typeof oldValue === 'object' ? JSON.stringify(oldValue) : String(oldValue)) 
      : null;
    
    const newValueStr = newValue !== undefined && newValue !== null 
      ? (typeof newValue === 'object' ? JSON.stringify(newValue) : String(newValue)) 
      : null;
    
    const result = await runAsync(`
      INSERT INTO audit_logs (user_id, action, target_type, target_id, report_no, old_value, new_value, ip_address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [userId, action, targetType, targetId, reportNo, oldValueStr, newValueStr, ip]);
    
    return result.lastID;
  }

  static async getLogs(filters = {}, page = 1, pageSize = 20) {
    const { limit, offset } = require('../utils/helpers').pagination(page, pageSize);
    
    const conditions = [];
    const params = [];
    
    if (filters.userId) {
      conditions.push('user_id = ?');
      params.push(filters.userId);
    }
    if (filters.action) {
      conditions.push('action = ?');
      params.push(filters.action);
    }
    if (filters.targetType) {
      conditions.push('target_type = ?');
      params.push(filters.targetType);
    }
    if (filters.reportNo) {
      conditions.push('report_no = ?');
      params.push(filters.reportNo);
    }
    if (filters.startDate) {
      conditions.push('created_at >= ?');
      params.push(filters.startDate);
    }
    if (filters.endDate) {
      conditions.push('created_at <= ?');
      params.push(filters.endDate);
    }
    
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    
    const { total } = await getAsync(`
      SELECT COUNT(*) as total FROM audit_logs ${whereClause}
    `, params);
    
    const logs = await allAsync(`
      SELECT al.*, u.name as user_name
      FROM audit_logs al
      LEFT JOIN users u ON al.user_id = u.id
      ${whereClause}
      ORDER BY al.created_at DESC
      LIMIT ? OFFSET ?
    `, [...params, limit, offset]);
    
    return {
      list: logs,
      total,
      page: parseInt(page, 10) || 1,
      pageSize: limit
    };
  }

  static async getLogById(id) {
    return await getAsync(`
      SELECT al.*, u.name as user_name
      FROM audit_logs al
      LEFT JOIN users u ON al.user_id = u.id
      WHERE al.id = ?
    `, [id]);
  }
}

module.exports = AuditLog;
