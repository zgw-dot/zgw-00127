export type UserRole = 'admin' | 'manager' | 'finance' | 'user'

export type BudgetTransactionType = 'freeze' | 'unfreeze' | 'post' | 'reject' | 'reverse_freeze'

export type ApprovalType = 'manager' | 'finance'

export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'returned'

export type ExpenseReportStatus =
  | 'draft'
  | 'pending_manager'
  | 'pending_finance'
  | 'posted'
  | 'manager_rejected'
  | 'finance_rejected'
  | 'returned'

export interface User {
  id: number
  username: string
  name: string
  role: UserRole
  department: string | null
  createdAt: string
  updatedAt?: string
  roleText?: string
}

export interface LoginResponse {
  token: string
  user: User
}

export interface Budget {
  id: number
  department: string
  year: number
  category: string
  totalAmount: number
  availableAmount: number
  frozenAmount: number
  postedAmount: number
  description: string | null
  createdBy: number | null
  createdByName: string | null
  createdAt: string
  updatedAt: string
}

export interface BudgetTransaction {
  id: number
  budgetId: number
  reportNo: string
  transactionType: BudgetTransactionType
  amount: number
  balanceBefore: number
  balanceAfter: number
  remark: string | null
  createdBy: number | null
  createdByName: string | null
  createdAt: string
}

export interface ExpenseItem {
  id: number
  reportId: number
  budgetId: number
  budgetDepartment: string | null
  budgetCategory: string | null
  budgetYear?: number | null
  category: string
  amount: number
  description: string | null
  createdAt?: string
}

export interface Attachment {
  id: number
  reportId: number
  originalName: string
  fileName: string
  filePath: string
  fileSize: number | null
  mimeType: string | null
  uploadedBy: number | null
  uploadedByName: string | null
  createdAt: string
}

export interface Approval {
  id: number
  reportId: number
  approverId: number
  approverName: string | null
  approvalType: ApprovalType
  status: ApprovalStatus
  comment: string | null
  approvedAt: string | null
  createdAt: string
  reportNo?: string
  title?: string
  totalAmount?: number
  reportStatus?: ExpenseReportStatus
}

export interface ExpenseReport {
  id: number
  reportNo: string
  title: string
  userId: number
  userName: string | null
  department: string | null
  userDepartment?: string | null
  totalAmount: number
  expenseDate: string
  description: string | null
  status: ExpenseReportStatus
  currentApproverId: number | null
  currentApproverName: string | null
  returnedCount: number
  items: ExpenseItem[]
  attachments?: Attachment[]
  approvals?: Approval[]
  createdAt: string
  updatedAt: string
}

export interface AuditLog {
  id: number
  userId: number | null
  userName: string
  action: string
  targetType: string | null
  targetId: number | null
  reportNo: string | null
  oldValue: unknown | null
  newValue: unknown | null
  ipAddress: string | null
  createdAt: string
}

export interface PaginationInfo {
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface PaginatedData<T> {
  list: T[]
  pagination: PaginationInfo
}

export interface AuditLogFilters {
  actions: string[]
  targetTypes: string[]
}

export interface PaginatedAuditData<T> extends PaginatedData<T> {
  filters: AuditLogFilters
}

export interface ApiResponse<T> {
  success: boolean
  data: T | null
  message: string
}

export interface Toast {
  id: string
  type: 'success' | 'error' | 'warning' | 'info'
  message: string
  duration?: number
}

export interface CreateBudgetRequest {
  department: string
  year: number
  category: string
  totalAmount: number
  description?: string
}

export interface UpdateBudgetRequest {
  department?: string
  year?: number
  category?: string
  totalAmount?: number
  description?: string
}

export interface CreateExpenseItemRequest {
  budgetId: number
  category: string
  amount: number
  description?: string
}

export interface CreateExpenseRequest {
  title: string
  expenseDate: string
  description?: string
  items: CreateExpenseItemRequest[]
  reportNo?: string
}

export interface UpdateExpenseRequest {
  title?: string
  expenseDate?: string
  description?: string
  items?: CreateExpenseItemRequest[]
}

export interface ApprovalActionRequest {
  comment?: string
}

export interface BudgetQueryParams {
  department?: string
  year?: number | string
  page?: number
  pageSize?: number
}

export interface ExpenseQueryParams {
  type?: 'mine' | 'pending' | 'all'
  status?: ExpenseReportStatus
  page?: number
  pageSize?: number
}

export interface ApprovalQueryParams {
  page?: number
  pageSize?: number
  startDate?: string
  endDate?: string
}

export interface AuditLogQueryParams {
  action?: string
  targetType?: string
  userId?: number | string
  startDate?: string
  endDate?: string
  page?: number
  pageSize?: number
}

export interface ExportQueryParams {
  type: 'budget' | 'expense'
  department?: string
  year?: number | string
  startDate?: string
  endDate?: string
}

export interface UserQueryParams {
  role?: UserRole
  department?: string
}

export interface AuthState {
  user: User | null
  token: string | null
  isAuthenticated: boolean
  login: (user: User, token: string) => void
  logout: () => void
  updateUser: (user: Partial<User>) => void
}
