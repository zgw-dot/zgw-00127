require('dotenv').config();
const { execAsync, runAsync, getAsync } = require('../config/database');
const bcrypt = require('bcryptjs');

async function initDatabase() {
  console.log('开始初始化数据库...');

  await execAsync(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      department TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      department TEXT NOT NULL,
      year INTEGER NOT NULL,
      category TEXT NOT NULL,
      total_amount REAL NOT NULL DEFAULT 0,
      available_amount REAL NOT NULL DEFAULT 0,
      frozen_amount REAL NOT NULL DEFAULT 0,
      posted_amount REAL NOT NULL DEFAULT 0,
      description TEXT,
      created_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (created_by) REFERENCES users(id),
      UNIQUE(department, year, category)
    );

    CREATE TABLE IF NOT EXISTS budget_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      budget_id INTEGER NOT NULL,
      report_no TEXT NOT NULL,
      transaction_type TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      balance_before REAL NOT NULL DEFAULT 0,
      balance_after REAL NOT NULL DEFAULT 0,
      remark TEXT,
      created_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (budget_id) REFERENCES budgets(id),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS expense_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_no TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      department TEXT,
      total_amount REAL NOT NULL DEFAULT 0,
      expense_date DATE NOT NULL,
      description TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      current_approver_id INTEGER,
      returned_count INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (current_approver_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS expense_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_id INTEGER NOT NULL,
      budget_id INTEGER NOT NULL,
      category TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (report_id) REFERENCES expense_reports(id) ON DELETE CASCADE,
      FOREIGN KEY (budget_id) REFERENCES budgets(id)
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_id INTEGER NOT NULL,
      original_name TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_size INTEGER,
      mime_type TEXT,
      uploaded_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (report_id) REFERENCES expense_reports(id) ON DELETE CASCADE,
      FOREIGN KEY (uploaded_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS approvals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_id INTEGER NOT NULL,
      approver_id INTEGER NOT NULL,
      approval_type TEXT NOT NULL,
      status TEXT NOT NULL,
      comment TEXT,
      approved_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (report_id) REFERENCES expense_reports(id) ON DELETE CASCADE,
      FOREIGN KEY (approver_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action TEXT NOT NULL,
      target_type TEXT,
      target_id INTEGER,
      report_no TEXT,
      old_value TEXT,
      new_value TEXT,
      ip_address TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
    CREATE INDEX IF NOT EXISTS idx_budgets_department ON budgets(department);
    CREATE INDEX IF NOT EXISTS idx_budgets_year ON budgets(year);
    CREATE INDEX IF NOT EXISTS idx_budgets_category ON budgets(category);
    CREATE INDEX IF NOT EXISTS idx_budget_transactions_budget ON budget_transactions(budget_id);
    CREATE INDEX IF NOT EXISTS idx_budget_transactions_report ON budget_transactions(report_no);
    CREATE INDEX IF NOT EXISTS idx_expense_reports_user ON expense_reports(user_id);
    CREATE INDEX IF NOT EXISTS idx_expense_reports_status ON expense_reports(status);
    CREATE INDEX IF NOT EXISTS idx_expense_reports_date ON expense_reports(expense_date);
    CREATE INDEX IF NOT EXISTS idx_expense_reports_no ON expense_reports(report_no);
    CREATE INDEX IF NOT EXISTS idx_expense_items_report ON expense_items(report_id);
    CREATE INDEX IF NOT EXISTS idx_expense_items_budget ON expense_items(budget_id);
    CREATE INDEX IF NOT EXISTS idx_attachments_report ON attachments(report_id);
    CREATE INDEX IF NOT EXISTS idx_approvals_report ON approvals(report_id);
    CREATE INDEX IF NOT EXISTS idx_approvals_approver ON approvals(approver_id);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_report ON audit_logs(report_no);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
  `);

  console.log('数据表创建完成');

  const { count } = await getAsync('SELECT COUNT(*) as count FROM users');
  if (count === 0) {
    console.log('正在插入种子数据...');

    const hashedPassword = bcrypt.hashSync('123456', 10);

    await runAsync(`
      INSERT INTO users (username, password, name, role, department)
      VALUES (?, ?, ?, ?, ?)
    `, ['admin', hashedPassword, '系统管理员', 'admin', '信息部']);
    
    await runAsync(`
      INSERT INTO users (username, password, name, role, department)
      VALUES (?, ?, ?, ?, ?)
    `, ['manager1', hashedPassword, '张经理', 'manager', '研发部']);
    
    await runAsync(`
      INSERT INTO users (username, password, name, role, department)
      VALUES (?, ?, ?, ?, ?)
    `, ['manager2', hashedPassword, '刘经理', 'manager', '市场部']);
    
    await runAsync(`
      INSERT INTO users (username, password, name, role, department)
      VALUES (?, ?, ?, ?, ?)
    `, ['finance', hashedPassword, '陈财务', 'finance', '财务部']);
    
    await runAsync(`
      INSERT INTO users (username, password, name, role, department)
      VALUES (?, ?, ?, ?, ?)
    `, ['user1', hashedPassword, '李员工', 'user', '研发部']);
    
    await runAsync(`
      INSERT INTO users (username, password, name, role, department)
      VALUES (?, ?, ?, ?, ?)
    `, ['user2', hashedPassword, '王员工', 'user', '研发部']);
    
    await runAsync(`
      INSERT INTO users (username, password, name, role, department)
      VALUES (?, ?, ?, ?, ?)
    `, ['user3', hashedPassword, '赵员工', 'user', '市场部']);

    const now = new Date();
    const year = now.getFullYear();

    await runAsync(`
      INSERT INTO budgets (department, year, category, total_amount, available_amount, frozen_amount, posted_amount, description, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, ['研发部', year, '差旅费', 100000, 100000, 0, 0, '研发部年度差旅费预算', 1]);
    
    await runAsync(`
      INSERT INTO budgets (department, year, category, total_amount, available_amount, frozen_amount, posted_amount, description, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, ['研发部', year, '办公费', 50000, 50000, 0, 0, '研发部年度办公费预算', 1]);
    
    await runAsync(`
      INSERT INTO budgets (department, year, category, total_amount, available_amount, frozen_amount, posted_amount, description, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, ['研发部', year, '业务招待费', 30000, 30000, 0, 0, '研发部年度招待费预算', 1]);
    
    await runAsync(`
      INSERT INTO budgets (department, year, category, total_amount, available_amount, frozen_amount, posted_amount, description, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, ['研发部', year, '培训费', 40000, 40000, 0, 0, '研发部年度培训费预算', 1]);
    
    await runAsync(`
      INSERT INTO budgets (department, year, category, total_amount, available_amount, frozen_amount, posted_amount, description, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, ['市场部', year, '差旅费', 80000, 80000, 0, 0, '市场部年度差旅费预算', 1]);
    
    await runAsync(`
      INSERT INTO budgets (department, year, category, total_amount, available_amount, frozen_amount, posted_amount, description, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, ['市场部', year, '业务招待费', 100000, 100000, 0, 0, '市场部年度招待费预算', 1]);
    
    await runAsync(`
      INSERT INTO budgets (department, year, category, total_amount, available_amount, frozen_amount, posted_amount, description, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, ['市场部', year, '办公费', 30000, 30000, 0, 0, '市场部年度办公费预算', 1]);
    
    await runAsync(`
      INSERT INTO budgets (department, year, category, total_amount, available_amount, frozen_amount, posted_amount, description, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, ['市场部', year, '广告费', 200000, 200000, 0, 0, '市场部年度广告费预算', 1]);
    
    await runAsync(`
      INSERT INTO budgets (department, year, category, total_amount, available_amount, frozen_amount, posted_amount, description, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, ['财务部', year, '办公费', 20000, 20000, 0, 0, '财务部年度办公费预算', 1]);
    
    await runAsync(`
      INSERT INTO budgets (department, year, category, total_amount, available_amount, frozen_amount, posted_amount, description, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, ['信息部', year, '办公费', 10000, 10000, 0, 0, '信息部年度办公费预算', 1]);

    console.log('种子数据插入完成');
    console.log('=== 默认账号 ===');
    console.log('管理员: admin / 123456 (信息部)');
    console.log('研发主管: manager1 / 123456 (研发部)');
    console.log('市场主管: manager2 / 123456 (市场部)');
    console.log('财务: finance / 123456 (财务部)');
    console.log('员工: user1 / 123456 (研发部)');
    console.log('员工: user2 / 123456 (研发部)');
    console.log('员工: user3 / 123456 (市场部)');
  } else {
    console.log('已存在用户数据，跳过种子数据插入');
  }

  console.log('数据库初始化完成！');
}

if (require.main === module) {
  (async () => {
    try {
      await initDatabase();
      process.exit(0);
    } catch (err) {
      console.error('数据库初始化失败:', err.message);
      process.exit(1);
    }
  })();
}

module.exports = initDatabase;
