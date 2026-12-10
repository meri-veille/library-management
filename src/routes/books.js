const express = require('express');

const fields = ['title', 'author', 'isbn', 'category', 'publisher', 'publication_year', 'quantity'];

function validateBook(body) {
  const errors = [];
  for (const field of fields.slice(0, 5)) {
    if (typeof body[field] !== 'string' || !body[field].trim()) errors.push(`${field} is required.`);
  }
  const year = Number(body.publication_year);
  const quantity = Number(body.quantity);
  if (!Number.isInteger(year) || year < 0 || year > new Date().getFullYear() + 1) {
    errors.push('publication_year must be a valid year.');
  }
  if (!Number.isInteger(quantity) || quantity < 0) errors.push('quantity must be a non-negative whole number.');
  return errors;
}

function routerFor(db) {
  const router = express.Router();
  router.get('/', (req, res) => {
    const search = String(req.query.search || '').trim();
    const category = String(req.query.category || '').trim();
    const query = `
      SELECT * FROM books
      WHERE (? = '' OR title LIKE ? OR author LIKE ? OR isbn LIKE ?)
        AND (? = '' OR category = ?)
      ORDER BY created_at DESC, id DESC
    `;
    const term = `%${search}%`;
    res.json(db.prepare(query).all(search, term, term, term, category, category));
  });

  router.get('/:id', (req, res) => {
    const book = db.prepare('SELECT * FROM books WHERE id = ?').get(Number(req.params.id));
    if (!book) return res.status(404).json({ error: 'Book not found.' });
    return res.json(book);
  });

  router.post('/', (req, res) => {
    const errors = validateBook(req.body || {});
    if (errors.length) return res.status(400).json({ error: errors.join(' ') });
    try {
      const result = db.prepare(`
        INSERT INTO books (title, author, isbn, category, publisher, publication_year, quantity, available_quantity)
        VALUES (@title, @author, @isbn, @category, @publisher, @publication_year, @quantity, @quantity)
      `).run({
        ...req.body,
        title: req.body.title.trim(),
        author: req.body.author.trim(),
        isbn: req.body.isbn.trim(),
        category: req.body.category.trim(),
        publisher: req.body.publisher.trim(),
        publication_year: Number(req.body.publication_year),
        quantity: Number(req.body.quantity)
      });
      return res.status(201).json(db.prepare('SELECT * FROM books WHERE id = ?').get(result.lastInsertRowid));
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') return res.status(409).json({ error: 'A book with this ISBN already exists.' });
      throw error;
    }
  });

  router.put('/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM books WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Book not found.' });
    const errors = validateBook(req.body || {});
    if (errors.length) return res.status(400).json({ error: errors.join(' ') });
    const borrowed = existing.quantity - existing.available_quantity;
    const quantity = Number(req.body.quantity);
    if (quantity < borrowed) return res.status(409).json({ error: `Quantity cannot be less than the ${borrowed} copies currently borrowed.` });
    try {
      db.prepare(`
        UPDATE books SET title = @title, author = @author, isbn = @isbn, category = @category,
          publisher = @publisher, publication_year = @publication_year, quantity = @quantity,
          available_quantity = @quantity - @borrowed
        WHERE id = @id
      `).run({
        ...req.body,
        title: req.body.title.trim(),
        author: req.body.author.trim(),
        isbn: req.body.isbn.trim(),
        category: req.body.category.trim(),
        publisher: req.body.publisher.trim(),
        publication_year: Number(req.body.publication_year),
        quantity,
        borrowed,
        id
      });
      return res.json(db.prepare('SELECT * FROM books WHERE id = ?').get(id));
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') return res.status(409).json({ error: 'A book with this ISBN already exists.' });
      throw error;
    }
  });

  router.delete('/:id', (req, res) => {
    const id = Number(req.params.id);
    const book = db.prepare('SELECT id FROM books WHERE id = ?').get(id);
    if (!book) return res.status(404).json({ error: 'Book not found.' });
    if (db.prepare('SELECT 1 FROM borrowings WHERE book_id = ? LIMIT 1').get(id)) {
      return res.status(409).json({ error: 'This book has borrowing history and cannot be deleted.' });
    }
    db.prepare('DELETE FROM books WHERE id = ?').run(id);
    return res.status(204).end();
  });
  return router;
}

module.exports = routerFor;
