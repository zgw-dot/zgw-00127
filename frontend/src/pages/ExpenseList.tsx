import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/useAuthStore'
import { useToast } from '../components/Toast'
import { expensesApi } from '../api/client'
import type { ExpenseReport, ExpenseReportStatus, PaginatedData } from '../types'
import { formatCurrency, formatDate, formatStatus, getStatusColor } from '../utils/formatters'
import {
  Plus,
  Eye,
  Edit2,
  Trash2,
  Filter,
  ChevronLeft,
  ChevronRight,
  Loader2,
  FileText
} from 'lucide-react'

const STATUS_OPTIONS: { value: ExpenseReportStatus | ''; label: string }[] = [
  { value: '', label: '全部状态' },
  { value: 'draft', label: '草稿' },
  { value: 'pending_manager', label: '待主管审批' },
  { value: 'pending_finance', label: '待财务复核' },
  { value: 'posted', label: '已入账' },
  { value: 'manager_rejected', label: '主管拒绝' },
  { value: 'finance_rejected', label: '财务拒绝' },
  { value: 'returned', label: '退回修改' },
]

export default function ExpenseList() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const { showToast } = useToast()
  const [loading, setLoading] = useState(true)
  const [expenses, setExpenses] = useState<ExpenseReport[]>([])
  const [viewType, setViewType] = useState<'mine' | 'all'>('mine')
  const [statusFilter, setStatusFilter] = useState<ExpenseReportStatus | ''>('')
  const [page, setPage] = useState(1)
  const [pageSize] = useState(10)
  const [pagination, setPagination] = useState({ total: 0, totalPages: 0 })
  const [deletingId, setDeletingId] = useState<number | null>(null)

  const isAdmin = user?.role === 'admin'

  useEffect(() => {
    fetchExpenses()
  }, [viewType, statusFilter, page])

  const fetchExpenses = async () => {
    setLoading(true)
    try {
      const params = {
        type: viewType,
        status: statusFilter || undefined,
        page,
        pageSize,
      }
      const res = await expensesApi.getExpenses(params as any)
      if (res.success && res.data) {
        const data = res.data as PaginatedData<ExpenseReport>
        setExpenses(data.list)
        setPagination({
          total: data.pagination.total,
          totalPages: data.pagination.totalPages,
        })
      }
    } catch (err: any) {
      showToast({ type: 'error', message: err.message || '加载失败' })
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (!window.confirm('确定要删除这笔报销单吗？此操作不可撤销。')) return
    setDeletingId(id)
    try {
      const res = await expensesApi.deleteExpense(id)
      if (res.success) {
        showToast({ type: 'success', message: '删除成功' })
        fetchExpenses()
      } else {
        showToast({ type: 'error', message: res.message || '删除失败' })
      }
    } catch (err: any) {
      showToast({ type: 'error', message: err.response?.data?.message || err.message || '删除失败' })
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">报销单列表</h1>
          <p className="mt-1 text-sm text-gray-500">
            {viewType === 'mine' ? '查看您提交的所有报销单' : '查看所有部门的报销单'}
          </p>
        </div>
        <Link
          to="/expenses/create"
          className="inline-flex items-center px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4 mr-2" />
          新建报销单
        </Link>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
        <div className="flex flex-col sm:flex-row gap-4">
          {isAdmin && (
            <div className="flex rounded-lg bg-gray-100 p-1">
              <button
                onClick={() => { setViewType('mine'); setPage(1) }}
                className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${
                  viewType === 'mine'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                我的
              </button>
              <button
                onClick={() => { setViewType('all'); setPage(1) }}
                className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${
                  viewType === 'all'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                全部
              </button>
            </div>
          )}

          <div className="flex items-center gap-2 sm:ml-auto">
            <Filter className="w-4 h-4 text-gray-400" />
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value as ExpenseReportStatus | ''); setPage(1) }}
              className="block w-full sm:w-48 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
          </div>
        ) : expenses.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <FileText className="w-12 h-12 text-gray-300 mx-auto mb-3" />
            <p className="text-sm text-gray-500">暂无报销单</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">单号</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">标题</th>
                    {viewType === 'all' && (
                      <>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">申请人</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">部门</th>
                      </>
                    )}
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">金额</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">状态</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">创建时间</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {expenses.map((expense) => {
                    const canEdit = expense.status === 'draft'
                    const canDelete = expense.status === 'draft'
                    const isOwner = !user || expense.userId === user.id
                    return (
                      <tr key={expense.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-indigo-600">
                          {expense.reportNo}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 max-w-xs truncate">
                          {expense.title}
                        </td>
                        {viewType === 'all' && (
                          <>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                              {expense.userName}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                              {expense.department || '-'}
                            </td>
                          </>
                        )}
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {formatCurrency(expense.totalAmount)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(expense.status)}`}>
                            {formatStatus(expense.status)}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {formatDate(expense.createdAt)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => navigate(`/expenses/${expense.id}`)}
                              className="p-1.5 text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                              title="查看详情"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {canEdit && isOwner && (
                              <button
                                onClick={() => navigate(`/expenses/${expense.id}/edit`)}
                                className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                title="编辑"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                            )}
                            {canDelete && isOwner && (
                              <button
                                onClick={() => handleDelete(expense.id)}
                                disabled={deletingId === expense.id}
                                className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                                title="删除"
                              >
                                {deletingId === expense.id ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <Trash2 className="w-4 h-4" />
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {pagination.totalPages > 1 && (
              <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between">
                <p className="text-sm text-gray-700">
                  共 <span className="font-medium">{pagination.total}</span> 条记录
                </p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPage(Math.max(1, page - 1))}
                    disabled={page === 1}
                    className="p-2 rounded-lg border border-gray-300 text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-sm text-gray-700 px-3">
                    第 {page} / {pagination.totalPages} 页
                  </span>
                  <button
                    onClick={() => setPage(Math.min(pagination.totalPages, page + 1))}
                    disabled={page === pagination.totalPages}
                    className="p-2 rounded-lg border border-gray-300 text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
