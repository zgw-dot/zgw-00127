import type { ExpenseReportStatus, UserRole } from '../types'

export function formatDate(dateString: string | null | undefined): string {
  if (!dateString) return '-'
  const d = new Date(dateString)
  if (isNaN(d.getTime())) return '-'
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function formatDateTime(dateString: string | null | undefined): string {
  if (!dateString) return '-'
  const d = new Date(dateString)
  if (isNaN(d.getTime())) return '-'
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const hours = String(d.getHours()).padStart(2, '0')
  const minutes = String(d.getMinutes()).padStart(2, '0')
  const seconds = String(d.getSeconds()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`
}

export function formatCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || isNaN(amount)) return '-'
  return `¥${amount.toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function formatStatus(status: ExpenseReportStatus | string | null | undefined): string {
  if (!status) return '-'
  const statusMap: Record<string, string> = {
    draft: '草稿',
    pending_manager: '待主管审批',
    pending_finance: '待财务复核',
    posted: '已入账',
    manager_rejected: '主管拒绝',
    finance_rejected: '财务拒绝',
    returned: '退回修改',
  }
  return statusMap[status] || status
}

export function formatRole(role: UserRole | string | null | undefined): string {
  if (!role) return '-'
  const roleMap: Record<string, string> = {
    admin: '系统管理员',
    manager: '部门主管',
    finance: '财务',
    user: '员工',
  }
  return roleMap[role] || role
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  if (i >= sizes.length) return `${bytes} B`
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

export function getStatusColor(status: ExpenseReportStatus | string | null | undefined): string {
  if (!status) return 'bg-gray-100 text-gray-800'
  const colorMap: Record<string, string> = {
    draft: 'bg-gray-100 text-gray-800',
    pending_manager: 'bg-yellow-100 text-yellow-800',
    pending_finance: 'bg-blue-100 text-blue-800',
    posted: 'bg-green-100 text-green-800',
    manager_rejected: 'bg-red-100 text-red-800',
    finance_rejected: 'bg-red-100 text-red-800',
    returned: 'bg-orange-100 text-orange-800',
  }
  return colorMap[status] || 'bg-gray-100 text-gray-800'
}

export function formatTransactionType(type: string | null | undefined): string {
  if (!type) return '-'
  const typeMap: Record<string, string> = {
    freeze: '冻结',
    unfreeze: '释放',
    reverse_freeze: '释放',
    post: '入账',
    reject: '拒绝退回',
  }
  return typeMap[type] || type
}

export function formatApprovalType(type: string | null | undefined): string {
  if (!type) return '-'
  const typeMap: Record<string, string> = {
    manager: '主管审批',
    finance: '财务复核',
  }
  return typeMap[type] || type
}

export function formatApprovalStatus(status: string | null | undefined): string {
  if (!status) return '-'
  const statusMap: Record<string, string> = {
    pending: '待处理',
    approved: '已通过',
    rejected: '已拒绝',
    returned: '已退回',
  }
  return statusMap[status] || status
}
