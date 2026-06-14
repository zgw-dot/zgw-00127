# 费用报销预审与预算冻结系统

## 项目概述

一个完整的费用报销预审与预算冻结系统，支持员工提交报销单、按预算科目冻结余额、主管审批、财务复核入账的全流程管理。系统包含完整的预算管理、审批流程、附件管理、审计日志和报表导出功能。

## 技术栈

### 后端
- Node.js + Express
- SQLite3 数据库（持久化存储）
- JWT 身份认证
- Bcrypt 密码加密
- Multer 文件上传
- ExcelJS 报表导出

### 前端
- React 18 + TypeScript
- Vite 构建工具
- Tailwind CSS 3 样式框架
- React Router v6 路由
- Axios HTTP 客户端
- Zustand 状态管理
- Lucide React 图标库
- xlsx 前端导出

## 快速开始

### 1. 启动后端服务

```bash
cd backend
npm install
npm start
```

后端服务运行在: http://localhost:3001

### 2. 启动前端服务

```bash
cd frontend
npm install
npm run dev
```

前端服务运行在: http://localhost:5173

## 本地账号

系统初始化时会自动创建以下测试账号（密码均为 `123456`）：

| 用户名 | 角色 | 姓名 | 部门 | 权限说明 |
|--------|------|------|------|----------|
| admin | admin | 系统管理员 | 信息部 | 系统管理、预算配置、查看所有数据 |
| manager1 | manager | 张经理 | 研发部 | 审批本部门员工的报销单 |
| manager2 | manager | 刘经理 | 市场部 | 审批本部门员工的报销单 |
| finance | finance | 陈财务 | 财务部 | 财务复核、入账、导出报表、查看预算账本 |
| user1 | user | 李员工 | 研发部 | 创建、提交、修改报销单 |
| user2 | user | 王员工 | 研发部 | 创建、提交、修改报销单 |
| user3 | user | 赵员工 | 市场部 | 创建、提交、修改报销单 |

### 角色权限矩阵

| 功能 | 员工(user) | 主管(manager) | 财务(finance) | 管理员(admin) |
|------|-----------|--------------|--------------|--------------|
| 创建报销单 | ✅ | ✅ | ✅ | ✅ |
| 提交报销单 | ✅ | ✅ | ✅ | ✅ |
| 修改自己的报销单 | ✅(仅草稿/退回状态) | ✅(仅草稿/退回状态) | ✅(仅草稿/退回状态) | ✅ |
| 删除自己的报销单 | ✅(仅草稿状态) | ✅(仅草稿状态) | ✅(仅草稿状态) | ✅ |
| 上传附件 | ✅ | ✅ | ✅ | ✅ |
| 主管审批 | ❌ | ✅(仅本部门) | ❌ | ❌ |
| 主管拒绝 | ❌ | ✅(仅本部门) | ❌ | ❌ |
| 主管退回 | ❌ | ✅(仅本部门) | ❌ | ❌ |
| 财务审批入账 | ❌ | ❌ | ✅ | ❌ |
| 财务拒绝 | ❌ | ❌ | ✅ | ❌ |
| 查看待审批列表 | ❌ | ✅ | ✅ | ❌ |
| 查看预算账本 | ❌ | ❌ | ✅ | ✅ |
| 预算科目管理 | ❌ | ❌ | ❌ | ✅ |
| 导出报表 | ❌ | ❌ | ✅ | ✅ |
| 查看审计日志 | ❌ | ❌ | ✅ | ✅ |

## 业务流程

### 主流程（提交→审批→入账）

```
员工创建报销单
    ↓
员工提交报销单 → 系统按预算科目冻结可用余额
    ↓
主管审批
    ├─ 同意 → 进入财务复核
    ├─ 拒绝 → 释放冻结余额，流程结束
    └─ 退回 → 释放冻结余额，员工可修改后重新提交
    ↓
财务复核
    ├─ 同意 → 释放冻结余额，增加已入账余额
    └─ 拒绝 → 释放冻结余额，流程结束
```

### 状态流转说明

| 状态 | 说明 | 可流转到 |
|------|------|----------|
| draft | 草稿 | pending_manager (提交) |
| pending_manager | 待主管审批 | pending_finance (主管同意) / manager_rejected (主管拒绝) / returned (主管退回) |
| pending_finance | 待财务复核 | posted (财务同意) / finance_rejected (财务拒绝) |
| posted | 已入账 | (终态) |
| manager_rejected | 主管拒绝 | (终态) |
| finance_rejected | 财务拒绝 | (终态) |
| returned | 已退回 | pending_manager (重新提交) |

## 预算管理

### 三类余额

- **可用余额 (available_amount)**: 当前可用于报销的预算余额
- **冻结余额 (frozen_amount)**: 已提交报销单但尚未入账的金额
- **已入账余额 (posted_amount)**: 已完成财务入账的金额

### 预算公式

```
预算总额 = 可用余额 + 冻结余额 + 已入账余额
```

### 预算变动类型

| 变动类型 | 触发时机 | 可用余额 | 冻结余额 | 已入账余额 |
|----------|----------|----------|----------|------------|
| freeze (冻结) | 员工提交报销单 | - 金额 | + 金额 | 不变 |
| unfreeze (释放) | 主管/财务拒绝、主管退回 | + 金额 | - 金额 | 不变 |
| post (入账) | 财务同意入账 | 不变 | - 金额 | + 金额 |
| refreeze (重新冻结) | 员工修改后重新提交 | - 新金额 | + 新金额 | 不变 |

每笔预算变动都会关联对应单据号，并记录在 `budget_transactions` 表中，可追溯审计。

## 数据核对方法

### 方法一：预算账本核对

1. 用财务账号 (finance/123456) 登录
2. 进入"预算账本"页面
3. 核对以下公式：
   ```
   预算总额 = 可用余额 + 冻结余额 + 已入账余额
   ```
4. 点击预算科目的"变动流水"，查看每笔变动的单据号和金额

### 方法二：单据状态与预算一致性核对

1. 导出预算报表（财务→报表导出→预算账本）
2. 导出报销明细报表（财务→报表导出→报销明细）
3. 核对：
   - 所有状态为 `pending_manager` 或 `pending_finance` 的报销单金额合计 = 预算账本"冻结总额"
   - 所有状态为 `posted` 的报销单金额合计 = 预算账本"已入账总额"

### 方法三：重启持久化验证

1. 记录当前预算账本数据（可用、冻结、已入账）
2. 记录当前报销单状态和金额
3. 重启后端服务 (`Ctrl+C` 后重新 `npm start`)
4. 重新登录查看数据，确认数据一致

### 方法四：变动流水追溯

1. 进入"预算账本"页面
2. 点击任意预算科目的"变动流水"
3. 查看每笔变动的：
   - 变动类型（冻结/释放/入账/重新冻结）
   - 关联单据号
   - 变动金额
   - 变动前后余额
   - 操作人
   - 操作时间

## 验收测试路径

### 主流程测试

1. **提交报销单**
   - 用 user1 登录，创建报销单，选择预算科目，输入金额
   - 提交后查看对应预算科目的"可用余额"减少、"冻结余额"增加

2. **主管审批**
   - 用 manager1 登录，进入"待审批"页面
   - 审批 user1 的报销单（注意：主管不能审批自己的单据）

3. **财务入账**
   - 用 finance 登录，进入"待审批"页面
   - 财务审核通过后入账
   - 查看预算科目的"冻结余额"减少、"已入账余额"增加

### 异常路径测试

1. **超预算报销**
   - 创建报销单，金额超过预算科目可用余额
   - 提交时系统应提示"预算不足"

2. **金额为零**
   - 创建报销单，某条明细金额为 0
   - 系统应提示"金额必须大于0"

3. **主管审批自己单据**
   - 用 manager1 登录创建并提交报销单
   - 再用 manager1 审批该单据
   - 系统应提示"不能审批自己的报销单"

4. **财务拒绝后余额恢复**
   - 提交报销单，主管审批通过
   - 财务拒绝该单据
   - 查看预算科目，确认冻结余额已释放，可用余额恢复

5. **导入重复单号**
   - 创建报销单时手动指定单据号（如 BXTEST001）
   - 再创建另一张报销单使用相同的单据号
   - 系统应提示"单据号已存在"

6. **主管退回修改后重新提交**
   - 提交报销单
   - 主管退回该单据（释放冻结余额）
   - 员工修改明细（可调整金额、更换预算科目）
   - 重新提交，系统按新明细重新冻结预算

## 数据持久化说明

### 数据库文件

- 路径: `backend/database.sqlite`
- 采用 WAL 模式，支持并发读写
- 所有数据（预算、报销单、审批记录、附件信息、审计日志）均持久化存储

### 重启后数据一致性保证

1. 数据库使用事务保证预算操作的原子性
2. 所有状态变更同时更新对应的预算余额
3. 每张报销单的状态与对应预算科目的余额严格一致
4. 系统初始化时使用 `CREATE TABLE IF NOT EXISTS`，不会删除现有数据

### 重置数据库

如需重置数据库（清除所有测试数据）：

```bash
cd backend
# 删除数据库文件
del database.sqlite
del database.sqlite-wal
del database.sqlite-shm
# 重新启动服务，会自动重新创建表和种子数据
npm start
```

## API 接口

### 认证接口
- `POST /api/auth/login` - 登录
- `GET /api/auth/me` - 获取当前用户信息
- `POST /api/auth/logout` - 登出

### 预算接口
- `GET /api/budgets` - 预算科目列表
- `GET /api/budgets/:id` - 预算科目详情
- `GET /api/budgets/:id/transactions` - 预算变动流水
- `POST /api/budgets` - 创建预算科目（管理员）
- `PUT /api/budgets/:id` - 更新预算科目（管理员）
- `DELETE /api/budgets/:id` - 删除预算科目（管理员）

### 报销单接口
- `GET /api/expenses` - 报销单列表
- `GET /api/expenses/:id` - 报销单详情
- `POST /api/expenses` - 创建报销单
- `PUT /api/expenses/:id` - 修改报销单
- `DELETE /api/expenses/:id` - 删除报销单
- `POST /api/expenses/:id/submit` - 提交报销单
- `POST /api/expenses/:id/resubmit` - 重新提交报销单
- `POST /api/expenses/:id/attachments` - 上传附件
- `GET /api/expenses/:id/attachments` - 附件列表

### 审批接口
- `GET /api/approvals/pending` - 待审批列表
- `POST /api/approvals/:id/approve` - 审批通过
- `POST /api/approvals/:id/reject` - 拒绝
- `POST /api/approvals/:id/return` - 退回修改

### 报表接口
- `GET /api/reports/export?type=budget&year=2026` - 导出预算账本
- `GET /api/reports/export?type=expense&startDate=2026-01-01&endDate=2026-12-31` - 导出报销明细
- `GET /api/reports/audit-logs` - 审计日志

### 用户接口
- `GET /api/users` - 用户列表
- `GET /api/users/managers` - 主管列表
- `GET /api/users/departments` - 部门列表

## 目录结构

```
zgw-00127/
├── backend/                    # 后端项目
│   ├── config/                 # 配置
│   │   └── database.js         # 数据库连接
│   ├── middleware/             # 中间件
│   │   └── auth.js             # 认证中间件
│   ├── models/                 # 数据模型
│   │   ├── init.js             # 数据库初始化
│   │   ├── user.js             # 用户模型
│   │   ├── budget.js           # 预算模型
│   │   ├── expenseReport.js    # 报销单模型
│   │   └── auditLog.js         # 审计日志模型
│   ├── routes/                 # 路由
│   │   ├── auth.js             # 认证路由
│   │   ├── budgets.js          # 预算路由
│   │   ├── expenses.js         # 报销单路由
│   │   ├── approvals.js        # 审批路由
│   │   ├── reports.js          # 报表路由
│   │   └── users.js            # 用户路由
│   ├── utils/                  # 工具函数
│   │   └── helpers.js          # 辅助函数
│   ├── uploads/                # 附件上传目录
│   ├── .env                    # 环境变量
│   ├── package.json
│   ├── server.js               # 服务入口
│   └── database.sqlite         # SQLite数据库文件
├── frontend/                   # 前端项目
│   ├── src/
│   │   ├── api/                # API客户端
│   │   │   └── client.ts
│   │   ├── components/         # 通用组件
│   │   ├── pages/              # 页面组件
│   │   │   ├── Login.tsx
│   │   │   ├── Dashboard.tsx
│   │   │   ├── ExpenseList.tsx
│   │   │   ├── ExpenseCreate.tsx
│   │   │   ├── ExpenseEdit.tsx
│   │   │   ├── ExpenseDetail.tsx
│   │   │   ├── ApprovalList.tsx
│   │   │   ├── BudgetBook.tsx
│   │   │   └── Reports.tsx
│   │   ├── store/              # 状态管理
│   │   ├── types/              # TypeScript类型
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   ├── vite.config.ts
│   └── tailwind.config.js
└── README.md                   # 本文档
```

## 常见问题

### Q: 后端启动失败，提示端口被占用？
A: 3001端口被其他进程占用。执行 `Get-Process node | Stop-Process -Force` 杀掉所有node进程后重试。

### Q: 前端登录后提示无权限？
A: 请使用正确的账号登录，不同角色有不同的权限。参考"本地账号"部分。

### Q: 提交报销单时提示"预算科目不存在"？
A: 请先检查预算科目是否存在，或者用admin账号创建对应的预算科目。

### Q: 上传附件失败？
A: 检查 `backend/uploads` 目录是否存在，以及文件大小是否超过5MB限制。

### Q: 重启后数据丢失？
A: 确认 `backend/database.sqlite` 文件没有被删除。系统不会自动删除数据库文件。

## 许可证

MIT License
