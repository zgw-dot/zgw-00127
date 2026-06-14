const { runAsync, getAsync, allAsync, executeTransaction } = require('../config/database');
const AuditLog = require('./auditLog');

class Budget {
  static async getBudgetById(id) {
    return await getAsync(`
      SELECT b.*, u.name as created_by_name
      FROM budgets b
      LEFT JOIN users u ON b.created_by = u.id
      WHERE b.id = ?
    `, [id]);
  }

  static async getBudgetByDeptAndCategory(department, category, year = null) {
    if (!year) {
      year = new Date().getFullYear();
    }
    
    return await getAsync(`
      SELECT b.*, u.name as created_by_name
      FROM budgets b
      LEFT JOIN users u ON b.created_by = u.id
      WHERE b.department = ? AND b.category = ? AND b.year = ?
    `, [department, category, year]);
  }

  static async getBudgets(filters = {}, page = 1, pageSize = 20) {
    const { limit, offset } = require('../utils/helpers').pagination(page, pageSize);
    
    const conditions = [];
    const params = [];
    
    if (filters.department) {
      conditions.push('b.department = ?');
      params.push(filters.department);
    }
    if (filters.category) {
      conditions.push('b.category = ?');
      params.push(filters.category);
    }
    if (filters.year) {
      conditions.push('b.year = ?');
      params.push(filters.year);
    }
    
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    
    const { total } = await getAsync(`
      SELECT COUNT(*) as total FROM budgets b ${whereClause}
    `, params);
    
    const budgets = await allAsync(`
      SELECT b.*, u.name as created_by_name
      FROM budgets b
      LEFT JOIN users u ON b.created_by = u.id
      ${whereClause}
      ORDER BY b.year DESC, b.department, b.category
      LIMIT ? OFFSET ?
    `, [...params, limit, offset]);
    
    return {
      list: budgets,
      total,
      page: parseInt(page, 10) || 1,
      pageSize: limit
    };
  }

  static async checkBudgetAvailable(budgetId, amount) {
    const budget = await this.getBudgetById(budgetId);
    if (!budget) {
      throw new Error('预算不存在');
    }
    
    const available = budget.available_amount;
    return {
      sufficient: available >= amount,
      available,
      requested: amount,
      deficit: amount > available ? amount - available : 0
    };
  }

  static async addTransaction(budgetId, reportNo, type, amount, userId, remark = null, ip = null) {
    const budget = await this.getBudgetById(budgetId);
    if (!budget) {
      throw new Error('预算不存在');
    }
    
    const balanceBefore = budget.available_amount;
    let balanceAfter = balanceBefore;
    
    switch (type) {
      case 'freeze':
        balanceAfter = balanceBefore - amount;
        break;
      case 'unfreeze':
      case 'reverse_freeze':
        balanceAfter = balanceBefore + amount;
        break;
      case 'post':
      case 'reject':
        break;
      default:
        break;
    }
    
    const result = await runAsync(`
      INSERT INTO budget_transactions (budget_id, report_no, transaction_type, amount, balance_before, balance_after, remark, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [budgetId, reportNo, type, amount, balanceBefore, balanceAfter, remark, userId]);
    
    await AuditLog.logAction(
      userId,
      `budget_transaction_${type}`,
      'budget_transaction',
      result.lastID,
      reportNo,
      null,
      { budget_id: budgetId, report_no: reportNo, type, amount, remark },
      ip
    );
    
    return result.lastID;
  }

  static async freezeBudget(reportNo, budgetId, amount, userId, ip = null) {
    const checkResult = await this.checkBudgetAvailable(budgetId, amount);
    if (!checkResult.sufficient) {
      throw new Error(`预算不足，可用余额: ${checkResult.available}，申请金额: ${amount}`);
    }
    
    return await executeTransaction(async ({ runAsync, getAsync }) => {
      await runAsync(`
        UPDATE budgets 
        SET available_amount = available_amount - ?, 
            frozen_amount = frozen_amount + ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [amount, amount, budgetId]);
      
      await this.addTransaction(budgetId, reportNo, 'freeze', amount, userId, '预算冻结', ip);
      
      const budget = await getAsync(`
        SELECT b.*, u.name as created_by_name
        FROM budgets b
        LEFT JOIN users u ON b.created_by = u.id
        WHERE b.id = ?
      `, [budgetId]);
      
      await AuditLog.logAction(
        userId,
        'budget_freeze',
        'budget',
        budgetId,
        reportNo,
        { available_amount: budget.available_amount + amount, frozen_amount: budget.frozen_amount - amount },
        { available_amount: budget.available_amount, frozen_amount: budget.frozen_amount, amount },
        ip
      );
      
      return budget;
    });
  }

  static async unfreezeBudget(reportNo, budgetId, amount, userId, ip = null) {
    const budget = await this.getBudgetById(budgetId);
    if (!budget) {
      throw new Error('预算不存在');
    }
    
    if (budget.frozen_amount < amount) {
      throw new Error(`冻结金额不足，冻结余额: ${budget.frozen_amount}，释放金额: ${amount}`);
    }
    
    return await executeTransaction(async ({ runAsync, getAsync }) => {
      await runAsync(`
        UPDATE budgets 
        SET available_amount = available_amount + ?, 
            frozen_amount = frozen_amount - ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [amount, amount, budgetId]);
      
      await this.addTransaction(budgetId, reportNo, 'unfreeze', amount, userId, '预算释放', ip);
      
      const updatedBudget = await getAsync(`
        SELECT b.*, u.name as created_by_name
        FROM budgets b
        LEFT JOIN users u ON b.created_by = u.id
        WHERE b.id = ?
      `, [budgetId]);
      
      await AuditLog.logAction(
        userId,
        'budget_unfreeze',
        'budget',
        budgetId,
        reportNo,
        { available_amount: budget.available_amount, frozen_amount: budget.frozen_amount },
        { available_amount: updatedBudget.available_amount, frozen_amount: updatedBudget.frozen_amount, amount },
        ip
      );
      
      return updatedBudget;
    });
  }

  static async postBudget(reportNo, budgetId, amount, userId, ip = null) {
    const budget = await this.getBudgetById(budgetId);
    if (!budget) {
      throw new Error('预算不存在');
    }
    
    if (budget.frozen_amount < amount) {
      throw new Error(`冻结金额不足，冻结余额: ${budget.frozen_amount}，入账金额: ${amount}`);
    }
    
    return await executeTransaction(async ({ runAsync, getAsync }) => {
      await runAsync(`
        UPDATE budgets 
        SET frozen_amount = frozen_amount - ?, 
            posted_amount = posted_amount + ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [amount, amount, budgetId]);
      
      await this.addTransaction(budgetId, reportNo, 'post', amount, userId, '预算入账', ip);
      
      const updatedBudget = await getAsync(`
        SELECT b.*, u.name as created_by_name
        FROM budgets b
        LEFT JOIN users u ON b.created_by = u.id
        WHERE b.id = ?
      `, [budgetId]);
      
      await AuditLog.logAction(
        userId,
        'budget_post',
        'budget',
        budgetId,
        reportNo,
        { frozen_amount: budget.frozen_amount, posted_amount: budget.posted_amount },
        { frozen_amount: updatedBudget.frozen_amount, posted_amount: updatedBudget.posted_amount, amount },
        ip
      );
      
      return updatedBudget;
    });
  }

  static async rejectBudget(reportNo, budgetId, amount, userId, ip = null) {
    const budget = await this.getBudgetById(budgetId);
    if (!budget) {
      throw new Error('预算不存在');
    }
    
    if (budget.frozen_amount < amount) {
      throw new Error(`冻结金额不足，冻结余额: ${budget.frozen_amount}，拒绝金额: ${amount}`);
    }
    
    return await executeTransaction(async ({ runAsync, getAsync }) => {
      await runAsync(`
        UPDATE budgets 
        SET available_amount = available_amount + ?, 
            frozen_amount = frozen_amount - ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [amount, amount, budgetId]);
      
      await this.addTransaction(budgetId, reportNo, 'reject', amount, userId, '预算拒绝，退回可用', ip);
      
      const updatedBudget = await getAsync(`
        SELECT b.*, u.name as created_by_name
        FROM budgets b
        LEFT JOIN users u ON b.created_by = u.id
        WHERE b.id = ?
      `, [budgetId]);
      
      await AuditLog.logAction(
        userId,
        'budget_reject',
        'budget',
        budgetId,
        reportNo,
        { available_amount: budget.available_amount, frozen_amount: budget.frozen_amount },
        { available_amount: updatedBudget.available_amount, frozen_amount: updatedBudget.frozen_amount, amount },
        ip
      );
      
      return updatedBudget;
    });
  }

  static async getTransactions(budgetId, page = 1, pageSize = 20) {
    const { limit, offset } = require('../utils/helpers').pagination(page, pageSize);
    
    const { total } = await getAsync(`
      SELECT COUNT(*) as total FROM budget_transactions WHERE budget_id = ?
    `, [budgetId]);
    
    const transactions = await allAsync(`
      SELECT bt.*, u.name as created_by_name
      FROM budget_transactions bt
      LEFT JOIN users u ON bt.created_by = u.id
      WHERE bt.budget_id = ?
      ORDER BY bt.created_at DESC
      LIMIT ? OFFSET ?
    `, [budgetId, limit, offset]);
    
    return {
      list: transactions,
      total,
      page: parseInt(page, 10) || 1,
      pageSize: limit
    };
  }

  static async getTransactionsByReportNo(reportNo) {
    return await allAsync(`
      SELECT bt.*, b.department, b.category, u.name as created_by_name
      FROM budget_transactions bt
      LEFT JOIN budgets b ON bt.budget_id = b.id
      LEFT JOIN users u ON bt.created_by = u.id
      WHERE bt.report_no = ?
      ORDER BY bt.created_at DESC
    `, [reportNo]);
  }

  static async create(data, userId, ip = null) {
    const { department, year, category, total_amount, description } = data;
    
    const existing = await this.getBudgetByDeptAndCategory(department, category, year);
    if (existing) {
      throw new Error('该部门该年度该类别的预算已存在');
    }
    
    const result = await runAsync(`
      INSERT INTO budgets (department, year, category, total_amount, available_amount, frozen_amount, posted_amount, description, created_by)
      VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?)
    `, [department, year, category, total_amount, total_amount, description, userId]);
    
    const budgetId = result.lastID;
    
    await AuditLog.logAction(
      userId,
      'create_budget',
      'budget',
      budgetId,
      null,
      null,
      { department, year, category, total_amount, description },
      ip
    );
    
    return this.getBudgetById(budgetId);
  }

  static async update(id, data, userId, ip = null) {
    const existing = await this.getBudgetById(id);
    if (!existing) {
      throw new Error('预算不存在');
    }
    
    const fields = [];
    const values = [];
    
    if (data.total_amount !== undefined) {
      const diff = data.total_amount - existing.total_amount;
      fields.push('total_amount = ?');
      fields.push('available_amount = available_amount + ?');
      values.push(data.total_amount, diff);
    }
    if (data.description !== undefined) {
      fields.push('description = ?');
      values.push(data.description);
    }
    
    if (fields.length === 0) {
      return existing;
    }
    
    fields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(id);
    
    await runAsync(`
      UPDATE budgets SET ${fields.join(', ')} WHERE id = ?
    `, values);
    
    await AuditLog.logAction(
      userId,
      'update_budget',
      'budget',
      id,
      null,
      existing,
      data,
      ip
    );
    
    return this.getBudgetById(id);
  }

  static async delete(id, userId, ip = null) {
    const existing = await this.getBudgetById(id);
    if (!existing) {
      throw new Error('预算不存在');
    }
    
    if (existing.posted_amount > 0 || existing.frozen_amount > 0) {
      throw new Error('预算存在已入账或已冻结金额，无法删除');
    }
    
    return await executeTransaction(async ({ runAsync }) => {
      await runAsync('DELETE FROM budget_transactions WHERE budget_id = ?', [id]);
      
      await runAsync('DELETE FROM budgets WHERE id = ?', [id]);
      
      await AuditLog.logAction(
        userId,
        'delete_budget',
        'budget',
        id,
        null,
        existing,
        null,
        ip
      );
    }).then(() => true);
  }
}

module.exports = Budget;
