const content = document.getElementById('app-content');
const modal = document.getElementById('modal-backdrop');
const modalContent = document.getElementById('modal-content');
const state = { page: 'dashboard', cache: {}, search: '', category: '', status: '' };
const titles = {
  dashboard: 'Dashboard', books: 'Books', borrow: 'Borrow a book',
  returns: 'Returns', history: 'Borrowing history', borrowers: 'Borrowers'
};

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const today = () => new Date().toISOString().slice(0, 10);
const formatDate = (value) => value ? new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
const fieldValue = (value) => escapeHtml(value ?? '');
const svgSearch = '<span aria-hidden="true">⌕</span>';

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers }
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return data;
}

function toast(message, error = false) {
  const item = document.createElement('div');
  item.className = `toast${error ? ' error' : ''}`;
  item.textContent = message;
  document.getElementById('toast-region').append(item);
  window.setTimeout(() => item.remove(), 4200);
}

function showError(error) {
  toast(error.message || 'Something went wrong. Please try again.', true);
}

function showAuth(setupRequired, expired = false) {
  closeModal();
  document.body.classList.add('auth-page');
  document.title = setupRequired ? 'Set up LibraryDesk' : 'Sign in — LibraryDesk';
  const heading = setupRequired ? 'Create your administrator account' : 'Welcome back to';
  const description = setupRequired
    ? 'Set up a secure account to manage your library. This account can be created only once.'
    : 'Sign in to continue to your library dashboard.';
  const form = setupRequired ? `
    <form data-form="setup">
      <div class="field"><label for="auth-username">Username</label><input class="form-control" id="auth-username" name="username" minlength="3" maxlength="60" autocomplete="username" required placeholder="Choose a username"></div>
      <div class="field"><label for="auth-password">Password</label><input class="form-control" id="auth-password" name="password" type="password" minlength="8" maxlength="128" autocomplete="new-password" required placeholder="At least 8 characters"></div>
      <div class="field"><label for="auth-confirm-password">Confirm password</label><input class="form-control" id="auth-confirm-password" name="confirm_password" type="password" minlength="8" maxlength="128" autocomplete="new-password" required placeholder="Enter your password again"></div>
      <button class="button auth-submit" type="submit">Create account <span aria-hidden="true">→</span></button>
    </form>` : `
    <form data-form="login">
      <div class="field"><label for="auth-username">Username</label><input class="form-control" id="auth-username" name="username" autocomplete="username" required placeholder="Your administrator username"></div>
      <div class="field"><label for="auth-password">Password</label><input class="form-control" id="auth-password" name="password" type="password" autocomplete="current-password" required placeholder="Your password"></div>
      <button class="button auth-submit" type="submit">Sign in <span aria-hidden="true">→</span></button>
    </form>`;
  content.innerHTML = `<section class="auth-card">
    <a class="brand auth-brand" href="#" aria-label="LibraryDesk"><span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M7 6.5c0-1.1.9-2 2-2h6v22H9c-1.1 0-2-.9-2-2v-18Zm18 0c0-1.1-.9-2-2-2h-6v22h6c1.1 0 2-.9 2-2v-18ZM10 9h2m5 0h5M10 13h2m5 0h5"/></svg></span><span>Library<span class="brand-light">Desk</span></span></a>
    <div class="eyebrow">${setupRequired ? 'FIRST-TIME SETUP' : 'LIBRARY ADMINISTRATION'}</div>
    <h1>${heading}</h1><p class="auth-description">${description}</p>
    ${expired ? '<div class="auth-message">Your session has expired. Please sign in again.</div>' : ''}
    ${form}<div class="auth-footer">Your account is protected with a secure password.</div>
  </section>`;
  const usernameInput = document.getElementById('auth-username');
  if (usernameInput) usernameInput.focus();
}

function showSignedIn(username) {
  document.body.classList.remove('auth-page');
  document.getElementById('logged-in-user').textContent = username;
  document.querySelector('.profile-row strong').textContent = username;
}

function pageHeading(title, description, action = '') {
  return `<div class="page-heading"><div><div class="eyebrow">LIBRARY OVERVIEW</div><h1>${title}</h1><p>${description}</p></div>${action}</div>`;
}

async function loadPageData() {
  if (state.page === 'dashboard') {
    const [stats, activities] = await Promise.all([
      api('/api/dashboard/stats'), api('/api/dashboard/recent-activities')
    ]);
    state.cache.dashboard = { stats, activities };
  } else if (state.page === 'books') {
    state.cache.books = await api('/api/books');
  } else if (state.page === 'borrow') {
    state.cache.borrowBooks = await api('/api/books');
  } else if (['returns', 'history'].includes(state.page)) {
    state.cache.borrowings = await api('/api/borrowings');
  } else if (state.page === 'borrowers') {
    state.cache.borrowers = await api('/api/borrowers');
  }
}

function renderDashboard({ stats, activities }) {
  const statCards = [
    ['Total books', stats.total_books, 'Across your entire collection', '▤', ''],
    ['Available books', stats.available_books, 'Ready to be borrowed', '✓', 'green'],
    ['Borrowed books', stats.borrowed_books, 'Currently checked out', '⇥', 'orange'],
    ['Registered borrowers', stats.total_borrowers, 'Active library members', '♙', 'purple']
  ];
  const cards = statCards.map(([label, value, note, icon, color]) => `
    <article class="stat-card"><div class="stat-top"><span>${label}</span><span class="stat-icon ${color}">${icon}</span></div>
    <div class="stat-value">${Number(value).toLocaleString()}</div><div class="stat-note">${note}</div></article>`).join('');
  const monthly = stats.monthly_activity || [];
  const maxValue = Math.max(1, ...monthly.flatMap((item) => [item.borrowed, item.returned]));
  const chart = monthly.map((item) => {
    const monthName = new Date(`${item.month}-01T00:00:00`).toLocaleDateString(undefined, { month: 'short' });
    const borrowHeight = Math.max(3, (item.borrowed / maxValue) * 100);
    const returnHeight = Math.max(3, (item.returned / maxValue) * 100);
    return `<div class="chart-column"><div class="chart-bars"><div class="chart-bar" style="height:${borrowHeight}%" title="${item.borrowed} borrowed"></div><div class="chart-bar returned" style="height:${returnHeight}%" title="${item.returned} returned"></div></div><div class="chart-label">${monthName}</div></div>`;
  }).join('');
  const recent = activities.recent_borrowings.slice(0, 5).map((item) => `
    <div class="activity-row"><span class="activity-avatar">${item.status === 'Returned' ? '↩' : '⇥'}</span>
      <div class="activity-copy"><strong>${escapeHtml(item.borrower_name)}</strong> ${item.status === 'Returned' ? 'returned' : 'borrowed'} <strong>${escapeHtml(item.book_title)}</strong></div>
      <span class="activity-date">${formatDate(item.return_date || item.borrow_date)}</span></div>`).join('');
  const added = activities.recent_books.slice(0, 5).map((book) => `
    <tr><td class="book-name">${escapeHtml(book.title)}</td><td>${escapeHtml(book.author)}</td><td>${escapeHtml(book.category)}</td></tr>`).join('');
  const returned = activities.recent_returns.slice(0, 5).map((item) => `
    <tr><td class="book-name">${escapeHtml(item.book_title)}</td><td>${escapeHtml(item.borrower_name)}</td><td>${formatDate(item.return_date)}</td></tr>`).join('');
  return `${pageHeading(`Good ${timeGreeting()}, Librarian`, 'Here’s what’s happening in your library today.',
    '<div class="toolbar-right"><button class="button secondary" data-action="add-book"><span class="button-icon">＋</span> Add a book</button><button class="button" data-action="quick-borrow"><span class="button-icon">＋</span> Record a borrowing</button></div>')}
    <section class="stats-grid">${cards}</section>
    <section class="dashboard-grid">
      <article class="panel"><div class="panel-head"><div><h2>Borrowing activity</h2><div class="panel-subtitle">Books borrowed and returned over the last 6 months</div></div>
        <button class="text-link" data-nav="history">View history →</button></div>
        <div class="chart-area"><div class="chart-legend"><span><i class="legend-dot"></i>Borrowed</span><span><i class="legend-dot returned"></i>Returned</span></div><div class="chart">${chart || '<div class="empty-state">No activity yet</div>'}</div></div></article>
      <article class="panel"><div class="panel-head"><div><h2>Recent activity</h2><div class="panel-subtitle">Latest lending updates</div></div><button class="text-link" data-nav="history">See all →</button></div>
        <div class="activity-list">${recent || '<div class="empty-state">No borrowing activity yet</div>'}</div></article>
    </section>
    <section class="dashboard-bottom">
      <article class="panel"><div class="panel-head"><div><h2>Recently added books</h2><div class="panel-subtitle">The newest additions to your collection</div></div><button class="text-link" data-nav="books">All books →</button></div>
        <table class="mini-table"><thead><tr><th>Title</th><th>Author</th><th>Category</th></tr></thead><tbody>${added || '<tr><td colspan="3" class="empty-state">No books found</td></tr>'}</tbody></table></article>
      <article class="panel"><div class="panel-head"><div><h2>Recent returns</h2><div class="panel-subtitle">Books checked back into the library</div></div><button class="text-link" data-nav="returns">Manage returns →</button></div>
        <table class="mini-table"><thead><tr><th>Book</th><th>Borrower</th><th>Returned</th></tr></thead><tbody>${returned || '<tr><td colspan="3" class="empty-state">No returned books yet</td></tr>'}</tbody></table></article>
    </section>`;
}

function timeGreeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
}

function searchBox(placeholder) {
  return `<label class="search-box">${svgSearch}<input id="table-search" type="search" placeholder="${placeholder}" value="${escapeHtml(state.search)}" autocomplete="off"></label>`;
}

function noRows(message, columns) {
  return `<tr><td colspan="${columns}" class="empty-state"><strong>${message}</strong>Try changing your search or filters.</td></tr>`;
}

function renderBooks() {
  const books = state.cache.books || [];
  const categories = [...new Set(books.map((book) => book.category))].sort();
  const filtered = books.filter((book) => {
    const term = state.search.toLowerCase();
    return (!term || [book.title, book.author, book.isbn].some((value) => value.toLowerCase().includes(term)))
      && (!state.category || book.category === state.category);
  });
  const rows = filtered.map((book) => {
    const available = Number(book.available_quantity);
    return `<tr><td><div class="book-cell"><span class="book-cover">▤</span><div><strong>${escapeHtml(book.title)}</strong><small>ISBN ${escapeHtml(book.isbn)}</small></div></div></td>
      <td>${escapeHtml(book.author)}</td><td><span class="pill">${escapeHtml(book.category)}</span></td>
      <td>${escapeHtml(book.publication_year)}</td><td>${book.quantity}</td><td><span class="pill ${available ? 'available' : 'borrowed'}">${available} available</span></td>
      <td><div class="table-actions"><button class="icon-button" data-action="edit-book" data-id="${book.id}" aria-label="Edit ${escapeHtml(book.title)}" title="Edit">✎</button>
      <button class="icon-button delete" data-action="delete-book" data-id="${book.id}" aria-label="Delete ${escapeHtml(book.title)}" title="Delete">⌫</button></div></td></tr>`;
  }).join('');
  return `${pageHeading('Book collection', 'Manage your library catalogue, stock, and availability.',
    '<button class="button" data-action="add-book"><span class="button-icon">＋</span> Add a book</button>')}
    <section class="table-card"><div class="table-toolbar"><div class="toolbar-left">${searchBox('Search by title, author or ISBN')}
      <select class="filter-select" id="category-filter" aria-label="Filter by category"><option value="">All categories</option>${categories.map((category) => `<option value="${escapeHtml(category)}" ${state.category === category ? 'selected' : ''}>${escapeHtml(category)}</option>`).join('')}</select></div>
      <div class="toolbar-right"><span class="stat-note">${filtered.length} book${filtered.length === 1 ? '' : 's'} in collection</span></div></div>
      <table class="data-table"><thead><tr><th>Book</th><th>Author</th><th>Category</th><th>Year</th><th>Total</th><th>Availability</th><th>Actions</th></tr></thead>
      <tbody>${rows || noRows('No books match your search.', 7)}</tbody></table>
      <div class="table-footer"><span>Showing ${filtered.length} of ${books.length} books</span><span>Inventory updates automatically when a book is borrowed or returned</span></div></section>`;
}

function borrowingRow(item, showReturn) {
  const overdue = item.status === 'Borrowed' && item.due_date < today();
  const badge = item.status === 'Returned' ? '<span class="pill returned">Returned</span>' :
    overdue ? '<span class="pill overdue">Overdue</span>' : '<span class="pill borrowed">Borrowed</span>';
  const action = showReturn && item.status === 'Borrowed'
    ? `<button class="button small secondary" data-action="return-book" data-id="${item.id}">Record return</button>` : '—';
  return `<tr><td><div class="book-cell"><span class="book-cover">${item.status === 'Returned' ? '↩' : '⇥'}</span><div><strong>${escapeHtml(item.book_title)}</strong><small>${escapeHtml(item.book_author || '')}</small></div></div></td>
    <td><strong>${escapeHtml(item.borrower_name)}</strong><small class="table-subline">${escapeHtml(item.student_number)}</small></td>
    <td>${formatDate(item.borrow_date)}</td><td>${formatDate(item.due_date)}</td><td>${formatDate(item.return_date)}</td><td>${badge}</td><td>${action}</td></tr>`;
}

function renderBorrowings() {
  const isReturns = state.page === 'returns';
  let records = state.cache.borrowings || [];
  if (isReturns) records = records.filter((record) => record.status === 'Borrowed');
  if (state.status) records = records.filter((record) => record.status === state.status);
  const term = state.search.toLowerCase();
  records = records.filter((record) => !term || [record.book_title, record.borrower_name, record.student_number].some((value) => value.toLowerCase().includes(term)));
  const rows = records.map((record) => borrowingRow(record, isReturns)).join('');
  const filters = !isReturns ? `<select class="filter-select" id="status-filter" aria-label="Filter by status"><option value="">All statuses</option>
    <option value="Borrowed" ${state.status === 'Borrowed' ? 'selected' : ''}>Borrowed</option><option value="Returned" ${state.status === 'Returned' ? 'selected' : ''}>Returned</option></select>` : '';
  return `${pageHeading(isReturns ? 'Book returns' : 'Borrowing history', isReturns ? 'Check in books and keep your available stock up to date.' : 'Review every loan, due date, and completed return.')}
    <section class="table-card"><div class="table-toolbar"><div class="toolbar-left">${searchBox('Search by borrower, student number or book')}${filters}</div>
    <div class="toolbar-right"><span class="stat-note">${records.length} ${isReturns ? 'currently borrowed' : 'records'}</span></div></div>
    <table class="data-table"><thead><tr><th>Book</th><th>Borrower</th><th>Borrowed</th><th>Due date</th><th>Returned</th><th>Status</th>${isReturns ? '<th>Action</th>' : '<th></th>'}</tr></thead>
    <tbody>${rows || noRows(isReturns ? 'There are no books to return.' : 'No borrowing records match your search.', 7)}</tbody></table>
    <div class="table-footer"><span>${records.length} record${records.length === 1 ? '' : 's'} shown</span><span>Stock is restored automatically after a return is recorded</span></div></section>`;
}

function renderBorrowers() {
  const borrowers = state.cache.borrowers || [];
  const term = state.search.toLowerCase();
  const filtered = borrowers.filter((borrower) => !term || [borrower.full_name, borrower.student_number, borrower.email].some((value) => value.toLowerCase().includes(term)));
  const rows = filtered.map((borrower) => `<tr><td><div class="book-cell"><div class="avatar">${escapeHtml(borrower.full_name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase())}</div><div><strong>${escapeHtml(borrower.full_name)}</strong><small>${escapeHtml(borrower.student_number)}</small></div></div></td>
    <td>${escapeHtml(borrower.email || '—')}</td><td>${escapeHtml(borrower.phone || '—')}</td><td>${formatDate(borrower.created_at.slice(0, 10))}</td>
    <td><div class="table-actions"><button class="icon-button" data-action="edit-borrower" data-id="${borrower.id}" aria-label="Edit ${escapeHtml(borrower.full_name)}" title="Edit">✎</button>
    <button class="icon-button delete" data-action="delete-borrower" data-id="${borrower.id}" aria-label="Delete ${escapeHtml(borrower.full_name)}" title="Delete">⌫</button></div></td></tr>`).join('');
  return `${pageHeading('Borrowers', 'Manage registered students and library members.',
    '<button class="button" data-action="add-borrower"><span class="button-icon">＋</span> Add borrower</button>')}
    <section class="table-card"><div class="table-toolbar"><div class="toolbar-left">${searchBox('Search name, student number or email')}</div><div class="toolbar-right"><span class="stat-note">${filtered.length} registered borrower${filtered.length === 1 ? '' : 's'}</span></div></div>
    <table class="data-table"><thead><tr><th>Borrower</th><th>Email</th><th>Phone</th><th>Registered</th><th>Actions</th></tr></thead><tbody>${rows || noRows('No borrowers match your search.', 5)}</tbody></table>
    <div class="table-footer"><span>Showing ${filtered.length} of ${borrowers.length} borrowers</span><span>Borrower records with lending history cannot be deleted</span></div></section>`;
}

function renderBorrowForm() {
  const books = (state.cache.borrowBooks || []).filter((book) => book.available_quantity > 0);
  const options = books.map((book) => `<option value="${book.id}">${escapeHtml(book.title)} — ${escapeHtml(book.author)} (${book.available_quantity} available)</option>`).join('');
  return `${pageHeading('Record a borrowing', 'Check out a book and register a borrower in one quick step.')}
    <div class="split-layout"><section class="panel form-panel"><h2>Borrowing details</h2><p>Enter the student’s details and set a due date for the selected book.</p>
      <form data-form="borrow"><div class="form-grid">
        <div class="field full"><label for="borrow-book">Book <span>*</span></label><select class="form-control" id="borrow-book" name="book_id" required><option value="">Select an available book</option>${options}</select></div>
        <div class="field"><label for="borrower-name">Borrower full name <span>*</span></label><input class="form-control" id="borrower-name" name="full_name" required placeholder="e.g. Alex Morgan"></div>
        <div class="field"><label for="student-number">Student / ID number <span>*</span></label><input class="form-control" id="student-number" name="student_number" required placeholder="e.g. STU-1042"></div>
        <div class="field"><label for="borrow-email">Email</label><input class="form-control" id="borrow-email" type="email" name="email" placeholder="student@school.edu"></div>
        <div class="field"><label for="borrow-phone">Phone</label><input class="form-control" id="borrow-phone" name="phone" placeholder="Optional contact number"></div>
        <div class="field"><label for="borrow-date">Borrowing date <span>*</span></label><input class="form-control" id="borrow-date" type="date" name="borrow_date" value="${today()}" required></div>
        <div class="field"><label for="due-date">Expected return date <span>*</span></label><input class="form-control" id="due-date" type="date" name="due_date" value="${new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)}" required></div>
      </div><div class="form-actions"><button class="button" type="submit">Confirm borrowing <span aria-hidden="true">→</span></button></div></form></section>
      <aside class="info-card"><h3>Before you check out</h3>
        <div class="info-line"><span class="info-bullet">1</span><span>Only books with available copies can be selected. Stock updates as soon as the loan is saved.</span></div>
        <div class="info-line"><span class="info-bullet">2</span><span>Existing borrowers are matched by their student / ID number. New borrowers are registered automatically.</span></div>
        <div class="info-line"><span class="info-bullet">3</span><span>When a book is returned, record it from the Returns page to restore its availability.</span></div>
        <button class="button secondary small" data-nav="returns" style="margin-top:8px">Go to returns →</button>
      </aside></div>`;
}

async function renderPage(refresh = true) {
  try {
    if (refresh) await loadPageData();
    document.getElementById('page-crumb').textContent = titles[state.page];
    document.title = `LibraryDesk — ${titles[state.page]}`;
    if (state.cache.dashboard) {
      document.getElementById('book-nav-count').textContent = state.cache.dashboard.stats.total_books;
    }
    if (state.page === 'dashboard') content.innerHTML = renderDashboard(state.cache.dashboard);
    else if (state.page === 'books') content.innerHTML = renderBooks();
    else if (state.page === 'borrow') content.innerHTML = renderBorrowForm();
    else if (state.page === 'returns' || state.page === 'history') content.innerHTML = renderBorrowings();
    else content.innerHTML = renderBorrowers();
  } catch (error) {
    if (error.status === 401) {
      showAuth(false, true);
      return;
    }
    content.innerHTML = `<section class="panel empty-state"><strong>Could not load this page.</strong>${escapeHtml(error.message)}<br><button class="button secondary small" data-action="retry" style="margin-top:15px">Try again</button></section>`;
    showError(error);
  }
}

function navigate(page) {
  if (!titles[page]) return;
  state.page = page;
  state.search = '';
  state.category = '';
  state.status = '';
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('mobile-overlay').classList.remove('visible');
  document.querySelectorAll('[data-nav]').forEach((item) => item.classList.toggle('active', item.dataset.nav === page));
  renderPage();
}

function openModal(title, html) {
  document.getElementById('modal-title').textContent = title;
  modalContent.innerHTML = html;
  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  const firstInput = modalContent.querySelector('input, select');
  if (firstInput) firstInput.focus();
}

function closeModal() {
  modal.hidden = true;
  document.body.style.overflow = '';
}

function bookForm(book = {}) {
  const editing = Boolean(book.id);
  return `<form data-form="book" data-id="${book.id || ''}"><div class="form-grid">
    <div class="field full"><label for="book-title">Book title <span>*</span></label><input class="form-control" id="book-title" name="title" required maxlength="200" value="${fieldValue(book.title)}" placeholder="Enter the book title"></div>
    <div class="field"><label for="book-author">Author <span>*</span></label><input class="form-control" id="book-author" name="author" required maxlength="150" value="${fieldValue(book.author)}" placeholder="Author name"></div>
    <div class="field"><label for="book-isbn">ISBN <span>*</span></label><input class="form-control" id="book-isbn" name="isbn" required maxlength="30" value="${fieldValue(book.isbn)}" placeholder="ISBN number"></div>
    <div class="field"><label for="book-category">Category <span>*</span></label><input class="form-control" id="book-category" name="category" required maxlength="80" value="${fieldValue(book.category)}" placeholder="e.g. Fiction"></div>
    <div class="field"><label for="book-publisher">Publisher <span>*</span></label><input class="form-control" id="book-publisher" name="publisher" required maxlength="150" value="${fieldValue(book.publisher)}" placeholder="Publisher name"></div>
    <div class="field"><label for="book-year">Publication year <span>*</span></label><input class="form-control" id="book-year" name="publication_year" type="number" min="0" max="${new Date().getFullYear() + 1}" required value="${fieldValue(book.publication_year)}" placeholder="${new Date().getFullYear()}"></div>
    <div class="field"><label for="book-quantity">Total quantity <span>*</span></label><input class="form-control" id="book-quantity" name="quantity" type="number" min="${editing ? book.quantity - book.available_quantity : 0}" required value="${fieldValue(book.quantity)}" placeholder="Number of copies"></div>
  </div><div class="form-actions"><button class="button secondary" type="button" data-close-modal>Cancel</button><button class="button" type="submit">${editing ? 'Save changes' : 'Add book'}</button></div></form>`;
}

function borrowerForm(borrower = {}) {
  const editing = Boolean(borrower.id);
  return `<form data-form="borrower" data-id="${borrower.id || ''}"><div class="form-grid">
    <div class="field full"><label for="member-name">Full name <span>*</span></label><input class="form-control" id="member-name" name="full_name" maxlength="150" required value="${fieldValue(borrower.full_name)}" placeholder="Student full name"></div>
    <div class="field"><label for="member-number">Student / ID number <span>*</span></label><input class="form-control" id="member-number" name="student_number" maxlength="60" required value="${fieldValue(borrower.student_number)}" placeholder="e.g. STU-1042"></div>
    <div class="field"><label for="member-email">Email</label><input class="form-control" id="member-email" name="email" type="email" maxlength="254" value="${fieldValue(borrower.email)}" placeholder="student@school.edu"></div>
    <div class="field full"><label for="member-phone">Phone</label><input class="form-control" id="member-phone" name="phone" maxlength="40" value="${fieldValue(borrower.phone)}" placeholder="Optional contact number"></div>
  </div><div class="form-actions"><button class="button secondary" type="button" data-close-modal>Cancel</button><button class="button" type="submit">${editing ? 'Save changes' : 'Add borrower'}</button></div></form>`;
}

function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

document.addEventListener('click', async (event) => {
  const nav = event.target.closest('[data-nav]');
  if (nav) {
    event.preventDefault();
    navigate(nav.dataset.nav);
    return;
  }
  if (event.target.closest('[data-close-modal]')) {
    closeModal();
    return;
  }
  const actionButton = event.target.closest('[data-action]');
  if (!actionButton) return;
  const { action, id } = actionButton.dataset;
  try {
    if (action === 'quick-borrow') navigate('borrow');
    else if (action === 'logout') {
      await api('/api/auth/logout', { method: 'POST' });
      state.cache = {};
      showAuth(false);
      toast('You have been signed out.');
    }
    else if (action === 'retry-auth') initialize();
    else if (action === 'retry') renderPage();
    else if (action === 'add-book') openModal('Add a book', bookForm());
    else if (action === 'edit-book') {
      const book = await api(`/api/books/${id}`);
      openModal('Edit book details', bookForm(book));
    } else if (action === 'delete-book') {
      const book = (state.cache.books || []).find((item) => String(item.id) === id);
      if (window.confirm(`Delete “${book ? book.title : 'this book'}”? This action cannot be undone.`)) {
        await api(`/api/books/${id}`, { method: 'DELETE' });
        toast('Book deleted.');
        delete state.cache.books;
        await renderPage();
      }
    } else if (action === 'add-borrower') openModal('Add a borrower', borrowerForm());
    else if (action === 'edit-borrower') {
      const borrower = (state.cache.borrowers || []).find((row) => String(row.id) === id);
      if (!borrower) throw new Error('Borrower not found.');
      openModal('Edit borrower details', borrowerForm(borrower));
    } else if (action === 'delete-borrower') {
      const borrower = (state.cache.borrowers || []).find((item) => String(item.id) === id);
      if (window.confirm(`Delete ${borrower ? borrower.full_name : 'this borrower'}? Borrowers with lending history cannot be deleted.`)) {
        await api(`/api/borrowers/${id}`, { method: 'DELETE' });
        toast('Borrower deleted.');
        delete state.cache.borrowers;
        await renderPage();
      }
    } else if (action === 'return-book') {
      if (window.confirm('Record this book as returned today?')) {
        await api(`/api/borrowings/${id}/return`, { method: 'PUT', body: JSON.stringify({ return_date: today() }) });
        toast('Return recorded. Book availability has been updated.');
        delete state.cache.borrowings;
        await renderPage();
      }
    }
  } catch (error) {
    showError(error);
  }
});

document.addEventListener('submit', async (event) => {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  const data = formData(form);
  const submitButton = form.querySelector('[type="submit"]');
  submitButton.disabled = true;
  try {
    if (form.dataset.form === 'setup' || form.dataset.form === 'login') {
      if (form.dataset.form === 'setup' && data.password !== data.confirm_password) {
        throw new Error('The passwords do not match.');
      }
      const endpoint = form.dataset.form === 'setup' ? '/api/auth/setup' : '/api/auth/login';
      const result = await api(endpoint, {
        method: 'POST',
        body: JSON.stringify({ username: data.username, password: data.password })
      });
      showSignedIn(result.username);
      state.cache = {};
      toast(form.dataset.form === 'setup' ? 'Administrator account created.' : 'Signed in successfully.');
      await navigate('dashboard');
    } else if (form.dataset.form === 'book') {
      const editing = Boolean(form.dataset.id);
      await api(editing ? `/api/books/${form.dataset.id}` : '/api/books', {
        method: editing ? 'PUT' : 'POST', body: JSON.stringify(data)
      });
      toast(editing ? 'Book details updated.' : 'Book added to the collection.');
      closeModal();
      delete state.cache.books;
      await renderPage();
    } else if (form.dataset.form === 'borrower') {
      const editing = Boolean(form.dataset.id);
      await api(editing ? `/api/borrowers/${form.dataset.id}` : '/api/borrowers', {
        method: editing ? 'PUT' : 'POST', body: JSON.stringify(data)
      });
      toast(editing ? 'Borrower details updated.' : 'Borrower registered.');
      closeModal();
      delete state.cache.borrowers;
      await renderPage();
    } else if (form.dataset.form === 'borrow') {
      await api('/api/borrowings', { method: 'POST', body: JSON.stringify(data) });
      toast('Borrowing recorded. Available stock has been updated.');
      state.cache.borrowings = null;
      state.cache.borrowBooks = null;
      await navigate('returns');
    }
  } catch (error) {
    showError(error);
    submitButton.disabled = false;
  }
});

document.addEventListener('input', (event) => {
  if (event.target.id !== 'table-search') return;
  state.search = event.target.value;
  renderPage(false);
  window.setTimeout(() => {
    const input = document.getElementById('table-search');
    if (input) {
      input.focus();
      input.setSelectionRange(state.search.length, state.search.length);
    }
  }, 0);
});

document.addEventListener('change', (event) => {
  if (event.target.id === 'category-filter') {
    state.category = event.target.value;
    renderPage(false);
  } else if (event.target.id === 'status-filter') {
    state.status = event.target.value;
    renderPage(false);
  }
});

modal.addEventListener('click', (event) => {
  if (event.target === modal) closeModal();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !modal.hidden) closeModal();
});

const overlay = document.createElement('div');
overlay.id = 'mobile-overlay';
overlay.className = 'mobile-overlay';
document.body.append(overlay);
document.getElementById('mobile-menu').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('open');
  overlay.classList.toggle('visible');
});
overlay.addEventListener('click', () => {
  document.getElementById('sidebar').classList.remove('open');
  overlay.classList.remove('visible');
});
document.getElementById('today-date').textContent = new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

async function initialize() {
  try {
    const status = await api('/api/auth/status');
    if (!status.authenticated) {
      showAuth(status.setup_required);
      return;
    }
    showSignedIn(status.username);
    navigate('dashboard');
  } catch (error) {
    content.innerHTML = `<section class="auth-card"><h1>Unable to connect</h1><p class="auth-description">${escapeHtml(error.message)}</p><button class="button" data-action="retry-auth">Try again</button></section>`;
    document.body.classList.add('auth-page');
  }
}

initialize();
