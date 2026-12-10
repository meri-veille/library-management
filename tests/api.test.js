const request = require('supertest');
const { createApp } = require('../src/app');

const bookInput = {
  title: 'The Testing Book',
  author: 'A. Student',
  isbn: '9781234567890',
  category: 'Education',
  publisher: 'Campus Press',
  publication_year: 2024,
  quantity: 3
};

describe('Library management API', () => {
  let app;
  let db;

  beforeEach(() => {
    app = createApp({ databasePath: ':memory:', authEnabled: false });
    db = app.locals.db;
  });

  afterEach(() => db.close());

  test('lists seeded books and searches by title, author, and ISBN', async () => {
    const allBooks = await request(app).get('/api/books').expect(200);
    expect(allBooks.body).toHaveLength(8);
    const byTitle = await request(app).get('/api/books?search=Gatsby').expect(200);
    expect(byTitle.body.map((book) => book.title)).toEqual(['The Great Gatsby']);
    const byIsbn = await request(app).get('/api/books?search=9780061120084').expect(200);
    expect(byIsbn.body[0].author).toBe('Harper Lee');
    const byCategory = await request(app).get('/api/books?category=Science').expect(200);
    expect(byCategory.body).toHaveLength(2);
  });

  test('adds a book, rejects a duplicate ISBN, edits it, and deletes it', async () => {
    const created = await request(app).post('/api/books').send(bookInput).expect(201);
    expect(created.body).toMatchObject({ title: bookInput.title, quantity: 3, available_quantity: 3 });
    await request(app).post('/api/books').send(bookInput).expect(409);
    const updated = await request(app).put(`/api/books/${created.body.id}`).send({
      ...bookInput, title: 'The Updated Testing Book', quantity: 5
    }).expect(200);
    expect(updated.body).toMatchObject({ title: 'The Updated Testing Book', quantity: 5, available_quantity: 5 });
    await request(app).delete(`/api/books/${created.body.id}`).expect(204);
    await request(app).get(`/api/books/${created.body.id}`).expect(404);
  });

  test('validates new book input', async () => {
    const response = await request(app).post('/api/books').send({ title: 'Incomplete' }).expect(400);
    expect(response.body.error).toContain('author is required');
  });

  test('registers borrowers and rejects duplicate student numbers', async () => {
    const borrower = {
      full_name: 'Taylor Student', student_number: 'STU-9001',
      email: 'taylor@example.edu', phone: '555-0199'
    };
    const created = await request(app).post('/api/borrowers').send(borrower).expect(201);
    expect(created.body).toMatchObject({ full_name: borrower.full_name, student_number: borrower.student_number });
    await request(app).post('/api/borrowers').send(borrower).expect(409);
    await request(app).get('/api/borrowers?search=STU-9001').expect(200).expect((res) => {
      expect(res.body).toHaveLength(1);
    });
  });

  test('borrows an available book, creates its borrower, and reduces stock', async () => {
    const before = (await request(app).get('/api/books/1')).body.available_quantity;
    const result = await request(app).post('/api/borrowings').send({
      book_id: 1, full_name: 'Jordan Reader', student_number: 'STU-9002',
      borrow_date: '2026-01-10', due_date: '2026-01-24'
    }).expect(201);
    expect(result.body).toMatchObject({ book_title: 'The Great Gatsby', borrower_name: 'Jordan Reader', status: 'Borrowed' });
    expect((await request(app).get('/api/books/1')).body.available_quantity).toBe(before - 1);
    const borrowers = await request(app).get('/api/borrowers?search=STU-9002').expect(200);
    expect(borrowers.body).toHaveLength(1);
  });

  test('prevents borrowing an unavailable book and leaves stock unchanged', async () => {
    const created = await request(app).post('/api/books').send({ ...bookInput, isbn: '9780000000001', quantity: 0 }).expect(201);
    const response = await request(app).post('/api/borrowings').send({
      book_id: created.body.id, full_name: 'Casey Reader', student_number: 'STU-9003',
      borrow_date: '2026-01-10', due_date: '2026-01-24'
    }).expect(409);
    expect(response.body.error).toContain('No copies');
    expect((await request(app).get(`/api/books/${created.body.id}`)).body.available_quantity).toBe(0);
  });

  test('returns a borrowed book once and restores its stock', async () => {
    const before = (await request(app).get('/api/books/1')).body.available_quantity;
    const returnDate = new Date().toISOString().slice(0, 10);
    const returned = await request(app).put('/api/borrowings/1/return').send({ return_date: returnDate }).expect(200);
    expect(returned.body).toMatchObject({ status: 'Returned', return_date: returnDate });
    expect((await request(app).get('/api/books/1')).body.available_quantity).toBe(before + 1);
    await request(app).put(`/api/borrowings/${returned.body.id}/return`).send({ return_date: returnDate }).expect(409);
  });

  test('rejects calendar-invalid borrowing dates', async () => {
    const response = await request(app).post('/api/borrowings').send({
      book_id: 1, full_name: 'Morgan Reader', student_number: 'STU-9004',
      borrow_date: '2026-02-31', due_date: '2026-03-10'
    }).expect(400);
    expect(response.body.error).toContain('valid dates');
  });

  test('prevents reducing inventory below the quantity currently borrowed', async () => {
    const book = (await request(app).get('/api/books/1')).body;
    const response = await request(app).put('/api/books/1').send({
      ...book, quantity: 0
    }).expect(409);
    expect(response.body.error).toContain('currently borrowed');
  });

  test('reports real inventory, borrower, and borrowing totals on the dashboard', async () => {
    const response = await request(app).get('/api/dashboard/stats').expect(200);
    expect(response.body).toMatchObject({
      total_books: 38,
      available_books: 36,
      borrowed_books: 2,
      total_borrowers: 5
    });
    expect(response.body.monthly_activity).toHaveLength(6);
  });

  test('prevents deleting books and borrowers with borrowing history', async () => {
    await request(app).delete('/api/books/1').expect(409);
    await request(app).delete('/api/borrowers/1').expect(409);
  });
});
