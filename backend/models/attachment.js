const { runAsync, getAsync, allAsync } = require('../config/database');
const AuditLog = require('./auditLog');

class Attachment {
  static async create(data, ip = null) {
    const { report_id, original_name, file_name, file_path, file_size, mime_type, uploaded_by } = data;
    
    const result = await runAsync(`
      INSERT INTO attachments (report_id, original_name, file_name, file_path, file_size, mime_type, uploaded_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [report_id, original_name, file_name, file_path, file_size, mime_type, uploaded_by]);
    
    const attachmentId = result.lastID;
    
    await AuditLog.logAction(
      uploaded_by,
      'upload_attachment',
      'attachment',
      attachmentId,
      null,
      null,
      { report_id, original_name, file_name },
      ip
    );
    
    return this.getById(attachmentId);
  }

  static async getById(id) {
    return await getAsync(`
      SELECT a.*, u.name as uploaded_by_name
      FROM attachments a
      LEFT JOIN users u ON a.uploaded_by = u.id
      WHERE a.id = ?
    `, [id]);
  }

  static async getByReportId(reportId) {
    return await allAsync(`
      SELECT a.*, u.name as uploaded_by_name
      FROM attachments a
      LEFT JOIN users u ON a.uploaded_by = u.id
      WHERE a.report_id = ?
      ORDER BY a.created_at DESC
    `, [reportId]);
  }

  static async delete(id, userId, ip = null) {
    const attachment = await this.getById(id);
    if (!attachment) {
      throw new Error('附件不存在');
    }
    
    await runAsync('DELETE FROM attachments WHERE id = ?', [id]);
    
    await AuditLog.logAction(
      userId,
      'delete_attachment',
      'attachment',
      id,
      null,
      attachment,
      null,
      ip
    );
    
    return true;
  }

  static async deleteByReportId(reportId, userId, ip = null) {
    const attachments = await this.getByReportId(reportId);
    
    await runAsync('DELETE FROM attachments WHERE report_id = ?', [reportId]);
    
    for (const attachment of attachments) {
      await AuditLog.logAction(
        userId,
        'delete_attachment',
        'attachment',
        attachment.id,
        null,
        attachment,
        null,
        ip
      );
    }
    
    return true;
  }
}

module.exports = Attachment;
