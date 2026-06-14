import { useState, FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/useAuthStore'
import { authApi } from '../api/client'
import { ToastProvider, useToast } from '../components/Toast'
import { LogIn, User, Lock, Wallet } from 'lucide-react'

function LoginForm() {
  const navigate = useNavigate()
  const login = useAuthStore((state) => state.login)
  const { showToast } = useToast()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()

    if (!username.trim() || !password.trim()) {
      showToast({ type: 'warning', message: '请输入用户名和密码' })
      return
    }

    setLoading(true)

    try {
      const response = await authApi.login(username.trim(), password)

      if (response.success && response.data) {
        login(response.data.user, response.data.token)
        showToast({ type: 'success', message: `欢迎回来，${response.data.user.name || response.data.user.username}！` })
        setTimeout(() => navigate('/'), 300)
      } else {
        showToast({ type: 'error', message: response.message || '登录失败，请检查用户名和密码' })
      }
    } catch (err: any) {
      const message = err.response?.data?.message || '登录失败，请稍后重试'
      showToast({ type: 'error', message })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-50 via-white to-purple-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full">
        <div className="bg-white rounded-2xl shadow-xl p-8 sm:p-10">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-indigo-100 mb-4">
              <Wallet className="w-8 h-8 text-indigo-600" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900">
              报销管理系统
            </h2>
            <p className="mt-2 text-sm text-gray-500">
              请登录您的账户以继续
            </p>
          </div>

          <form className="space-y-5" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="username" className="block text-sm font-medium text-gray-700 mb-1.5">
                用户名
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <User className="h-5 w-5 text-gray-400" />
                </div>
                <input
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="appearance-none block w-full px-3 py-2.5 pl-10 border border-gray-300 rounded-lg placeholder-gray-400 text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm transition-colors"
                  placeholder="请输入用户名"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1.5">
                密码
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Lock className="h-5 w-5 text-gray-400" />
                </div>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="appearance-none block w-full px-3 py-2.5 pl-10 border border-gray-300 rounded-lg placeholder-gray-400 text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm transition-colors"
                  placeholder="请输入密码"
                />
              </div>
            </div>

            <div>
              <button
                type="submit"
                disabled={loading}
                className="group relative w-full flex justify-center py-2.5 px-4 border border-transparent text-sm font-medium rounded-lg text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm hover:shadow-md"
              >
                <LogIn className="h-5 w-5 mr-2" />
                {loading ? '登录中...' : '登录'}
              </button>
            </div>
          </form>

          <div className="mt-6 text-center text-xs text-gray-400">
            测试账号: admin/admin123 · manager/manager123 · finance/finance123 · user/user123
          </div>
        </div>
      </div>
    </div>
  )
}

export default function Login() {
  return (
    <ToastProvider>
      <LoginForm />
    </ToastProvider>
  )
}
