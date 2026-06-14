import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/useAuthStore'
import { ToastProvider } from './Toast'
import { authApi, approvalsApi } from '../api/client'
import { useToast } from './Toast'
import { formatRole } from '../utils/formatters'
import {
  Home,
  FileText,
  CheckSquare,
  Wallet,
  BarChart3,
  LogOut,
  User,
  Building2,
  BadgeCheck,
  Menu,
  X,
  Plus
} from 'lucide-react'
import { useEffect, useState } from 'react'

function Sidebar() {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuthStore()
  const { showToast } = useToast()
  const [pendingCount, setPendingCount] = useState(0)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  useEffect(() => {
    const fetchPendingCount = async () => {
      if (user && (user.role === 'manager' || user.role === 'finance' || user.role === 'admin')) {
        try {
          const res = await approvalsApi.getPendingApprovals({ pageSize: 1 })
          if (res.success && res.data) {
            setPendingCount(res.data.pagination.total)
          }
        } catch {
          // ignore
        }
      }
    }
    fetchPendingCount()
  }, [user])

  const handleLogout = async () => {
    try {
      await authApi.logout()
    } catch {
      // ignore
    } finally {
      logout()
      showToast({ type: 'success', message: '已退出登录' })
      navigate('/login')
    }
  }

  const allNavItems = [
    { path: '/', label: '首页', icon: Home, roles: ['admin', 'manager', 'finance', 'user'] },
    { path: '/expenses', label: '报销单', icon: FileText, roles: ['admin', 'manager', 'finance', 'user'] },
    { path: '/approvals', label: '待审批', icon: CheckSquare, roles: ['admin', 'manager', 'finance'], showBadge: true },
    { path: '/budget', label: '预算账本', icon: Wallet, roles: ['admin', 'manager', 'finance'] },
    { path: '/reports', label: '报表', icon: BarChart3, roles: ['admin', 'manager', 'finance'] },
  ]

  const navItems = allNavItems.filter(
    (item) => user && item.roles.includes(user.role)
  )

  return (
    <>
      <button
        onClick={() => setSidebarOpen(true)}
        className="fixed top-4 left-4 z-40 p-2 rounded-lg bg-white shadow-md md:hidden"
      >
        <Menu className="w-5 h-5 text-gray-700" />
      </button>

      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-40 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-gray-200 shadow-sm transform transition-transform duration-300 md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col h-full">
          <div className="flex items-center justify-between h-16 px-6 border-b border-gray-200">
            <span className="text-lg font-bold text-indigo-600">报销管理系统</span>
            <button
              onClick={() => setSidebarOpen(false)}
              className="md:hidden p-1 rounded-md text-gray-500 hover:bg-gray-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-4 border-b border-gray-100">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center">
                <User className="w-5 h-5 text-indigo-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 truncate">
                  {user?.name || user?.username}
                </p>
                <div className="flex items-center text-xs text-gray-500 mt-0.5">
                  <BadgeCheck className="w-3 h-3 mr-1 flex-shrink-0" />
                  <span className="truncate">{formatRole(user?.role)}</span>
                </div>
                {user?.department && (
                  <div className="flex items-center text-xs text-gray-500 mt-0.5">
                    <Building2 className="w-3 h-3 mr-1 flex-shrink-0" />
                    <span className="truncate">{user.department}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
            {navItems.map((item) => {
              const Icon = item.icon
              const isActive = location.pathname === item.path ||
                (item.path !== '/' && location.pathname.startsWith(item.path))
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center px-3 py-2.5 rounded-lg text-sm font-medium relative ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                  }`}
                >
                  <Icon className="w-5 h-5 mr-3 flex-shrink-0" />
                  <span className="flex-1">{item.label}</span>
                  {item.showBadge && pendingCount > 0 && (
                    <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 text-xs font-bold text-white bg-red-500 rounded-full">
                      {pendingCount > 99 ? '99+' : pendingCount}
                    </span>
                  )}
                </Link>
              )
            })}
          </nav>

          <div className="p-4 border-t border-gray-200 space-y-2">
            <Link
              to="/expenses/create"
              onClick={() => setSidebarOpen(false)}
              className="flex items-center justify-center w-full px-4 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition-colors"
            >
              <Plus className="w-4 h-4 mr-2" />
              新建报销单
            </Link>
            <button
              onClick={handleLogout}
              className="flex items-center justify-center w-full px-4 py-2.5 border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 transition-colors"
            >
              <LogOut className="w-4 h-4 mr-2" />
              退出登录
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}

function LayoutContent() {
  return (
    <div className="md:pl-64 min-h-screen bg-gray-50">
      <main className="p-6 md:p-8">
        <Outlet />
      </main>
    </div>
  )
}

export default function Layout() {
  return (
    <ToastProvider>
      <div className="min-h-screen bg-gray-50">
        <Sidebar />
        <LayoutContent />
      </div>
    </ToastProvider>
  )
}
