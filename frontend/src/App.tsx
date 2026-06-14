import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import ExpenseList from './pages/ExpenseList'
import ExpenseCreate from './pages/ExpenseCreate'
import ExpenseDetail from './pages/ExpenseDetail'
import ExpenseEdit from './pages/ExpenseEdit'
import ApprovalList from './pages/ApprovalList'
import BudgetBook from './pages/BudgetBook'
import Reports from './pages/Reports'

function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={
        <ProtectedRoute>
          <Layout />
        </ProtectedRoute>
      }>
        <Route index element={<Dashboard />} />
        <Route path="expenses" element={<ExpenseList />} />
        <Route path="expenses/create" element={<ExpenseCreate />} />
        <Route path="expenses/:id" element={<ExpenseDetail />} />
        <Route path="expenses/:id/edit" element={<ExpenseEdit />} />
        <Route path="approvals" element={<ApprovalList />} />
        <Route path="budget" element={<BudgetBook />} />
        <Route path="reports" element={<Reports />} />
      </Route>
    </Routes>
  )
}

export default App
