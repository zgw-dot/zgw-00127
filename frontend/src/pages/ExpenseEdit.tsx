import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useToast } from '../components/Toast'
import { expensesApi, budgetsApi } from '../api/client'
import type { Budget, CreateExpenseItemRequest, Attachment, ExpenseReport } from '../types'
import { formatCurrency } from '../utils/formatters'
import {
  ArrowLeft,
  Save,
  Send,
  Plus,
  Trash2,
  Upload,
  X,
  Loader2,
  Paperclip
} from 'lucide-react'

interface ExpenseItemForm {
  budgetId: number | ''
  category: string
  amount: number | ''
  description: string
}

const EXPENSE_CATEGORIES = ['差旅费', '办公费', '招待费', '交通费', '通讯费', '会议费', '培训费', '租赁费', '其他']

export default function ExpenseEdit() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [loading, setLoading] = useState(false)
  const [fetching, setFetching] = useState(true)
  const [report, setReport] = useState<ExpenseReport | null>(null)
  const [budgets, setBudgets] = useState<Budget[]>([])
  const [title, setTitle] = useState('')
  const [expenseDate, setExpenseDate] = useState('')
  const [description, setDescription] = useState('')
  const [items, setItems] = useState<ExpenseItemForm[]>([])
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [isUploading, setIsUploading] = useState(false)

  const totalAmount = items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)

  useEffect(() => {
    fetchData()
  }, [id])

  const fetchData = async () => {
    if (!id) return
    setFetching(true)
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

      const expense = expenseRes.data
      if (expense.status !== 'draft' && expense.status !== 'returned') {
        showToast({ type: 'warning', message: '只有草稿或退回状态的报销单可以编辑' })
        navigate(`/expenses/${id}`)
        return
      }

      setReport(expense)
      setTitle(expense.title)
      setExpenseDate(expense.expenseDate ? expense.expenseDate.split('T')[0] : new Date().toISOString().split('T')[0])
      setDescription(expense.description || '')
      setItems(
        expense.items && expense.items.length > 0
          ? expense.items.map(item => ({
              budgetId: item.budgetId,
              category: item.category,
              amount: item.amount,
              description: item.description || '',
            }))
          : [{ budgetId: '', category: EXPENSE_CATEGORIES[0], amount: '', description: '' }]
      )
      if (attRes.success && attRes.data) {
        setAttachments(attRes.data as Attachment[])
      }

      const budgetRes = await budgetsApi.getBudgets({ year: new Date().getFullYear(), pageSize: 100 })
      if (budgetRes.success && budgetRes.data) {
        setBudgets(budgetRes.data.list)
      }
    } catch (err: any) {
      showToast({ type: 'error', message: err.message || '加载失败' })
      navigate('/expenses')
    } finally {
      setFetching(false)
    }
  }

  const addItem = () => {
    setItems([...items, { budgetId: '', category: EXPENSE_CATEGORIES[0], amount: '', description: '' }])
  }

  const removeItem = (index: number) => {
    if (items.length <= 1) return
    setItems(items.filter((_, i) => i !== index))
  }

  const updateItem = (index: number, field: keyof ExpenseItemForm, value: any) => {
    const newItems = [...items]
    newItems[index] = { ...newItems[index], [field]: value }
    setItems(newItems)
  }

  const handleFileUpload = async (file: File) => {
    if (!id) return
    setIsUploading(true)
    try {
      const res = await expensesApi.uploadAttachment(Number(id), file)
      if (res.success && res.data) {
        setAttachments(prev => [...prev, res.data!])
        showToast({ type: 'success', message: '附件上传成功' })
      } else {
        showToast({ type: 'error', message: res.message || '上传失败' })
      }
    } catch (err: any) {
      showToast({ type: 'error', message: err.response?.data?.message || err.message || '上传失败' })
    } finally {
      setIsUploading(false)
    }
  }

  const handleDeleteAttachment = async (attachmentId: number) => {
    if (!id) return
    try {
      const res = await expensesApi.deleteAttachment(Number(id), attachmentId)
      if (res.success) {
        setAttachments(prev => prev.filter(a => a.id !== attachmentId))
        showToast({ type: 'success', message: '删除成功' })
      } else {
        showToast({ type: 'error', message: res.message || '删除失败' })
      }
    } catch (err: any) {
      showToast({ type: 'error', message: err.response?.data?.message || err.message || '删除失败' })
    }
  }

  const validate = (): string | null => {
    if (!title.trim()) return '请输入标题'
    if (!expenseDate) return '请选择报销日期'
    if (items.length === 0) return '至少需要一条费用明细'
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      if (!item.budgetId) return `第 ${i + 1} 条明细请选择预算科目`
      if (!item.category) return `第 ${i + 1} 条明细请选择类别`
      if (!item.amount || Number(item.amount) <= 0) return `第 ${i + 1} 条明细金额必须大于0`
    }
    if (totalAmount <= 0) return '报销总金额必须大于0'
    return null
  }

  const handleSave = async () => {
    if (!id) return
    if (!title.trim()) {
      showToast({ type: 'warning', message: '请输入标题' })
      return
    }
    setLoading(true)
    try {
      const payload = {
        title,
        expenseDate,
        description,
        items: items
          .filter(item => item.budgetId && item.amount && Number(item.amount) > 0)
          .map(item => ({
            budgetId: Number(item.budgetId),
            category: item.category,
            amount: Number(item.amount),
            description: item.description,
          })) as CreateExpenseItemRequest[]
      }
      if (payload.items.length === 0) {
        payload.items = [{ budgetId: budgets[0]?.id || 0, category: EXPENSE_CATEGORIES[0], amount: 0.01, description: '' }]
      }
      const res = await expensesApi.updateExpense(Number(id), payload)
      if (res.success) {
        showToast({ type: 'success', message: '保存成功' })
        navigate('/expenses')
      } else {
        showToast({ type: 'error', message: res.message || '保存失败' })
      }
    } catch (err: any) {
      showToast({ type: 'error', message: err.response?.data?.message || err.message || '保存失败' })
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async () => {
    if (!id) return
    const error = validate()
    if (error) {
      showToast({ type: 'warning', message: error })
      return
    }
    setLoading(true)
    try {
      const payload = {
        title,
        expenseDate,
        description,
        items: items.map(item => ({
          budgetId: Number(item.budgetId),
          category: item.category,
          amount: Number(item.amount),
          description: item.description,
        })) as CreateExpenseItemRequest[]
      }
      await expensesApi.updateExpense(Number(id), payload)

      let res
      if (report?.status === 'returned') {
        res = await expensesApi.resubmitExpense(Number(id))
      } else {
        res = await expensesApi.submitExpense(Number(id))
      }

      if (res.success) {
        showToast({ type: 'success', message: report?.status === 'returned' ? '重新提交成功' : '提交成功，等待审批' })
        navigate('/expenses')
      } else {
        showToast({ type: 'error', message: res.message || '提交失败' })
      }
    } catch (err: any) {
      showToast({ type: 'error', message: err.response?.data?.message || err.message || '提交失败' })
    } finally {
      setLoading(false)
    }
  }

  if (fetching) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
      </div>
    )
  }

  const isReturned = report?.status === 'returned'

  return (
    <div className="space-y-6">
      <div className="flex items-center">
        <button
          onClick={() => navigate(-1)}
          className="mr-4 p-2 rounded-lg text-gray-500 hover:bg-gray-100 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {isReturned ? '修改并重新提交报销单' : '编辑报销单'}
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            单号：{report?.reportNo}
            {isReturned && <span className="ml-2 text-orange-600">（退回修改）</span>}
          </p>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 space-y-6">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="title" className="block text-sm font-medium text-gray-700 mb-1.5">
              标题 <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors"
              placeholder="请输入报销标题"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="expenseDate" className="block text-sm font-medium text-gray-700 mb-1.5">
              报销日期 <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              id="expenseDate"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="block w-full sm:w-1/2 px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1.5">
              描述说明
            </label>
            <textarea
              id="description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="block w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors resize-none"
              placeholder="请描述报销事由（可选）"
            />
          </div>
        </div>

        <div className="border-t border-gray-100 pt-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-gray-900">
              费用明细 <span className="text-red-500">*</span>
            </h3>
            <button
              onClick={addItem}
              type="button"
              className="inline-flex items-center px-3 py-1.5 text-sm font-medium text-indigo-600 bg-indigo-50 rounded-lg hover:bg-indigo-100 transition-colors"
            >
              <Plus className="w-4 h-4 mr-1" />
              添加明细
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-50">
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">预算科目</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">类别</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">金额 (元)</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">描述</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider w-16"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((item, index) => (
                  <tr key={index}>
                    <td className="px-4 py-3">
                      <select
                        value={item.budgetId}
                        onChange={(e) => updateItem(index, 'budgetId', e.target.value)}
                        className="block w-full px-2.5 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 min-w-[180px]"
                      >
                        <option value="">请选择</option>
                        {budgets.map(b => (
                          <option key={b.id} value={b.id}>
                            {b.department} - {b.category}（可用: {formatCurrency(b.availableAmount)}）
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={item.category}
                        onChange={(e) => updateItem(index, 'category', e.target.value)}
                        className="block w-full px-2.5 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 min-w-[140px]"
                      >
                        {EXPENSE_CATEGORIES.map(cat => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={item.amount}
                        onChange={(e) => updateItem(index, 'amount', e.target.value)}
                        className="block w-full px-2.5 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 min-w-[140px]"
                        placeholder="0.00"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) => updateItem(index, 'description', e.target.value)}
                        className="block w-full px-2.5 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 min-w-[200px]"
                        placeholder="明细说明（可选）"
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => removeItem(index)}
                        disabled={items.length <= 1}
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-gray-50">
                  <td colSpan={3} className="px-4 py-3 text-right text-sm font-medium text-gray-700">
                    合计：
                  </td>
                  <td className="px-4 py-3 text-left text-lg font-bold text-gray-900">
                    {formatCurrency(totalAmount)}
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <div className="border-t border-gray-100 pt-6">
          <h3 className="text-base font-semibold text-gray-900 mb-4">附件上传</h3>
          {attachments.length > 0 && (
            <div className="mb-4 space-y-2">
              {attachments.map(att => (
                <div key={att.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div className="flex items-center min-w-0">
                    <Paperclip className="w-4 h-4 text-gray-400 mr-2 flex-shrink-0" />
                    <span className="text-sm text-gray-700 truncate">{att.originalName}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAttachment(att.id)}
                    className="p-1 text-gray-400 hover:text-red-600 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-gray-300 border-dashed rounded-xl cursor-pointer bg-gray-50 hover:bg-gray-100 transition-colors">
            {isUploading ? (
              <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
            ) : (
              <>
                <Upload className="w-8 h-8 text-gray-400 mb-2" />
                <p className="text-sm text-gray-600">
                  <span className="font-medium text-indigo-600">点击上传</span> 或拖放文件
                </p>
                <p className="text-xs text-gray-400 mt-1">PNG, JPG, PDF, Word, Excel，最大 10MB</p>
              </>
            )}
            <input
              type="file"
              className="hidden"
              accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
              multiple
              onChange={async (e) => {
                const files = e.target.files
                if (!files || files.length === 0) return
                for (let i = 0; i < files.length; i++) {
                  await handleFileUpload(files[i])
                }
                e.target.value = ''
              }}
            />
          </label>
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="px-4 py-2.5 border border-gray-300 text-sm font-medium text-gray-700 bg-white rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-colors"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={loading}
            className="inline-flex items-center px-4 py-2.5 border border-gray-300 text-sm font-medium text-gray-700 bg-white rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-colors disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
            保存
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading}
            className="inline-flex items-center px-5 py-2.5 border border-transparent text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-colors shadow-sm disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
            {isReturned ? '重新提交' : '提交审批'}
          </button>
        </div>
      </div>
    </div>
  )
}
