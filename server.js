const path = require('node:path');
const { createApp } = require('./src/app');

const port = Number(process.env.PORT) || 3000;
const databasePath = process.env.DB_PATH || path.join(__dirname, 'database', 'library.db');
const app = createApp({ databasePath });

app.listen(port, () => {
  console.log(`Library Management System is running at http://localhost:${port}`);
});
