import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/useAuthStore'
import { useToast } from '../components/Toast'
import { expensesApi, approvalsApi } from '../api/client'
import type { ExpenseReport, ExpenseReportStatus, PaginatedData } from '../types'
import { formatCurrency, formatDate, formatStatus, getStatusColor } from '../utils/formatters'
import {
  FileText,
  CheckCircle,
  Clock,
  XCircle,
  Plus,
  AlertCircle,
  ChevronRight,
  Loader2
} from 'lucide-react'

interface Stats {
  totalCount: number
  postedAmount: number
  pendingAmount: number
  rejectedAmount: number
}

export default function Dashboard() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const { showToast } = useToast()
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<Stats>({
    totalCount: 0,
    postedAmount: 0,
    pendingAmount: 0,
    rejectedAmount: 0,
  })
  const [pendingApprovalCount, setPendingApprovalCount] = useState(0)
  const [recentExpenses, setRecentExpenses] = useState<ExpenseReport[]>([])

  const isApprover = user?.role === 'manager' || user?.role === 'finance' || user?.role === 'admin'

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    setLoading(true)
    try {
      const [mineRes, pendingRes, postedRes, rejectedRes, approvalsRes] = await Promise.all([
        expensesApi.getExpenses({ type: 'mine', pageSize: 5 }),
        expensesApi.getExpenses({ type: 'mine', status: 'pending_manager' as ExpenseReportStatus, pageSize: 100 })
          .catch(() => ({ success: true, data: { list: [], pagination: { total: 0, page: 1, pageSize: 100, totalPages: 0 } } } as any)),
        expensesApi.getExpenses({ type: 'mine', status: 'posted' as ExpenseReportStatus, pageSize: 100 })
          .catch(() => ({ success: true, data: { list: [], pagination: { total: 0, page: 1, pageSize: 100, totalPages: 0 } } } as any)),
        expensesApi.getExpenses({ type: 'mine', status: 'manager_rejected' as ExpenseReportStatus, pageSize: 100 })
          .catch(() => ({ success: true, data: { list: [], pagination: { total: 0, page: 1, pageSize: 100, totalPages: 0 } } } as any)),
        isApprover
          ? approvalsApi.getPendingApprovals({ pageSize: 1 }).catch(() => ({ success: true, data: { list: [], pagination: { total: 0 } } } as any))
          : Promise.resolve(null),
      ])

      if (mineRes.success && mineRes.data) {
        const data = mineRes.data as PaginatedData<ExpenseReport>
        setRecentExpenses(data.list)
        setStats((prev) => ({ ...prev, totalCount: data.pagination.total }))
      }

      let pendingTotal = 0
      if (pendingRes.success && pendingRes.data) {
        const list = (pendingRes.data as PaginatedData<ExpenseReport>).list
        pendingTotal = list.reduce((sum, r) => sum + r.totalAmount, 0)
      }
      const pendingFinanceRes = await expensesApi.getExpenses({ type: 'mine', status: 'pending_finance' as ExpenseReportStatus, pageSize: 100 })
        .catch(() => ({ success: true, data: { list: [] } } as any))
      if (pendingFinanceRes.success && pendingFinanceRes.data) {
        pendingTotal += (pendingFinanceRes.data as PaginatedData<ExpenseReport>).list.reduce((sum, r) => sum + r.totalAmount, 0)
      }
      setStats((prev) => ({ ...prev, pendingAmount: pendingTotal }))

      if (postedRes.success && postedRes.data) {
        const total = (postedRes.data as PaginatedData<ExpenseReport>).list.reduce((sum, r) => sum + r.totalAmount, 0)
        setStats((prev) => ({ ...prev, postedAmount: total }))
      }

      let rejectedTotal = 0
      if (rejectedRes.success && rejectedRes.data) {
        rejectedTotal = (rejectedRes.data as PaginatedData<ExpenseReport>).list.reduce((sum, r) => sum + r.totalAmount, 0)
      }
      const financeRejectedRes = await expensesApi.getExpenses({ type: 'mine', status: 'finance_rejected' as ExpenseReportStatus, pageSize: 100 })
        .catch(() => ({ success: true, data: { list: [] } } as any))
      if (financeRejectedRes.success && financeRejectedRes.data) {
        rejectedTotal += (financeRejectedRes.data as PaginatedData<ExpenseReport>).list.reduce((sum, r) => sum + r.totalAmount, 0)
      }
      setStats((prev) => ({ ...prev, rejectedAmount: rejectedTotal }))

      if (approvalsRes && approvalsRes.success && approvalsRes.data) {
        setPendingApprovalCount(approvalsRes.data.pagination.total)
      }
    } catch (err: any) {
      showToast({ type: 'error', message: err.message || '加载数据失败' })
    } finally {
      setLoading(false)
    }
  }

  const statCards = [
    {
      name: '总报销单数',
      value: stats.totalCount.toString(),
      icon: FileText,
      color: 'bg-indigo-500',
      bgLight: 'bg-indigo-50',
      textColor: 'text-indigo-600',
    },
    {
      name: '已入账金额',
      value: formatCurrency(stats.postedAmount),
      icon: CheckCircle,
      color: 'bg-green-500',
      bgLight: 'bg-green-50',
      textColor: 'text-green-600',
    },
    {
      name: '待审批金额',
      value: formatCurrency(stats.pendingAmount),
      icon: Clock,
      color: 'bg-yellow-500',
      bgLight: 'bg-yellow-50',
      textColor: 'text-yellow-600',
    },
    {
      name: '已拒绝金额',
      value: formatCurrency(stats.rejectedAmount),
      icon: XCircle,
      color: 'bg-red-500',
      bgLight: 'bg-red-50',
      textColor: 'text-red-600',
    },
  ]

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
          <h1 className="text-2xl font-bold text-gray-900">首页概览</h1>
          <p className="mt-1 text-sm text-gray-500">
            欢迎回来，{user?.name || user?.username}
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

      {isApprover && pendingApprovalCount > 0 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-10 h-10 rounded-lg bg-yellow-100 flex items-center justify-center mr-3">
              <AlertCircle className="w-5 h-5 text-yellow-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-yellow-800">
                您有 {pendingApprovalCount} 笔待审批的报销单
              </p>
              <p className="text-xs text-yellow-600 mt-0.5">请及时处理</p>
            </div>
          </div>
          <button
            onClick={() => navigate('/approvals')}
            className="inline-flex items-center px-3 py-1.5 bg-yellow-100 text-yellow-800 text-sm font-medium rounded-lg hover:bg-yellow-200 transition-colors"
          >
            去审批
            <ChevronRight className="w-4 h-4 ml-1" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((stat) => {
          const Icon = stat.icon
          return (
            <div
              key={stat.name}
              className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 hover:shadow-md transition-shadow"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-500">{stat.name}</p>
                  <p className="mt-2 text-2xl font-bold text-gray-900">{stat.value}</p>
                </div>
                <div className={`w-10 h-10 rounded-lg ${stat.bgLight} flex items-center justify-center`}>
                  <Icon className={`w-5 h-5 ${stat.textColor}`} />
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">我的最近报销单</h2>
            <Link
              to="/expenses"
              className="text-sm text-indigo-600 hover:text-indigo-700 font-medium inline-flex items-center"
            >
              查看全部
              <ChevronRight className="w-4 h-4 ml-0.5" />
            </Link>
          </div>
          {recentExpenses.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <FileText className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-sm text-gray-500">暂无报销单</p>
              <button
                onClick={() => navigate('/expenses/create')}
                className="mt-3 text-sm text-indigo-600 hover:text-indigo-700 font-medium"
              >
                创建第一笔报销单
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">单号</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">标题</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">金额</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">状态</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">创建时间</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {recentExpenses.map((expense) => (
                    <tr
                      key={expense.id}
                      onClick={() => navigate(`/expenses/${expense.id}`)}
                      className="hover:bg-gray-50 cursor-pointer transition-colors"
                    >
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-indigo-600">
                        {expense.reportNo}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 max-w-xs truncate">
                        {expense.title}
                      </td>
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">快捷操作</h2>
          <div className="space-y-3">
            <button
              onClick={() => navigate('/expenses/create')}
              className="w-full flex items-center p-4 border border-gray-200 rounded-xl hover:border-indigo-300 hover:bg-indigo-50 transition-all group"
            >
              <div className="w-10 h-10 rounded-lg bg-indigo-100 flex items-center justify-center mr-3 group-hover:bg-indigo-200 transition-colors">
                <Plus className="w-5 h-5 text-indigo-600" />
              </div>
              <div className="text-left">
                <p className="text-sm font-medium text-gray-900">新建报销单</p>
                <p className="text-xs text-gray-500 mt-0.5">提交新的费用报销申请</p>
              </div>
            </button>

            <Link
              to="/expenses"
              className="w-full flex items-center p-4 border border-gray-200 rounded-xl hover:border-blue-300 hover:bg-blue-50 transition-all group"
            >
              <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center mr-3 group-hover:bg-blue-200 transition-colors">
                <FileText className="w-5 h-5 text-blue-600" />
              </div>
              <div className="text-left">
                <p className="text-sm font-medium text-gray-900">我的报销单</p>
                <p className="text-xs text-gray-500 mt-0.5">查看所有报销记录</p>
              </div>
            </Link>

            {isApprover && (
              <Link
                to="/approvals"
                className="w-full flex items-center p-4 border border-gray-200 rounded-xl hover:border-yellow-300 hover:bg-yellow-50 transition-all group"
              >
                <div className="w-10 h-10 rounded-lg bg-yellow-100 flex items-center justify-center mr-3 group-hover:bg-yellow-200 transition-colors relative">
                  <Clock className="w-5 h-5 text-yellow-600" />
                  {pendingApprovalCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-xs rounded-full flex items-center justify-center">
                      {pendingApprovalCount > 9 ? '9+' : pendingApprovalCount}
                    </span>
                  )}
                </div>
                <div className="text-left">
                  <p className="text-sm font-medium text-gray-900">待审批</p>
                  <p className="text-xs text-gray-500 mt-0.5">处理需要审批的报销单</p>
                </div>
              </Link>
            )}

            {(user?.role === 'admin' || user?.role === 'manager' || user?.role === 'finance') && (
              <Link
                to="/budget"
                className="w-full flex items-center p-4 border border-gray-200 rounded-xl hover:border-green-300 hover:bg-green-50 transition-all group"
              >
                <div className="w-10 h-10 rounded-lg bg-green-100 flex items-center justify-center mr-3 group-hover:bg-green-200 transition-colors">
                  <CheckCircle className="w-5 h-5 text-green-600" />
                </div>
                <div className="text-left">
                  <p className="text-sm font-medium text-gray-900">预算账本</p>
                  <p className="text-xs text-gray-500 mt-0.5">查看各部门预算使用情况</p>
                </div>
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
