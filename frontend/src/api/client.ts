import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import { useAuthStore } from '../store/useAuthStore'
import type {
  ApiResponse,
  Attachment,
  AuditLog,
  AuditLogQueryParams,
  ApprovalActionRequest,
  ApprovalQueryParams,
  Budget,
  BudgetQueryParams,
  BudgetTransaction,
  CreateBudgetRequest,
  CreateExpenseRequest,
  ExpenseQueryParams,
  ExpenseReport,
  ExportQueryParams,
  LoginResponse,
  PaginatedAuditData,
  PaginatedData,
  UpdateBudgetRequest,
  UpdateExpenseRequest,
  User,
  UserQueryParams,
} from '../types'

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api'

const client: AxiosInstance = axios.create({
  baseURL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
})

client.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = useAuthStore.getState().token
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

client.interceptors.response.use(
  (response: AxiosResponse) => {
    return response.data
  },
  (error) => {
    if (error.response?.status === 401) {
      useAuthStore.getState().logout()
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export const api = {
  get: <T>(url: string, config?: AxiosRequestConfig): Promise<T> =>
    client.get(url, config),

  post: <T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> =>
    client.post(url, data, config),

  put: <T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> =>
    client.put(url, data, config),

  delete: <T>(url: string, config?: AxiosRequestConfig): Promise<T> =>
    client.delete(url, config),

  patch: <T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> =>
    client.patch(url, data, config),
}

export const authApi = {
  login: (username: string, password: string): Promise<ApiResponse<LoginResponse>> =>
    api.post('/auth/login', { username, password }),

  logout: (): Promise<ApiResponse<null>> =>
    api.post('/auth/logout'),

  getMe: (): Promise<ApiResponse<User>> =>
    api.get('/auth/me'),
}

export const budgetsApi = {
  getBudgets: (params?: BudgetQueryParams): Promise<ApiResponse<PaginatedData<Budget>>> =>
    api.get('/budgets', { params }),

  getBudgetById: (id: number): Promise<ApiResponse<Budget>> =>
    api.get(`/budgets/${id}`),

  getBudgetTransactions: (
    id: number,
    params?: { page?: number; pageSize?: number }
  ): Promise<ApiResponse<PaginatedData<BudgetTransaction>>> =>
    api.get(`/budgets/${id}/transactions`, { params }),

  createBudget: (data: CreateBudgetRequest): Promise<ApiResponse<{ id: number }>> =>
    api.post('/budgets', data),

  updateBudget: (id: number, data: UpdateBudgetRequest): Promise<ApiResponse<null>> =>
    api.put(`/budgets/${id}`, data),
}

export const expensesApi = {
  getExpenses: (params?: ExpenseQueryParams): Promise<ApiResponse<PaginatedData<ExpenseReport>>> =>
    api.get('/expenses', { params }),

  getExpenseById: (id: number): Promise<ApiResponse<ExpenseReport>> =>
    api.get(`/expenses/${id}`),

  createExpense: (data: CreateExpenseRequest): Promise<ApiResponse<ExpenseReport>> =>
    api.post('/expenses', data),

  updateExpense: (id: number, data: UpdateExpenseRequest): Promise<ApiResponse<ExpenseReport>> =>
    api.put(`/expenses/${id}`, data),

  submitExpense: (id: number): Promise<ApiResponse<ExpenseReport>> =>
    api.post(`/expenses/${id}/submit`),

  resubmitExpense: (id: number): Promise<ApiResponse<ExpenseReport>> =>
    api.post(`/expenses/${id}/resubmit`),

  deleteExpense: (id: number): Promise<ApiResponse<null>> =>
    api.delete(`/expenses/${id}`),

  getAttachments: (id: number): Promise<ApiResponse<Attachment[]>> =>
    api.get(`/expenses/${id}/attachments`),

  uploadAttachment: (id: number, file: File): Promise<ApiResponse<Attachment>> => {
    const formData = new FormData()
    formData.append('file', file)
    return api.post(`/expenses/${id}/attachments`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    })
  },

  deleteAttachment: (reportId: number, attachmentId: number): Promise<ApiResponse<null>> =>
    api.delete(`/expenses/${reportId}/attachments/${attachmentId}`),
}

export const approvalsApi = {
  getPendingApprovals: (params?: ApprovalQueryParams): Promise<ApiResponse<PaginatedData<ExpenseReport>>> =>
    api.get('/approvals/pending', { params }),

  approveExpense: (id: number, data?: ApprovalActionRequest): Promise<ApiResponse<ExpenseReport>> =>
    api.post(`/approvals/${id}/approve`, data),

  rejectExpense: (id: number, data: ApprovalActionRequest & { comment: string }): Promise<ApiResponse<ExpenseReport>> =>
    api.post(`/approvals/${id}/reject`, data),

  returnExpense: (id: number, data: ApprovalActionRequest & { comment: string }): Promise<ApiResponse<ExpenseReport>> =>
    api.post(`/approvals/${id}/return`, data),
}

export const reportsApi = {
  exportBudget: (params: Omit<ExportQueryParams, 'type'> & { type?: 'budget' }): Promise<Blob> =>
    client.get('/reports/export', {
      params: { ...params, type: 'budget' },
      responseType: 'blob',
    }),

  exportExpense: (params: Omit<ExportQueryParams, 'type'> & { type?: 'expense' }): Promise<Blob> =>
    client.get('/reports/export', {
      params: { ...params, type: 'expense' },
      responseType: 'blob',
    }),

  getAuditLogs: (params?: AuditLogQueryParams): Promise<ApiResponse<PaginatedAuditData<AuditLog>>> =>
    api.get('/reports/audit-logs', { params }),
}

export const usersApi = {
  getUsers: (params?: UserQueryParams): Promise<ApiResponse<User[]>> =>
    api.get('/users', { params }),

  getManagers: (): Promise<ApiResponse<User[]>> =>
    api.get('/users/managers'),

  getDepartments: (): Promise<ApiResponse<string[]>> =>
    api.get('/users/departments'),
}

export default client
