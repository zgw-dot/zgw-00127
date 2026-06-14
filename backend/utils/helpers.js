const { getAsync } = require('../config/database');

async function generateReportNo() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const datePart = `${year}${month}${day}`;
  const prefix = `BX${datePart}`;

  const result = await getAsync(
    "SELECT report_no FROM expense_reports WHERE report_no LIKE ? ORDER BY report_no DESC LIMIT 1",
    [`${prefix}%`]
  );

  let seq = 1;
  if (result) {
    const seqPart = result.report_no.slice(-6);
    seq = parseInt(seqPart, 10) + 1;
  }

  const seqStr = String(seq).padStart(6, '0');
  return `${prefix}${seqStr}`;
}

function formatDate(date) {
  if (!date) return null;
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDateTime(date) {
  if (!date) return null;
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

function getStatusText(status) {
  const statusMap = {
    'draft': '草稿',
    'pending_manager': '待主管审批',
    'pending_finance': '待财务复核',
    'posted': '已入账',
    'manager_rejected': '主管拒绝',
    'finance_rejected': '财务拒绝',
    'returned': '退回修改'
  };
  return statusMap[status] || status;
}

function getStatusColor(status) {
  const colorMap = {
    'draft': 'bg-gray-100 text-gray-800',
    'pending_manager': 'bg-yellow-100 text-yellow-800',
    'pending_finance': 'bg-blue-100 text-blue-800',
    'posted': 'bg-green-100 text-green-800',
    'manager_rejected': 'bg-red-100 text-red-800',
    'finance_rejected': 'bg-red-100 text-red-800',
    'returned': 'bg-orange-100 text-orange-800'
  };
  return colorMap[status] || 'bg-gray-100 text-gray-800';
}

function getRoleText(role) {
  const roleMap = {
    'admin': '系统管理员',
    'manager': '部门主管',
    'finance': '财务',
    'user': '员工'
  };
  return roleMap[role] || role;
}

function pagination(page, pageSize) {
  const limit = parseInt(pageSize, 10) || 10;
  const currentPage = parseInt(page, 10) || 1;
  const offset = (currentPage - 1) * limit;
  return { limit, offset, currentPage };
}

module.exports = {
  generateReportNo,
  formatDate,
  formatDateTime,
  getStatusText,
  getStatusColor,
  getRoleText,
  pagination
};
