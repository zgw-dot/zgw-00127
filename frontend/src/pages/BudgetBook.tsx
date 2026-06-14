import { useEffect, useState } from 'react'
import { useToast } from '../components/Toast'
import { budgetsApi, reportsApi } from '../api/client'
import type { Budget, BudgetTransaction } from '../types'
import { formatCurrency, formatDateTime } from '../utils/formatters'
import {
  Loader2,
  Download,
  History,
  BookOpen,
  X,
  ChevronLeft,
  ChevronRight
} from 'lucide-react'

export default function BudgetBook() {
  const { showToast } = useToast()
  const currentYear = new Date().getFullYear()
  const [loading, setLoading] = useState(true)
  const [year, setYear] = useState<number>(currentYear)
  const [budgets, setBudgets] = useState<Budget[]>([])
  const [showTransactions, setShowTransactions] = useState<Budget | null>(null)
  const [transactions, setTransactions] = useState<BudgetTransaction[]>([])
  const [txLoading, setTxLoading] = useState(false)
  const [exportLoading, setExportLoading] = useState(false)

  useEffect(() => {
    fetchBudgets()
  }, [year])

  const fetchBudgets = async () => {
    setLoading(true)
    try {
      const res = await budgetsApi.getBudgets({ year, pageSize: 100 })
      if (res.success && res.data) {
        setBudgets((res.data as any).list || [])
      } else {
        showToast({ type: 'error', message: res.message || '加载预算账本失败' })
      }
    } catch (err: any) {
      showToast({ type: 'error', message: err.message || '加载失败' })
    } finally {
      setLoading(false)
    }
  }

  const fetchTransactions = async (budget: Budget) => {
    setShowTransactions(budget)
    setTxLoading(true)
    setTransactions([])
    try {
      const res = await budgetsApi.getBudgetTransactions(budget.id, { pageSize: 100 })
      if (res.success && res.data) {
        setTransactions((res.data as any).list || [])
      }
    } catch (err: any) {
      showToast({ type: 'error', message: err.message || '加载流水失败' })
    } finally {
      setTxLoading(false)
    }
  }

  const handleExport = async () => {
    setExportLoading(true)
    try {
      const blob = await reportsApi.exportBudget({ year })
      const url = window.URL.createObjectURL(new Blob([blob]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `预算账本_${year}年.xlsx`)
      document.body.appendChild(link)
      link.click()
      link.parentNode?.removeChild(link)
      window.URL.revokeObjectURL(url)
      showToast({ type: 'success', message: '导出成功' })
    } catch (err: any) {
      showToast({ type: 'error', message: err.message || '导出失败' })
    } finally {
      setExportLoading(false)
    }
  }

  const totalAmountAll = budgets.reduce((sum, b) => sum + b.totalAmount, 0)
  const totalAvailable = budgets.reduce((sum, b) => sum + b.availableAmount, 0)
  const totalFrozen = budgets.reduce((sum, b) => sum + b.frozenAmount, 0)
  const totalPosted = budgets.reduce((sum, b) => sum + b.postedAmount, 0)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">预算账本</h1>
          <p className="mt-1 text-sm text-gray-500">查看各部门预算使用情况</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center bg-white rounded-lg border border-gray-200">
            <button
              onClick={() => setYear((y) => y - 1)}
              className="p-2 text-gray-500 hover:bg-gray-50 rounded-l-lg transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="px-4 py-2 min-w-[80px] text-center border-x border-gray-200">
              <span className="font-semibold text-gray-900">{year}</span>
              <span className="ml-1 text-xs text-gray-500">年</span>
            </div>
            <button
              onClick={() => setYear((y) => y + 1)}
              disabled={year >= currentYear + 1}
              className="p-2 text-gray-500 hover:bg-gray-50 rounded-r-lg transition-colors disabled:opacity-30"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <button
            onClick={handleExport}
            disabled={exportLoading || budgets.length === 0}
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 transition-colors shadow-sm disabled:opacity-50"
          >
            {exportLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
            导出 Excel
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <p className="text-xs text-gray-500 uppercase tracking-wide">总预算额度</p>
          <p className="mt-2 text-2xl font-bold text-gray-900">{formatCurrency(totalAmountAll)}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <p className="text-xs text-gray-500 uppercase tracking-wide">可用余额</p>
          <p className="mt-2 text-2xl font-bold text-green-600">{formatCurrency(totalAvailable)}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <p className="text-xs text-gray-500 uppercase tracking-wide">冻结中</p>
          <p className="mt-2 text-2xl font-bold text-yellow-600">{formatCurrency(totalFrozen)}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <p className="text-xs text-gray-500 uppercase tracking-wide">已入账</p>
          <p className="mt-2 text-2xl font-bold text-indigo-600">{formatCurrency(totalPosted)}</p>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
          </div>
        ) : budgets.length === 0 ? (
          <div className="py-20 text-center">
            <BookOpen className="w-16 h-16 text-gray-200 mx-auto mb-4" />
            <p className="text-gray-500">{year}年暂无预算数据</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">部门</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">预算科目</th>
                  <th className="px-6 py-4 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">总额度</th>
                  <th className="px-6 py-4 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">已入账</th>
                  <th className="px-6 py-4 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">冻结</th>
                  <th className="px-6 py-4 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">可用</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider w-48">使用进度</th>
                  <th className="px-6 py-4 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {budgets.map((budget) => {
                  const usagePercent = budget.totalAmount > 0
                    ? Math.min(100, Math.round(((budget.postedAmount + budget.frozenAmount) / budget.totalAmount) * 100))
                    : 0
                  const progressColor = usagePercent >= 90 ? 'bg-red-500' : usagePercent >= 70 ? 'bg-yellow-500' : 'bg-green-500'
                  return (
                    <tr key={budget.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <span className="text-sm font-medium text-gray-900">{budget.department}</span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-gray-700">{budget.category}</span>
                        {budget.description && (
                          <div className="text-xs text-gray-400 mt-0.5 truncate max-w-[160px]">{budget.description}</div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span className="text-sm font-medium text-gray-900">{formatCurrency(budget.totalAmount)}</span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span className="text-sm text-indigo-600">{formatCurrency(budget.postedAmount)}</span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span className="text-sm text-yellow-600">{formatCurrency(budget.frozenAmount)}</span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span className="text-sm font-medium text-green-600">{formatCurrency(budget.availableAmount)}</span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-gray-100 rounded-full h-2 overflow-hidden">
                            <div
                              className={`h-full ${progressColor} rounded-full transition-all`}
                              style={{ width: `${usagePercent}%` }}
                            />
                          </div>
                          <span className="text-xs font-medium text-gray-600 min-w-[40px] text-right">{usagePercent}%</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <button
                          onClick={() => fetchTransactions(budget)}
                          className="inline-flex items-center px-3 py-1.5 text-xs font-medium text-indigo-600 bg-indigo-50 rounded-md hover:bg-indigo-100 transition-colors"
                        >
                          <History className="w-3.5 h-3.5 mr-1" />
                          流水
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showTransactions && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[85vh] flex flex-col">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">预算变动流水</h3>
                <p className="text-sm text-gray-500 mt-0.5">
                  {showTransactions.department} - {showTransactions.category}
                </p>
              </div>
              <button
                onClick={() => setShowTransactions(null)}
                className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 py-4 grid grid-cols-4 gap-3 border-b border-gray-100 bg-gray-50">
              <div>
                <p className="text-xs text-gray-500">总额度</p>
                <p className="text-sm font-medium text-gray-900">{formatCurrency(showTransactions.totalAmount)}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">已入账</p>
                <p className="text-sm font-medium text-indigo-600">{formatCurrency(showTransactions.postedAmount)}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">冻结</p>
                <p className="text-sm font-medium text-yellow-600">{formatCurrency(showTransactions.frozenAmount)}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">可用</p>
                <p className="text-sm font-medium text-green-600">{formatCurrency(showTransactions.availableAmount)}</p>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              {txLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="w-6 h-6 text-indigo-600 animate-spin" />
                </div>
              ) : transactions.length === 0 ? (
                <div className="py-16 text-center">
                  <History className="w-12 h-12 text-gray-200 mx-auto mb-3" />
                  <p className="text-gray-500 text-sm">暂无变动记录</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-50">
                  {transactions.map((tx) => (
                    <div key={tx.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                            tx.transactionType === 'freeze' ? 'bg-yellow-100 text-yellow-700' :
                            tx.transactionType === 'unfreeze' ? 'bg-blue-100 text-blue-700' :
                            tx.transactionType === 'post' ? 'bg-green-100 text-green-700' :
                            tx.transactionType === 'reverse_freeze' ? 'bg-purple-100 text-purple-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {tx.transactionType === 'freeze' ? '冻结' :
                             tx.transactionType === 'unfreeze' ? '解冻' :
                             tx.transactionType === 'post' ? '入账' :
                             tx.transactionType === 'reject' ? '拒绝' :
                             tx.transactionType === 'reverse_freeze' ? '反冻结' : tx.transactionType}
                          </span>
                          <span className="text-sm font-mono text-gray-500">{tx.reportNo}</span>
                        </div>
                        {tx.remark && (
                          <p className="text-sm text-gray-600 mt-1">{tx.remark}</p>
                        )}
                        {tx.createdByName && (
                          <p className="text-xs text-gray-400 mt-1">操作人：{tx.createdByName}</p>
                        )}
                      </div>
                      <div className="flex flex-col items-end">
                        <span className={`text-sm font-semibold ${
                          tx.amount > 0 ? 'text-green-600' : 'text-red-600'
                        }`}>
                          {tx.amount > 0 ? '+' : ''}{formatCurrency(tx.amount)}
                        </span>
                        <span className="text-xs text-gray-400 mt-1">{formatDateTime(tx.createdAt)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
