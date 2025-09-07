import sqlite3 from 'sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

// Setup __dirname in ES modules
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Open database connection
const dbFile = path.join(__dirname, 'data.sqlite');
const db = new sqlite3.Database(dbFile);

export async function getDb() {
  return db;
}

// Initialize tables
db.serialize(() => {
  db.run(`PRAGMA foreign_keys = ON;`);

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP 
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      price REAL NOT NULL,
      category TEXT NOT NULL,
      image TEXT
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS carts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER ,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS cart_items (
      cart_id INTEGER NOT NULL,
      item_id INTEGER NOT NULL,
      qty INTEGER NOT NULL CHECK (qty > 0),
      PRIMARY KEY (cart_id, item_id),
      FOREIGN KEY (cart_id) REFERENCES carts(id) ON DELETE CASCADE,
      FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
    )
  `);
});

// Seeding function
export async function seed() {
  db.get(`SELECT COUNT(*) as c FROM items;`, (err, row) => {
    if (err) {
      console.error("Error checking items:", err);
      return;
    }

    if (row.c > 0) {
      console.log("Items already exist, skipping seed.");
      return;
    }

    const sample = [
      { name: 'Wireless Headphones', description: 'Bluetooth 5.3, ANC', price: 89.99, category: 'Electronics', image: 'https://picsum.photos/seed/hp/600/400' },
      { name: 'Coffee Grinder', description: 'Burr grinder, 35 settings', price: 59.99, category: 'Home', image: 'https://picsum.photos/seed/cg/600/400' },
      { name: 'Yoga Mat', description: 'Non-slip, 6mm', price: 24.99, category: 'Fitness', image: 'https://picsum.photos/seed/ym/600/400' },
      { name: 'Mechanical Keyboard', description: 'Hot-swap, RGB', price: 129.0, category: 'Electronics', image: 'https://picsum.photos/seed/mk/600/400' },
      { name: 'Water Bottle', description: 'Insulated, 1L', price: 19.99, category: 'Outdoors', image: 'https://picsum.photos/seed/wb/600/400' }
    ];

    const stmt = db.prepare(`INSERT INTO items (name, description, price, category, image) VALUES (?, ?, ?, ?, ?)`);

    for (const it of sample) {
      stmt.run(it.name, it.description, it.price, it.category, it.image);
    }

    stmt.finalize(() => {
      console.log("Sample items seeded.");
    });
  });
}