# LibraryDesk — Library Book Management System

A responsive library administration application built with HTML, CSS, vanilla JavaScript, Express, and SQLite. Books, borrowers, loans, returns, and dashboard figures are persisted in the local SQLite database.

## Requirements

- Node.js 20 or newer
- npm (included with Node.js)

## Run on Windows PowerShell

Open PowerShell in the project folder:

```powershell
cd "C:\Users\user\Desktop\Library management"
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000). Stop the server with `Ctrl+C`.

On the first visit, create the administrator username and password. Later visits show the sign-in form. The password is stored as a salted hash; the dashboard and library API require an authenticated session. Use **Log out** in the top bar to end the session.

For automatic restarts while developing:

```powershell
npm run dev
```

The database is created automatically at `database\library.db` the first time the server starts. The initial database includes eight sample books, five borrowers, and three borrowing records. Seed data is inserted only when the books table is empty. To use a different database file, set `DB_PATH` before starting:

```powershell
$env:DB_PATH = "C:\path\to\library.db"
npm start
```

The server uses port `3000` by default; override it with `$env:PORT = "3001"` if needed. Set `SESSION_SECRET` to a long, random value when you want login sessions to remain valid across server restarts:

```powershell
$env:SESSION_SECRET = "replace-with-a-long-random-secret"
npm start
```

## Run tests

```powershell
npm test
```

The Jest/Supertest suite uses isolated in-memory SQLite databases and does not change the on-disk application database.

## Features

- Dashboard with live copy counts, six-month borrowing/return chart, recent lending, book additions, and returns.
- Book catalogue CRUD, ISBN uniqueness, title/author/ISBN search, category filter, and stock validation.
- Borrower registration, editing, search, duplicate student-number prevention, and history-aware deletion.
- Transactional checkouts and returns with automatic inventory updates and duplicate-return protection.
- Borrowing-history search and status filter; overdue loan highlighting.
- One-time administrator setup, password login, signed HTTP-only session cookie, and logout.
- Responsive navigation, accessible forms/dialogs, confirmation prompts, and success/error notifications.

## API

- `GET /api/books?search=&category=`; `GET /api/books/:id`; `POST /api/books`; `PUT /api/books/:id`; `DELETE /api/books/:id`
- `GET /api/borrowers?search=`; `POST /api/borrowers`; `PUT /api/borrowers/:id`; `DELETE /api/borrowers/:id`
- `GET /api/borrowings?search=&status=`; `POST /api/borrowings`; `PUT /api/borrowings/:id/return`
- `GET /api/dashboard/stats`; `GET /api/dashboard/recent-activities`
- `GET /api/auth/status`; `POST /api/auth/setup`; `POST /api/auth/login`; `POST /api/auth/logout`

Borrowing requests accept `book_id`, `full_name`, `student_number`, `due_date`, optional `borrow_date`, `email`, and `phone`. Return requests may provide `return_date`; it defaults to today.

## Project structure

```text
library-book-management/
├── public/
│   ├── css/style.css
│   ├── js/app.js
│   └── index.html
├── src/
│   ├── config/database.js
│   ├── routes/
│   │   ├── auth.js
│   │   ├── books.js
│   │   ├── borrowers.js
│   │   ├── borrowings.js
│   │   └── dashboard.js
│   └── app.js
├── tests/api.test.js
├── database/                 # created automatically; local database ignored by Git
├── server.js
├── package.json
└── README.md
```

## Current scope

This is a local school/college library application with one administrator account. Role management, multiple administrator accounts, and deployment/DevOps configuration are not included.
