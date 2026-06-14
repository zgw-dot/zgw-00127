import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../store/useAuthStore'
import { authApi } from '../api/client'
import { useToast } from './Toast'
import { formatRole } from '../utils/formatters'
import { Home, FileText, CheckSquare, Wallet, BarChart3, LogOut, User, Building2, BadgeCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { approvalsApi } from '../api/client'

export default function Navbar() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, logout } = useAuthStore()
  const { showToast } = useToast()
  const [pendingCount, setPendingCount] = useState(0)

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
    <nav className="bg-white shadow-sm border-b border-gray-200">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 justify-between items-center">
          <div className="flex items-center">
            <div className="flex flex-shrink-0 items-center">
              <span className="text-xl font-bold text-indigo-600">报销管理系统</span>
            </div>
            <div className="hidden sm:ml-8 sm:flex sm:space-x-1">
              {navItems.map((item) => {
                const Icon = item.icon
                const isActive = location.pathname === item.path ||
                  (item.path !== '/' && location.pathname.startsWith(item.path))
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={`inline-flex items-center px-4 py-2 rounded-lg text-sm font-medium relative ${
                      isActive
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 mr-2" />
                    {item.label}
                    {item.showBadge && pendingCount > 0 && (
                      <span className="absolute -top-1 -right-1 inline-flex items-center justify-center w-5 h-5 text-xs font-bold text-white bg-red-500 rounded-full">
                        {pendingCount > 99 ? '99+' : pendingCount}
                      </span>
                    )}
                  </Link>
                )
              })}
            </div>
          </div>
          <div className="flex items-center">
            <div className="flex items-center space-x-4">
              <div className="flex flex-col items-end">
                <div className="flex items-center text-sm text-gray-800 font-medium">
                  <User className="w-4 h-4 mr-1.5 text-gray-500" />
                  {user?.name || user?.username}
                </div>
                <div className="flex items-center text-xs text-gray-500 mt-0.5">
                  <BadgeCheck className="w-3 h-3 mr-1" />
                  {formatRole(user?.role)}
                  {user?.department && (
                    <>
                      <span className="mx-1.5">·</span>
                      <Building2 className="w-3 h-3 mr-1" />
                      {user.department}
                    </>
                  )}
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="inline-flex items-center px-3 py-2 border border-gray-300 text-sm leading-4 font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
              >
                <LogOut className="w-4 h-4 mr-1.5" />
                退出
              </button>
            </div>
          </div>
        </div>
      </div>
    </nav>
  )
}
