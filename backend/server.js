require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const initDatabase = require('./models/init');

const app = express();
const PORT = process.env.PORT || 3001;

const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

app.use(cors({
  origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
  credentials: true
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.get('/api/health', (req, res) => {
  res.json({ success: true, data: { status: 'ok', message: '服务器运行正常', timestamp: new Date().toISOString() } });
});

const authRoutes = require('./routes/auth');
const budgetRoutes = require('./routes/budgets');
const expenseRoutes = require('./routes/expenses');
const approvalRoutes = require('./routes/approvals');
const reportRoutes = require('./routes/reports');
const userRoutes = require('./routes/users');

app.use('/api/auth', authRoutes);
app.use('/api/budgets', budgetRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/approvals', approvalRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/users', userRoutes);

app.use((req, res) => {
  res.status(404).json({ success: false, data: null, message: '接口不存在: ' + req.method + ' ' + req.path });
});

app.use((err, req, res, next) => {
  console.error('服务器错误:', err);
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ success: false, data: null, message: '文件大小超过限制' });
  }
  res.status(500).json({ success: false, data: null, message: err.message || '服务器内部错误' });
});

(async () => {
  await initDatabase();
  app.listen(PORT, () => {
    console.log(`========================================`);
    console.log(`  费用报销预审与预算冻结系统 - 后端服务`);
    console.log(`  运行地址: http://localhost:${PORT}`);
    console.log(`  健康检查: http://localhost:${PORT}/api/health`);
    console.log(`========================================`);
  });
})();
