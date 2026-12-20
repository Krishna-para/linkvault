const { Pool } = require('pg');
const config = require('../config');

const pool = new Pool({
  connectionString: config.databaseUrl,
  max: Number(process.env.DB_POOL_MAX || 5),
  // close idle connections quickly: Neon pauses the database when nobody is connected, which saves free hours
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 15_000, // a paused Neon database takes a moment to wake
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL error', err);
});

/** Run a function inside a transaction. */
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  pool,
  query: (text, params) => pool.query(text, params),
  withTransaction,
};
