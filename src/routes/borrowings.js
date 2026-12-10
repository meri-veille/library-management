const express = require('express');

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function routerFor(db) {
  const router = express.Router();
  router.get('/', (req, res) => {
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '').trim();
    const term = `%${search}%`;
    res.json(db.prepare(`
      SELECT br.id, br.book_id, br.borrower_id, br.borrow_date, br.due_date, br.return_date,
        br.status, br.created_at, b.title AS book_title, b.author AS book_author,
        bo.full_name AS borrower_name, bo.student_number
      FROM borrowings br
      JOIN books b ON b.id = br.book_id
      JOIN borrowers bo ON bo.id = br.borrower_id
      WHERE (? = '' OR br.status = ?)
        AND (? = '' OR bo.full_name LIKE ? OR bo.student_number LIKE ? OR b.title LIKE ?)
      ORDER BY CASE br.status WHEN 'Borrowed' THEN 0 ELSE 1 END, br.created_at DESC, br.id DESC
    `).all(status, status, search, term, term, term));
  });

  router.post('/', (req, res) => {
    const body = req.body || {};
    const bookId = Number(body.book_id);
    if (!Number.isInteger(bookId) || bookId < 1) return res.status(400).json({ error: 'A valid book_id is required.' });
    if (typeof body.full_name !== 'string' || !body.full_name.trim()) return res.status(400).json({ error: 'Borrower full name is required.' });
    if (typeof body.student_number !== 'string' || !body.student_number.trim()) return res.status(400).json({ error: 'Borrower student number is required.' });
    const borrowDate = body.borrow_date || new Date().toISOString().slice(0, 10);
    const dueDate = body.due_date;
    if (!isValidDate(borrowDate) || !isValidDate(dueDate)) return res.status(400).json({ error: 'Borrowing and due dates must be valid dates in YYYY-MM-DD format.' });
    if (dueDate < borrowDate) return res.status(400).json({ error: 'Due date cannot be before borrowing date.' });

    const transaction = db.transaction(() => {
      const book = db.prepare('SELECT id, available_quantity FROM books WHERE id = ?').get(bookId);
      if (!book) return { error: 'Book not found.', status: 404 };
      if (book.available_quantity < 1) return { error: 'No copies of this book are currently available.', status: 409 };
      const studentNumber = body.student_number.trim();
      let borrower = db.prepare('SELECT id FROM borrowers WHERE student_number = ?').get(studentNumber);
      if (borrower) {
        db.prepare('UPDATE borrowers SET full_name = ?, email = ?, phone = ? WHERE id = ?')
          .run(body.full_name.trim(), (body.email || '').trim(), (body.phone || '').trim(), borrower.id);
      } else {
        const result = db.prepare('INSERT INTO borrowers (full_name, student_number, email, phone) VALUES (?, ?, ?, ?)')
          .run(body.full_name.trim(), studentNumber, (body.email || '').trim(), (body.phone || '').trim());
        borrower = { id: result.lastInsertRowid };
      }
      db.prepare('UPDATE books SET available_quantity = available_quantity - 1 WHERE id = ? AND available_quantity > 0').run(bookId);
      const result = db.prepare(`
        INSERT INTO borrowings (book_id, borrower_id, borrow_date, due_date) VALUES (?, ?, ?, ?)
      `).run(bookId, borrower.id, borrowDate, dueDate);
      return { borrowing: db.prepare(`
        SELECT br.*, b.title AS book_title, bo.full_name AS borrower_name, bo.student_number
        FROM borrowings br JOIN books b ON b.id = br.book_id JOIN borrowers bo ON bo.id = br.borrower_id
        WHERE br.id = ?
      `).get(result.lastInsertRowid) };
    });

    const result = transaction();
    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.status(201).json(result.borrowing);
  });

  router.put('/:id/return', (req, res) => {
    const id = Number(req.params.id);
    const returnDate = (req.body || {}).return_date || new Date().toISOString().slice(0, 10);
    if (!isValidDate(returnDate)) return res.status(400).json({ error: 'return_date must be a valid date in YYYY-MM-DD format.' });
    const transaction = db.transaction(() => {
      const borrowing = db.prepare('SELECT * FROM borrowings WHERE id = ?').get(id);
      if (!borrowing) return { error: 'Borrowing record not found.', status: 404 };
      if (borrowing.status === 'Returned') return { error: 'This borrowing record has already been returned.', status: 409 };
      if (returnDate < borrowing.borrow_date) return { error: 'Return date cannot be before borrowing date.', status: 400 };
      db.prepare("UPDATE borrowings SET status = 'Returned', return_date = ? WHERE id = ? AND status = 'Borrowed'").run(returnDate, id);
      db.prepare('UPDATE books SET available_quantity = available_quantity + 1 WHERE id = ?').run(borrowing.book_id);
      return { borrowing: db.prepare(`
        SELECT br.*, b.title AS book_title, bo.full_name AS borrower_name, bo.student_number
        FROM borrowings br JOIN books b ON b.id = br.book_id JOIN borrowers bo ON bo.id = br.borrower_id
        WHERE br.id = ?
      `).get(id) };
    });
    const result = transaction();
    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.json(result.borrowing);
  });
  return router;
}

module.exports = routerFor;
