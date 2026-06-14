import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/useAuthStore'
import { useToast } from '../components/Toast'
import { approvalsApi } from '../api/client'
import type { ExpenseReport } from '../types'
import { formatCurrency, formatDateTime, formatStatus, getStatusColor } from '../utils/formatters'
import {
  Eye,
  CheckCircle,
  XCircle,
  Undo2,
  Loader2,
  Clock,
  AlertTriangle
} from 'lucide-react'

export default function ApprovalList() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const { showToast } = useToast()
  const [loading, setLoading] = useState(true)
  const [reports, setReports] = useState<ExpenseReport[]>([])
  const [showModal, setShowModal] = useState<null | { reportId: number; action: 'approve' | 'reject' | 'return' }>(null)
  const [comment, setComment] = useState('')
  const [actionLoading, setActionLoading] = useState(false)

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    setLoading(true)
    try {
      const res = await approvalsApi.getPendingApprovals()
      if (res.success && res.data) {
        setReports((res.data as any).list || (res.data as any) || [])
      } else {
        showToast({ type: 'error', message: res.message || '加载失败' })
      }
    } catch (err: any) {
      showToast({ type: 'error', message: err.message || '加载失败' })
    } finally {
      setLoading(false)
    }
  }

  const handleConfirm = async () => {
    if (!showModal) return
    const { reportId, action } = showModal
    if ((action === 'reject' || action === 'return') && !comment.trim()) {
      showToast({ type: 'warning', message: '请填写审批意见' })
      return
    }
    setActionLoading(true)
    try {
      let res
      if (action === 'approve') {
        res = await approvalsApi.approveExpense(reportId, { comment: comment.trim() || undefined })
      } else if (action === 'reject') {
        res = await approvalsApi.rejectExpense(reportId, { comment: comment.trim() })
      } else {
        res = await approvalsApi.returnExpense(reportId, { comment: comment.trim() })
      }
      if (res.success) {
        showToast({ type: 'success', message: '操作成功' })
        setShowModal(null)
        setComment('')
        fetchData()
      } else {
        showToast({ type: 'error', message: res.message || '操作失败' })
      }
    } catch (err: any) {
      showToast({ type: 'error', message: err.response?.data?.message || err.message || '操作失败' })
    } finally {
      setActionLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">待审批报销单</h1>
          <p className="mt-1 text-sm text-gray-500">
            {user?.role === 'manager' ? '您所在部门的待主管审批报销单' : user?.role === 'finance' ? '待财务审批报销单' : ''}
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Clock className="w-4 h-4 text-yellow-500" />
          <span className="text-gray-600">共 <strong className="text-gray-900">{reports.length}</strong> 条待处理</span>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {reports.length === 0 ? (
          <div className="py-20 text-center">
            <CheckCircle className="w-16 h-16 text-green-200 mx-auto mb-4" />
            <p className="text-gray-500">暂无待审批报销单</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">单号</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">标题</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">申请人</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">部门</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">金额</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">状态</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">提交时间</th>
                  <th className="px-6 py-4 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {reports.map((report) => (
                  <tr key={report.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-6 py-4">
                      <span className="text-sm font-mono text-gray-700">{report.reportNo}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm font-medium text-gray-900 max-w-xs truncate">{report.title}</div>
                      {report.description && (
                        <div className="text-xs text-gray-500 max-w-xs truncate mt-0.5">{report.description}</div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-gray-700">{report.userName}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-gray-600">{report.department || '-'}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm font-semibold text-gray-900">{formatCurrency(report.totalAmount)}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(report.status)}`}>
                        {formatStatus(report.status)}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-gray-500">{formatDateTime(report.createdAt)}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => navigate(`/expenses/${report.id}`)}
                          className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-indigo-600 transition-colors"
                          title="查看详情"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {user?.role === 'manager' && report.status === 'pending_manager' && (
                          <>
                            <button
                              onClick={() => { setShowModal({ reportId: report.id, action: 'approve' }); setComment('') }}
                              className="p-2 rounded-lg text-green-600 hover:bg-green-50 transition-colors"
                              title="通过"
                            >
                              <CheckCircle className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => { setShowModal({ reportId: report.id, action: 'return' }); setComment('') }}
                              className="p-2 rounded-lg text-orange-600 hover:bg-orange-50 transition-colors"
                              title="退回修改"
                            >
                              <Undo2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => { setShowModal({ reportId: report.id, action: 'reject' }); setComment('') }}
                              className="p-2 rounded-lg text-red-600 hover:bg-red-50 transition-colors"
                              title="拒绝"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        {user?.role === 'finance' && report.status === 'pending_finance' && (
                          <>
                            <button
                              onClick={() => { setShowModal({ reportId: report.id, action: 'approve' }); setComment('') }}
                              className="p-2 rounded-lg text-green-600 hover:bg-green-50 transition-colors"
                              title="通过入账"
                            >
                              <CheckCircle className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => { setShowModal({ reportId: report.id, action: 'reject' }); setComment('') }}
                              className="p-2 rounded-lg text-red-600 hover:bg-red-50 transition-colors"
                              title="拒绝"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-gray-100">
              <h3 className="text-lg font-semibold text-gray-900">
                {showModal.action === 'approve' && (
                  <span className="flex items-center">
                    <CheckCircle className="w-5 h-5 text-green-600 mr-2" />
                    审批通过
                  </span>
                )}
                {showModal.action === 'reject' && (
                  <span className="flex items-center">
                    <XCircle className="w-5 h-5 text-red-600 mr-2" />
                    拒绝报销
                  </span>
                )}
                {showModal.action === 'return' && (
                  <span className="flex items-center">
                    <AlertTriangle className="w-5 h-5 text-orange-600 mr-2" />
                    退回修改
                  </span>
                )}
              </h3>
            </div>
            <div className="px-6 py-4">
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                审批意见 {(showModal.action === 'reject' || showModal.action === 'return') && <span className="text-red-500">*</span>}
              </label>
              <textarea
                rows={4}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 resize-none"
                placeholder={showModal.action === 'approve' ? '请输入审批意见（可选）' : '请填写原因'}
              />
            </div>
            <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-end gap-3">
              <button
                onClick={() => { setShowModal(null); setComment('') }}
                className="px-4 py-2 border border-gray-300 text-sm font-medium text-gray-700 bg-white rounded-lg hover:bg-gray-50 transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleConfirm}
                disabled={actionLoading}
                className={`inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium text-white rounded-lg transition-colors shadow-sm disabled:opacity-50 ${
                  showModal.action === 'approve' ? 'bg-green-600 hover:bg-green-700' :
                  showModal.action === 'reject' ? 'bg-red-600 hover:bg-red-700' :
                  'bg-orange-600 hover:bg-orange-700'
                }`}
              >
                {actionLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                确认
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
