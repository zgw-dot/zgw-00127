import { useEffect, useState } from 'react'
import { useToast } from '../components/Toast'
import { reportsApi, usersApi } from '../api/client'
import {
  Loader2,
  Download,
  FileSpreadsheet,
  FileText,
  Calendar,
  Building2
} from 'lucide-react'

export default function Reports() {
  const { showToast } = useToast()
  const currentYear = new Date().getFullYear()
  const [departments, setDepartments] = useState<string[]>([])

  const [budgetYear, setBudgetYear] = useState<number>(currentYear)
  const [budgetDepartment, setBudgetDepartment] = useState<string>('')
  const [budgetLoading, setBudgetLoading] = useState(false)

  const today = new Date()
  const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1)
  const [expenseStartDate, setExpenseStartDate] = useState<string>(
    firstDayOfMonth.toISOString().split('T')[0]
  )
  const [expenseEndDate, setExpenseEndDate] = useState<string>(
    today.toISOString().split('T')[0]
  )
  const [expenseDepartment, setExpenseDepartment] = useState<string>('')
  const [expenseLoading, setExpenseLoading] = useState(false)

  useEffect(() => {
    fetchDepartments()
  }, [])

  const fetchDepartments = async () => {
    try {
      const res = await usersApi.getDepartments()
      if (res.success && res.data) {
        setDepartments(res.data as string[])
      }
    } catch (err: any) {
      console.error('获取部门失败', err)
    }
  }

  const handleBudgetExport = async () => {
    setBudgetLoading(true)
    try {
      const params: any = { year: budgetYear }
      if (budgetDepartment) params.department = budgetDepartment
      const blob = await reportsApi.exportBudget(params)
      const url = window.URL.createObjectURL(new Blob([blob]))
      const link = document.createElement('a')
      link.href = url
      const deptSuffix = budgetDepartment ? `_${budgetDepartment}` : ''
      link.setAttribute('download', `预算账本_${budgetYear}年${deptSuffix}.xlsx`)
      document.body.appendChild(link)
      link.click()
      link.parentNode?.removeChild(link)
      window.URL.revokeObjectURL(url)
      showToast({ type: 'success', message: '预算账本导出成功' })
    } catch (err: any) {
      showToast({ type: 'error', message: err.message || '导出失败' })
    } finally {
      setBudgetLoading(false)
    }
  }

  const handleExpenseExport = async () => {
    if (!expenseStartDate || !expenseEndDate) {
      showToast({ type: 'warning', message: '请选择日期范围' })
      return
    }
    if (expenseStartDate > expenseEndDate) {
      showToast({ type: 'warning', message: '开始日期不能晚于结束日期' })
      return
    }
    setExpenseLoading(true)
    try {
      const params: any = { startDate: expenseStartDate, endDate: expenseEndDate }
      if (expenseDepartment) params.department = expenseDepartment
      const blob = await reportsApi.exportExpense(params)
      const url = window.URL.createObjectURL(new Blob([blob]))
      const link = document.createElement('a')
      link.href = url
      const deptSuffix = expenseDepartment ? `_${expenseDepartment}` : ''
      link.setAttribute(
        'download',
        `报销明细_${expenseStartDate}_${expenseEndDate}${deptSuffix}.xlsx`
      )
      document.body.appendChild(link)
      link.click()
      link.parentNode?.removeChild(link)
      window.URL.revokeObjectURL(url)
      showToast({ type: 'success', message: '报销明细导出成功' })
    } catch (err: any) {
      showToast({ type: 'error', message: err.message || '导出失败' })
    } finally {
      setExpenseLoading(false)
    }
  }

  const yearOptions: number[] = []
  for (let y = currentYear - 3; y <= currentYear + 1; y++) {
    yearOptions.push(y)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">报表导出</h1>
        <p className="mt-1 text-sm text-gray-500">导出预算账本与报销明细数据为 Excel 文件</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-6 py-5 border-b border-gray-100 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-indigo-50 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900">预算账本导出</h2>
              <p className="text-sm text-gray-500">导出指定年份和部门的预算账本数据</p>
            </div>
          </div>
          <div className="px-6 py-5 space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-gray-400" />
                年份
              </label>
              <select
                value={budgetYear}
                onChange={(e) => setBudgetYear(Number(e.target.value))}
                className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>{y} 年</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-gray-400" />
                部门（可选）
              </label>
              <select
                value={budgetDepartment}
                onChange={(e) => setBudgetDepartment(e.target.value)}
                className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
              >
                <option value="">全部部门</option>
                {departments.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="px-6 py-4 bg-gray-50 border-t border-gray-100">
            <button
              onClick={handleBudgetExport}
              disabled={budgetLoading}
              className="inline-flex items-center px-5 py-2.5 border border-transparent text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shadow-sm disabled:opacity-50 w-full justify-center"
            >
              {budgetLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
              导出预算账本
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-6 py-5 border-b border-gray-100 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-green-50 flex items-center justify-center">
              <FileText className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900">报销明细导出</h2>
              <p className="text-sm text-gray-500">导出指定日期范围和部门的报销明细数据</p>
            </div>
          </div>
          <div className="px-6 py-5 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-gray-400" />
                  开始日期
                </label>
                <input
                  type="date"
                  value={expenseStartDate}
                  onChange={(e) => setExpenseStartDate(e.target.value)}
                  className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500 bg-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-gray-400" />
                  结束日期
                </label>
                <input
                  type="date"
                  value={expenseEndDate}
                  onChange={(e) => setExpenseEndDate(e.target.value)}
                  className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500 bg-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-gray-400" />
                部门（可选）
              </label>
              <select
                value={expenseDepartment}
                onChange={(e) => setExpenseDepartment(e.target.value)}
                className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500 bg-white"
              >
                <option value="">全部部门</option>
                {departments.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="px-6 py-4 bg-gray-50 border-t border-gray-100">
            <button
              onClick={handleExpenseExport}
              disabled={expenseLoading}
              className="inline-flex items-center px-5 py-2.5 border border-transparent text-sm font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 transition-colors shadow-sm disabled:opacity-50 w-full justify-center"
            >
              {expenseLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
              导出报销明细
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
