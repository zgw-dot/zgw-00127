import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/useAuthStore'
import { useToast } from '../components/Toast'
import { expensesApi, approvalsApi } from '../api/client'
import type { ExpenseReport, Attachment, Approval } from '../types'
import { formatCurrency, formatDate, formatDateTime, formatStatus, getStatusColor, formatApprovalType, formatApprovalStatus } from '../utils/formatters'
import {
  ArrowLeft,
  Edit2,
  Trash2,
  Send,
  CheckCircle,
  XCircle,
  Undo2,
  Paperclip,
  Loader2,
  User,
  Clock,
  FileText,
  AlertTriangle
} from 'lucide-react'

export default function ExpenseDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const { showToast } = useToast()
  const [loading, setLoading] = useState(true)
  const [report, setReport] = useState<ExpenseReport | null>(null)
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [approvals, setApprovals] = useState<Approval[]>([])
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [showApprovalModal, setShowApprovalModal] = useState<null | 'approve' | 'reject' | 'return'>(null)
  const [approvalComment, setApprovalComment] = useState('')

  useEffect(() => {
    fetchData()
  }, [id])

  const fetchData = async () => {
    if (!id) return
    setLoading(true)
    try {
      const [expenseRes, attRes] = await Promise.all([
        expensesApi.getExpenseById(Number(id)),
        expensesApi.getAttachments(Number(id)).catch(() => ({ success: true, data: [] } as any)),
      ])

      if (!expenseRes.success || !expenseRes.data) {
        showToast({ type: 'error', message: expenseRes.message || '获取报销单失败' })
        navigate('/expenses')
        return
      }

      setReport(expenseRes.data)
      if (expenseRes.data.approvals) {
        setApprovals(expenseRes.data.approvals)
      }
      if (attRes.success && attRes.data) {
        setAttachments(attRes.data as Attachment[])
      }
    } catch (err: any) {
      showToast({ type: 'error', message: err.message || '加载失败' })
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async () => {
    if (!id || !report) return
    if (!window.confirm('确定要删除这笔报销单吗？此操作不可撤销。')) return
    setActionLoading('delete')
    try {
      const res = await expensesApi.deleteExpense(Number(id))
      if (res.success) {
        showToast({ type: 'success', message: '删除成功' })
        navigate('/expenses')
      } else {
        showToast({ type: 'error', message: res.message || '删除失败' })
      }
    } catch (err: any) {
      showToast({ type: 'error', message: err.response?.data?.message || err.message || '删除失败' })
    } finally {
      setActionLoading(null)
    }
  }

  const handleSubmit = async () => {
    if (!id || !report) return
    setActionLoading('submit')
    try {
      const res = report.status === 'returned'
        ? await expensesApi.resubmitExpense(Number(id))
        : await expensesApi.submitExpense(Number(id))
      if (res.success) {
        showToast({ type: 'success', message: report.status === 'returned' ? '重新提交成功' : '提交成功' })
        fetchData()
      } else {
        showToast({ type: 'error', message: res.message || '提交失败' })
      }
    } catch (err: any) {
      showToast({ type: 'error', message: err.response?.data?.message || err.message || '提交失败' })
    } finally {
      setActionLoading(null)
    }
  }

  const handleApprovalAction = async () => {
    if (!id || !showApprovalModal) return
    if ((showApprovalModal === 'reject' || showApprovalModal === 'return') && !approvalComment.trim()) {
      showToast({ type: 'warning', message: '请填写审批意见' })
      return
    }
    setActionLoading(showApprovalModal)
    try {
      let res
      if (showApprovalModal === 'approve') {
        res = await approvalsApi.approveExpense(Number(id), { comment: approvalComment.trim() || undefined })
      } else if (showApprovalModal === 'reject') {
        res = await approvalsApi.rejectExpense(Number(id), { comment: approvalComment.trim() })
      } else {
        res = await approvalsApi.returnExpense(Number(id), { comment: approvalComment.trim() })
      }
      if (res.success) {
        showToast({ type: 'success', message: '操作成功' })
        setShowApprovalModal(null)
        setApprovalComment('')
        fetchData()
      } else {
        showToast({ type: 'error', message: res.message || '操作失败' })
      }
    } catch (err: any) {
      showToast({ type: 'error', message: err.response?.data?.message || err.message || '操作失败' })
    } finally {
      setActionLoading(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
      </div>
    )
  }

  if (!report) return null

  const isOwner = user?.id === report.userId
  const canEdit = isOwner && (report.status === 'draft' || report.status === 'returned')
  const canDelete = isOwner && report.status === 'draft'
  const canSubmit = isOwner && (report.status === 'draft' || report.status === 'returned')
  const isManagerApprover = user?.role === 'manager' && report.status === 'pending_manager' && user.department === report.department && user.id !== report.userId
  const isFinanceApprover = user?.role === 'finance' && report.status === 'pending_finance' && user.id !== report.userId

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center">
          <button
            onClick={() => navigate(-1)}
            className="mr-4 p-2 rounded-lg text-gray-500 hover:bg-gray-100 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">报销单详情</h1>
            <p className="mt-1 text-sm text-gray-500">单号：{report.reportNo}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <button
              onClick={() => navigate(`/expenses/${id}/edit`)}
              className="inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium text-gray-700 bg-white rounded-lg hover:bg-gray-50 transition-colors"
            >
              <Edit2 className="w-4 h-4 mr-2" />
              编辑
            </button>
          )}
          {canDelete && (
            <button
              onClick={handleDelete}
              disabled={actionLoading === 'delete'}
              className="inline-flex items-center px-4 py-2 border border-red-300 text-sm font-medium text-red-700 bg-white rounded-lg hover:bg-red-50 transition-colors disabled:opacity-50"
            >
              {actionLoading === 'delete' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Trash2 className="w-4 h-4 mr-2" />}
              删除
            </button>
          )}
          {canSubmit && (
            <button
              onClick={handleSubmit}
              disabled={actionLoading === 'submit'}
              className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shadow-sm disabled:opacity-50"
            >
              {actionLoading === 'submit' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
              {report.status === 'returned' ? '重新提交' : '提交审批'}
            </button>
          )}
          {isManagerApprover && (
            <>
              <button
                onClick={() => { setShowApprovalModal('approve'); setApprovalComment('') }}
                disabled={!!actionLoading}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 transition-colors shadow-sm disabled:opacity-50"
              >
                <CheckCircle className="w-4 h-4 mr-2" />
                通过
              </button>
              <button
                onClick={() => { setShowApprovalModal('return'); setApprovalComment('') }}
                disabled={!!actionLoading}
                className="inline-flex items-center px-4 py-2 border border-orange-300 text-sm font-medium text-orange-700 bg-white rounded-lg hover:bg-orange-50 transition-colors disabled:opacity-50"
              >
                <Undo2 className="w-4 h-4 mr-2" />
                退回
              </button>
              <button
                onClick={() => { setShowApprovalModal('reject'); setApprovalComment('') }}
                disabled={!!actionLoading}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors shadow-sm disabled:opacity-50"
              >
                <XCircle className="w-4 h-4 mr-2" />
                拒绝
              </button>
            </>
          )}
          {isFinanceApprover && (
            <>
              <button
                onClick={() => { setShowApprovalModal('approve'); setApprovalComment('') }}
                disabled={!!actionLoading}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 transition-colors shadow-sm disabled:opacity-50"
              >
                <CheckCircle className="w-4 h-4 mr-2" />
                通过入账
              </button>
              <button
                onClick={() => { setShowApprovalModal('reject'); setApprovalComment('') }}
                disabled={!!actionLoading}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors shadow-sm disabled:opacity-50"
              >
                <XCircle className="w-4 h-4 mr-2" />
                拒绝
              </button>
            </>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-5 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">{report.title}</h2>
            {report.description && (
              <p className="mt-1 text-sm text-gray-500">{report.description}</p>
            )}
          </div>
          <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(report.status)}`}>
            {formatStatus(report.status)}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-gray-100">
          <div className="bg-white px-6 py-4">
            <p className="text-xs text-gray-500 uppercase tracking-wide">申请人</p>
            <p className="mt-1 text-sm font-medium text-gray-900">{report.userName}</p>
          </div>
          <div className="bg-white px-6 py-4">
            <p className="text-xs text-gray-500 uppercase tracking-wide">部门</p>
            <p className="mt-1 text-sm font-medium text-gray-900">{report.department || '-'}</p>
          </div>
          <div className="bg-white px-6 py-4">
            <p className="text-xs text-gray-500 uppercase tracking-wide">报销日期</p>
            <p className="mt-1 text-sm font-medium text-gray-900">{formatDate(report.expenseDate)}</p>
          </div>
          <div className="bg-white px-6 py-4">
            <p className="text-xs text-gray-500 uppercase tracking-wide">总金额</p>
            <p className="mt-1 text-lg font-bold text-indigo-600">{formatCurrency(report.totalAmount)}</p>
          </div>
        </div>

        <div className="px-6 py-5 border-t border-gray-100">
          <h3 className="text-base font-semibold text-gray-900 mb-4 flex items-center">
            <FileText className="w-4 h-4 mr-2 text-gray-400" />
            费用明细
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-50">
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">预算科目</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">类别</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">金额</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">描述</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {report.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {item.budgetDepartment ? `${item.budgetDepartment} - ` : ''}
                      {item.budgetCategory || '-'}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">{item.category}</td>
                    <td className="px-4 py-3 text-sm font-medium text-gray-900">{formatCurrency(item.amount)}</td>
                    <td className="px-4 py-3 text-sm text-gray-500">{item.description || '-'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-gray-50">
                  <td colSpan={2} className="px-4 py-3 text-right text-sm font-medium text-gray-700">合计</td>
                  <td className="px-4 py-3 text-base font-bold text-gray-900">{formatCurrency(report.totalAmount)}</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {attachments.length > 0 && (
          <div className="px-6 py-5 border-t border-gray-100">
            <h3 className="text-base font-semibold text-gray-900 mb-4 flex items-center">
              <Paperclip className="w-4 h-4 mr-2 text-gray-400" />
              附件 ({attachments.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {attachments.map((att) => (
                <div key={att.id} className="flex items-center p-3 bg-gray-50 rounded-lg border border-gray-100">
                  <div className="w-10 h-10 rounded-lg bg-white border border-gray-200 flex items-center justify-center mr-3 flex-shrink-0">
                    <Paperclip className="w-5 h-5 text-gray-400" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-900 truncate">{att.originalName}</p>
                    <p className="text-xs text-gray-500">{formatDateTime(att.createdAt)}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="px-6 py-5 border-t border-gray-100">
          <h3 className="text-base font-semibold text-gray-900 mb-4 flex items-center">
            <Clock className="w-4 h-4 mr-2 text-gray-400" />
            审批流程
          </h3>
          <ol className="relative border-l-2 border-gray-200 ml-3 space-y-6">
            <li className="ml-6">
              <span className="absolute -left-[9px] w-4 h-4 rounded-full bg-green-500 flex items-center justify-center">
                <User className="w-2.5 h-2.5 text-white" />
              </span>
              <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                <p className="text-sm font-medium text-gray-900">{report.userName} 提交申请</p>
                <p className="text-xs text-gray-500">{formatDateTime(report.createdAt)}</p>
              </div>
            </li>

            {approvals.map((approval) => (
              <li key={approval.id} className="ml-6">
                <span className={`absolute -left-[9px] w-4 h-4 rounded-full flex items-center justify-center ${
                  approval.status === 'approved' ? 'bg-green-500' :
                  approval.status === 'rejected' ? 'bg-red-500' :
                  approval.status === 'returned' ? 'bg-orange-500' :
                  'bg-yellow-500'
                }`}>
                  {approval.status === 'pending' ? (
                    <Clock className="w-2.5 h-2.5 text-white" />
                  ) : approval.status === 'rejected' || approval.status === 'returned' ? (
                    <XCircle className="w-2.5 h-2.5 text-white" />
                  ) : (
                    <CheckCircle className="w-2.5 h-2.5 text-white" />
                  )}
                </span>
                <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                  <p className="text-sm font-medium text-gray-900">
                    {approval.approverName} - {formatApprovalType(approval.approvalType)}
                    <span className={`ml-2 px-2 py-0.5 rounded text-xs font-medium ${
                      approval.status === 'approved' ? 'bg-green-100 text-green-700' :
                      approval.status === 'rejected' ? 'bg-red-100 text-red-700' :
                      approval.status === 'returned' ? 'bg-orange-100 text-orange-700' :
                      'bg-yellow-100 text-yellow-700'
                    }`}>
                      {formatApprovalStatus(approval.status)}
                    </span>
                  </p>
                  {approval.approvedAt && (
                    <p className="text-xs text-gray-500">{formatDateTime(approval.approvedAt)}</p>
                  )}
                </div>
                {approval.comment && (
                  <div className="mt-2 p-3 bg-gray-50 rounded-lg border border-gray-100">
                    <p className="text-sm text-gray-700">{approval.comment}</p>
                  </div>
                )}
              </li>
            ))}

            {(report.status === 'pending_manager' || report.status === 'pending_finance') && (
              <li className="ml-6">
                <span className="absolute -left-[9px] w-4 h-4 rounded-full bg-yellow-500 flex items-center justify-center animate-pulse">
                  <Clock className="w-2.5 h-2.5 text-white" />
                </span>
                <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                  <p className="text-sm font-medium text-gray-900">
                    等待 {report.status === 'pending_manager' ? '主管' : '财务'} 审批
                  </p>
                </div>
              </li>
            )}
          </ol>
        </div>
      </div>

      {showApprovalModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-gray-100">
              <h3 className="text-lg font-semibold text-gray-900">
                {showApprovalModal === 'approve' && (
                  <span className="flex items-center">
                    <CheckCircle className="w-5 h-5 text-green-600 mr-2" />
                    审批通过
                  </span>
                )}
                {showApprovalModal === 'reject' && (
                  <span className="flex items-center">
                    <XCircle className="w-5 h-5 text-red-600 mr-2" />
                    拒绝报销
                  </span>
                )}
                {showApprovalModal === 'return' && (
                  <span className="flex items-center">
                    <AlertTriangle className="w-5 h-5 text-orange-600 mr-2" />
                    退回修改
                  </span>
                )}
              </h3>
            </div>
            <div className="px-6 py-4">
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                审批意见 {(showApprovalModal === 'reject' || showApprovalModal === 'return') && <span className="text-red-500">*</span>}
              </label>
              <textarea
                rows={4}
                value={approvalComment}
                onChange={(e) => setApprovalComment(e.target.value)}
                className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 resize-none"
                placeholder={showApprovalModal === 'approve' ? '请输入审批意见（可选）' : '请填写原因'}
              />
            </div>
            <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-end gap-3">
              <button
                onClick={() => { setShowApprovalModal(null); setApprovalComment('') }}
                className="px-4 py-2 border border-gray-300 text-sm font-medium text-gray-700 bg-white rounded-lg hover:bg-gray-50 transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleApprovalAction}
                disabled={!!actionLoading}
                className={`inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium text-white rounded-lg transition-colors shadow-sm disabled:opacity-50 ${
                  showApprovalModal === 'approve' ? 'bg-green-600 hover:bg-green-700' :
                  showApprovalModal === 'reject' ? 'bg-red-600 hover:bg-red-700' :
                  'bg-orange-600 hover:bg-orange-700'
                }`}
              >
                {actionLoading === showApprovalModal && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                确认
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
