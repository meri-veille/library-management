const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

const seedBooks = [
  ['The Great Gatsby', 'F. Scott Fitzgerald', '9780743273565', 'Fiction', 'Scribner', 1925, 6],
  ['To Kill a Mockingbird', 'Harper Lee', '9780061120084', 'Fiction', 'J. B. Lippincott & Co.', 1960, 5],
  ['A Brief History of Time', 'Stephen Hawking', '9780553380163', 'Science', 'Bantam Books', 1988, 4],
  ['The Selfish Gene', 'Richard Dawkins', '9780198788607', 'Science', 'Oxford University Press', 1976, 3],
  ['Pride and Prejudice', 'Jane Austen', '9780141439518', 'Classics', 'T. Egerton', 1813, 5],
  ['The Hobbit', 'J. R. R. Tolkien', '9780547928227', 'Fantasy', 'George Allen & Unwin', 1937, 7],
  ['Clean Code', 'Robert C. Martin', '9780132350884', 'Technology', 'Prentice Hall', 2008, 4],
  ['The Diary of a Young Girl', 'Anne Frank', '9780553296983', 'History', 'Contact Publishing', 1947, 4]
];

const seedBorrowers = [
  ['Amelia Johnson', 'STU-1001', 'amelia.johnson@example.edu', '555-0101'],
  ['Noah Williams', 'STU-1002', 'noah.williams@example.edu', '555-0102'],
  ['Olivia Brown', 'STU-1003', 'olivia.brown@example.edu', '555-0103'],
  ['Liam Davis', 'STU-1004', 'liam.davis@example.edu', '555-0104'],
  ['Sophia Miller', 'STU-1005', 'sophia.miller@example.edu', '555-0105']
];

function initializeDatabase(databasePath = ':memory:') {
  if (databasePath !== ':memory:') {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  }
  const db = new Database(databasePath);
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS books (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      isbn TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      publisher TEXT NOT NULL,
      publication_year INTEGER NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity >= 0),
      available_quantity INTEGER NOT NULL CHECK (available_quantity >= 0),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      CHECK (available_quantity <= quantity)
    );
    CREATE TABLE IF NOT EXISTS borrowers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      student_number TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS borrowings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE RESTRICT,
      borrower_id INTEGER NOT NULL REFERENCES borrowers(id) ON DELETE RESTRICT,
      borrow_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      return_date TEXT,
      status TEXT NOT NULL DEFAULT 'Borrowed' CHECK (status IN ('Borrowed', 'Returned')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS admin_sessions (
      id TEXT PRIMARY KEY,
      admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_borrowings_status ON borrowings(status);
    CREATE INDEX IF NOT EXISTS idx_borrowings_book ON borrowings(book_id);
    CREATE INDEX IF NOT EXISTS idx_borrowings_borrower ON borrowings(borrower_id);
  `);

  if (db.prepare('SELECT COUNT(*) AS count FROM books').get().count === 0) {
    const seed = db.transaction(() => {
      const addBook = db.prepare(`
        INSERT INTO books (title, author, isbn, category, publisher, publication_year, quantity, available_quantity)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const [title, author, isbn, category, publisher, year, quantity] of seedBooks) {
        addBook.run(title, author, isbn, category, publisher, year, quantity, quantity);
      }

      const addBorrower = db.prepare(`
        INSERT INTO borrowers (full_name, student_number, email, phone) VALUES (?, ?, ?, ?)
      `);
      for (const borrower of seedBorrowers) addBorrower.run(...borrower);

      const today = new Date();
      const date = (offset) => {
        const value = new Date(today);
        value.setDate(value.getDate() + offset);
        return value.toISOString().slice(0, 10);
      };
      const addBorrowing = db.prepare(`
        INSERT INTO borrowings (book_id, borrower_id, borrow_date, due_date, return_date, status)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      addBorrowing.run(1, 1, date(-12), date(2), null, 'Borrowed');
      addBorrowing.run(3, 2, date(-8), date(6), null, 'Borrowed');
      addBorrowing.run(6, 3, date(-20), date(-6), date(-5), 'Returned');
      db.prepare('UPDATE books SET available_quantity = available_quantity - 1 WHERE id IN (1, 3)').run();
    });
    seed();
  }
  return db;
}

module.exports = { initializeDatabase };
