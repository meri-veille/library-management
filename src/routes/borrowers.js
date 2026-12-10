const express = require('express');

function validateBorrower(body) {
  const errors = [];
  if (typeof body.full_name !== 'string' || !body.full_name.trim()) errors.push('full_name is required.');
  if (typeof body.student_number !== 'string' || !body.student_number.trim()) errors.push('student_number is required.');
  if (body.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) errors.push('email must be valid.');
  return errors;
}

function routerFor(db) {
  const router = express.Router();
  router.get('/', (req, res) => {
    const search = String(req.query.search || '').trim();
    const term = `%${search}%`;
    res.json(db.prepare(`
      SELECT * FROM borrowers
      WHERE ? = '' OR full_name LIKE ? OR student_number LIKE ? OR email LIKE ?
      ORDER BY full_name COLLATE NOCASE
    `).all(search, term, term, term));
  });
  router.post('/', (req, res) => {
    const errors = validateBorrower(req.body || {});
    if (errors.length) return res.status(400).json({ error: errors.join(' ') });
    try {
      const result = db.prepare(`
        INSERT INTO borrowers (full_name, student_number, email, phone) VALUES (?, ?, ?, ?)
      `).run(req.body.full_name.trim(), req.body.student_number.trim(), (req.body.email || '').trim(), (req.body.phone || '').trim());
      return res.status(201).json(db.prepare('SELECT * FROM borrowers WHERE id = ?').get(result.lastInsertRowid));
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') return res.status(409).json({ error: 'A borrower with this student number already exists.' });
      throw error;
    }
  });
  router.put('/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!db.prepare('SELECT id FROM borrowers WHERE id = ?').get(id)) return res.status(404).json({ error: 'Borrower not found.' });
    const errors = validateBorrower(req.body || {});
    if (errors.length) return res.status(400).json({ error: errors.join(' ') });
    try {
      db.prepare(`
        UPDATE borrowers SET full_name = ?, student_number = ?, email = ?, phone = ? WHERE id = ?
      `).run(req.body.full_name.trim(), req.body.student_number.trim(), (req.body.email || '').trim(), (req.body.phone || '').trim(), id);
      return res.json(db.prepare('SELECT * FROM borrowers WHERE id = ?').get(id));
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') return res.status(409).json({ error: 'A borrower with this student number already exists.' });
      throw error;
    }
  });
  router.delete('/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!db.prepare('SELECT id FROM borrowers WHERE id = ?').get(id)) return res.status(404).json({ error: 'Borrower not found.' });
    if (db.prepare('SELECT 1 FROM borrowings WHERE borrower_id = ? LIMIT 1').get(id)) {
      return res.status(409).json({ error: 'This borrower has borrowing history and cannot be deleted.' });
    }
    db.prepare('DELETE FROM borrowers WHERE id = ?').run(id);
    return res.status(204).end();
  });
  return router;
}

module.exports = routerFor;
