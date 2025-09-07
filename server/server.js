import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import { getDb, seed } from "./db.js";
import { signup, login, authRequired } from "./auth.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const PORT = 5000;

// --- Auth Routes ---
app.post("/api/signup", signup);
app.post("/api/login", login);

// --- Item CRUD ---
app.get("/api/items", async (req, res) => {
  const db = await getDb();
  const { category, minPrice, maxPrice } = req.query;

  let query = "SELECT * FROM items WHERE 1=1";
  const params = [];

  if (category) {
    query += " AND category = ?";
    params.push(category);
  }
  if (minPrice) {
    query += " AND price >= ?";
    params.push(minPrice);
  }
  if (maxPrice) {
    query += " AND price <= ?";
    params.push(maxPrice);
  }

  const items = await db.all(query, params);
  res.json(items);
});

// --- Cart APIs (protected) ---
app.get("/api/cart", authRequired, async (req, res) => {
  const db = await getDb();
  const cart = await db.all(
    `SELECT i.id, i.name, i.price, ci.qty 
     FROM cart_items ci 
     JOIN items i ON ci.item_id = i.id 
     WHERE ci.cart_id = (SELECT id FROM carts WHERE user_id = ?)`,
    [req.user.id]
  );
  res.json(cart);
});

app.post("/api/cart/add", authRequired, async (req, res) => {
  const { itemId, qty } = req.body;
  const db = await getDb();

  // Ensure user has a cart
  let cart = await db.get("SELECT id FROM carts WHERE user_id = ?", [req.user.id]);
  if (!cart) {
    await db.run("INSERT INTO carts (user_id) VALUES (?)", [req.user.id]);
    cart = await db.get("SELECT id FROM carts WHERE user_id = ?", [req.user.id]);
  }

  // Insert/update cart item
  await db.run(
    `INSERT INTO cart_items (cart_id, item_id, qty) 
     VALUES (?, ?, ?)
     ON CONFLICT(cart_id, item_id) DO UPDATE SET qty = qty + ?`,
    [cart.id, itemId, qty, qty]
  );

  res.json({ message: "Item added to cart" });
});

app.post("/api/cart/remove", authRequired, async (req, res) => {
  const { itemId } = req.body;
  const db = await getDb();

  const cart = await db.get("SELECT id FROM carts WHERE user_id = ?", [req.user.id]);
  if (!cart) return res.status(400).json({ error: "Cart not found" });

  await db.run("DELETE FROM cart_items WHERE cart_id = ? AND item_id = ?", [cart.id, itemId]);
  res.json({ message: "Item removed from cart" });
});

// --- Start server ---
const db = await getDb();
await seed(db);

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});