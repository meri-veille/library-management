const express = require('express');

function routerFor(db) {
  const router = express.Router();
  router.get('/stats', (req, res) => {
    const inventory = db.prepare(`
      SELECT COALESCE(SUM(quantity), 0) AS total_books,
        COALESCE(SUM(available_quantity), 0) AS available_books FROM books
    `).get();
    const activity = db.prepare(`
      SELECT COUNT(*) AS borrowed_books,
        (SELECT COUNT(*) FROM borrowers) AS total_borrowers
      FROM borrowings WHERE status = 'Borrowed'
    `).get();
    const months = db.prepare(`
      WITH RECURSIVE month_list(month, step) AS (
        SELECT date('now', 'start of month', '-5 months'), 0
        UNION ALL SELECT date(month, '+1 month'), step + 1 FROM month_list WHERE step < 5
      )
      SELECT strftime('%Y-%m', month_list.month) AS month,
        (SELECT COUNT(*) FROM borrowings br
          WHERE strftime('%Y-%m', br.borrow_date) = strftime('%Y-%m', month_list.month)) AS borrowed,
        (SELECT COUNT(*) FROM borrowings br
          WHERE br.return_date IS NOT NULL AND strftime('%Y-%m', br.return_date) = strftime('%Y-%m', month_list.month)) AS returned
      FROM month_list ORDER BY month
    `).all();
    res.json({ ...inventory, ...activity, monthly_activity: months });
  });

  router.get('/recent-activities', (req, res) => {
    const recentBooks = db.prepare('SELECT id, title, author, category, created_at FROM books ORDER BY created_at DESC, id DESC LIMIT 5').all();
    const recentBorrowings = db.prepare(`
      SELECT br.id, br.borrow_date, br.due_date, br.return_date, br.status,
        b.title AS book_title, bo.full_name AS borrower_name, bo.student_number
      FROM borrowings br JOIN books b ON b.id = br.book_id JOIN borrowers bo ON bo.id = br.borrower_id
      ORDER BY br.created_at DESC, br.id DESC LIMIT 8
    `).all();
    const recentReturns = db.prepare(`
      SELECT br.id, br.return_date, br.borrow_date, b.title AS book_title,
        bo.full_name AS borrower_name, bo.student_number
      FROM borrowings br JOIN books b ON b.id = br.book_id JOIN borrowers bo ON bo.id = br.borrower_id
      WHERE br.status = 'Returned' ORDER BY br.return_date DESC, br.id DESC LIMIT 5
    `).all();
    res.json({ recent_books: recentBooks, recent_borrowings: recentBorrowings, recent_returns: recentReturns });
  });
  return router;
}

module.exports = routerFor;
