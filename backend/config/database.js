const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = process.env.DB_PATH || path.join(__dirname, '../database.sqlite');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) console.error('数据库连接失败:', err.message);
  else console.log('已连接到 SQLite 数据库');
});

let inTransaction = false;
let transactionQueue = [];

db.run('PRAGMA journal_mode = WAL');
db.run('PRAGMA foreign_keys = ON');

db.runAsync = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
};

db.getAsync = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
};

db.allAsync = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
};

db.execAsync = (sql) => {
  return new Promise((resolve, reject) => {
    db.exec(sql, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
};

db.executeTransaction = async (operations) => {
  if (inTransaction) {
    return operations({
      runAsync: db.runAsync,
      getAsync: db.getAsync,
      allAsync: db.allAsync,
      rollback: () => { throw new Error('嵌套事务无法回滚'); }
    });
  }

  inTransaction = true;
  try {
    await db.runAsync('BEGIN TRANSACTION');
    
    const rollback = async () => {
      if (inTransaction) {
        inTransaction = false;
        await db.runAsync('ROLLBACK');
      }
    };

    try {
      const result = await operations({
        runAsync: db.runAsync,
        getAsync: db.getAsync,
        allAsync: db.allAsync,
        rollback
      });
      
      if (inTransaction) {
        inTransaction = false;
        await db.runAsync('COMMIT');
      }
      
      return result;
    } catch (err) {
      if (inTransaction) {
        inTransaction = false;
        await db.runAsync('ROLLBACK');
      }
      throw err;
    }
  } catch (err) {
    inTransaction = false;
    throw err;
  }
};

module.exports = db;
module.exports.runAsync = db.runAsync;
module.exports.getAsync = db.getAsync;
module.exports.allAsync = db.allAsync;
module.exports.execAsync = db.execAsync;
module.exports.executeTransaction = db.executeTransaction;
