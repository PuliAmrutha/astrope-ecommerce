const API = (path, opts = {}) =>
  fetch(path, { headers: { 'Content-Type': 'application/json', ...(auth.token ? { Authorization: 'Bearer ' + auth.token } : {}) }, ...opts })
    .then(async r => (r.ok ? r.json() : Promise.reject(await r.json().catch(() => ({ error: r.statusText })))));

// --- Auth state (JWT in localStorage) ---
const auth = {
  get token() { return localStorage.getItem('token') || ''; },
  set token(v) { v ? localStorage.setItem('token', v) : localStorage.removeItem('token'); },
  get isAuthed() { return !!this.token; }
};

// --- Local cart persistence (survives logout) ---
const localCart = {
  key: 'cart',
  get() { try { return JSON.parse(localStorage.getItem(this.key) || '[]'); } catch { return []; } },
  set(v) { localStorage.setItem(this.key, JSON.stringify(v)); updateCartCount(); },
  add(item, qty = 1) {
    const c = this.get();
    const idx = c.findIndex(ci => ci.itemId === item.id);
    if (idx >= 0) c[idx].qty += qty; else c.push({ itemId: item.id, name: item.name, price: item.price, image: item.image, category: item.category, qty });
    this.set(c);
  },
  remove(itemId) { this.set(this.get().filter(ci => ci.itemId !== itemId)); }
};

// When logged in, mirror local cart actions to backend for persistence there as well.
async function mirrorToBackendAdd(itemId, qty) {
  if (!auth.isAuthed) return;
  try { await API('/api/cart/add', { method: 'POST', body: JSON.stringify({ itemId, qty }) }); } catch {}
}
async function mirrorToBackendRemove(itemId) {
  if (!auth.isAuthed) return;
  try { await API(`/api/cart/${itemId}`, { method: 'DELETE' }); } catch {}
}

function updateCartCount() {
  const n = localCart.get().reduce((s, x) => s + x.qty, 0);
  document.getElementById('cartCount').textContent = n;
}

function setAuthArea() {
  const el = document.getElementById('authArea');
  if (auth.isAuthed) {
    el.innerHTML =`<span class="small">Signed in</span> <button id="logoutBtn" class="btn">Logout</button>`;
    document.getElementById('logoutBtn').onclick = () => {
      auth.token = '';
      render(location.hash || '#shop');
    };
  } else {
    el.innerHTML =` <a href="#login" class="btn alt">Sign in</a>`;
  }
}

function html(strings, ...vals) {
  return strings.reduce((acc, s, i) => acc + s + (vals[i] ?? ''), '');
}

// -------- Views --------
async function viewLogin() {
  const app = document.getElementById('app');
  app.innerHTML = html`
    <div class="card" style="max-width:520px;margin:40px auto;">
      <div class="vstack">
        <div>
          <div class="kicker">Welcome</div>
          <h2>Sign up or log in</h2>
        </div>
        <div class="vstack" id="authForms">
          <form id="signupForm" class="vstack">
            <label>Email</label>
            <input class="input" name="email" type="email" required />
            <label>Password</label>
            <input class="input" name="password" type="password" minlength="6" required />
            <button class="btn primary" type="submit">Sign up</button>
          </form>
          <div class="center small">— or —</div>
          <form id="loginForm" class="vstack">
            <label>Email</label>
            <input class="input" name="email" type="email" required />
            <label>Password</label>
            <input class="input" name="password" type="password" minlength="6" required />
            <button class="btn" type="submit">Log in</button>
          </form>
          <div id="authMsg" class="small"></div>
        </div>
      </div>
    </div>
  `;

  const msg = (t, ok=false) => document.getElementById('authMsg').innerHTML = `<span style="color:${ok?'#22c55e':'#f87171'}">${t}</span>`;

  document.getElementById('signupForm').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const { token } = await API('/api/auth/signup', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd)) });
      auth.token = token;
      msg('Signed up successfully.', true);
      render('#shop');
    } catch (er) { msg(er.error || 'Sign up failed'); }
  };

  document.getElementById('loginForm').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const { token } = await API('/api/auth/login', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd)) });
      auth.token = token;
      msg('Logged in successfully.', true);
      render('#shop');
    } catch (er) { msg(er.error || 'Login failed'); }
  };
}

async function viewShop() {
  const params = new URLSearchParams(location.search);
  const priceMin = params.get('priceMin') || '';
  const priceMax = params.get('priceMax') || '';
  const category = params.get('category') || '';
  const q = params.get('q') || '';

  const qs = new URLSearchParams();
  if (priceMin) qs.set('priceMin', priceMin);
  if (priceMax) qs.set('priceMax', priceMax);
  if (category) qs.set('category', category);
  if (q) qs.set('q', q);

  const items = await API(`/api/items${qs.toString() ? ('?' + qs.toString()) : ''}`);

  const categories = [...new Set(items.map(i => i.category))].sort();

  const app = document.getElementById('app');
  app.innerHTML = html`
    <div class="vstack">
      <div class="card filters">
        <form id="filterForm" class="grid" style="grid-template-columns: repeat(auto-fill, minmax(180px,1fr));">
          <input class="input" name="q" placeholder="Search name/description" value="${q}" />
          <input class="input" name="priceMin" placeholder="Min price" type="number" step="0.01" value="${priceMin}" />
          <input class="input" name="priceMax" placeholder="Max price" type="number" step="0.01" value="${priceMax}" />
          <input class="input" name="category" placeholder="Category (e.g. Electronics)" value="${category}" />
          <button class="btn right">Apply</button>
        </form>
      </div>

      <div class="grid">
        ${items.map(it => html`
          <div class="card vstack">
            <img class="item-img" src="${it.image || 'https://picsum.photos/seed/' + it.id + '/600/400'}" alt="${it.name}" />
            <div class="vstack">
              <strong>${it.name}</strong>
              <span class="small">${it.category}</span>
              <span class="price">$${it.price.toFixed(2)}</span>
              <button class="btn primary" data-add="${it.id}">Add to cart</button>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  document.getElementById('filterForm').onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const p = new URLSearchParams(Object.fromEntries(fd));
    history.replaceState({}, '', `#shop${p.toString() ? ('?' + p.toString()) : ''}`);
    viewShop();
  };

  document.querySelectorAll('[data-add]').forEach(btn => {
    btn.onclick = () => {
      const id = Number(btn.getAttribute('data-add'));
      const item = items.find(x => x.id === id);
      localCart.add(item, 1);
      mirrorToBackendAdd(id, 1);
    };
  });
}

async function viewCart() {
  const items = localCart.get();
  const app = document.getElementById('app');

  const total = items.reduce((s, x) => s + x.price * x.qty, 0);

  app.innerHTML = html`
    <div class="card vstack">
      <div class="hstack">
        <div>
          <div class="kicker">Your cart</div>
          <h2>${items.length ? 'Review items' : 'Cart is empty'}</h2>
        </div>
        <div class="right price">$${total.toFixed(2)}</div>
      </div>

      <div class="vstack" style="gap:16px;">
        ${items.map(x => html`
          <div class="hstack" style="gap:14px; border:1px solid var(--border); padding:10px; border-radius:12px;">
            <img class="item-img" style="width:90px; height:70px;" src="${x.image || 'https://picsum.photos/seed/i' + x.itemId + '/600/400'}" />
            <div class="vstack" style="flex:1;">
              <strong>${x.name}</strong>
              <span class="small">${x.category}</span>
            </div>
            <div class="hstack">
              <span>Qty: ${x.qty}</span>
              <span class="price">$${(x.price * x.qty).toFixed(2)}</span>
              <button class="btn danger" data-remove="${x.itemId}">Remove</button>
            </div>
          </div>
        `).join('')}
      </div>

      ${items.length ? html`
        <div class="hstack" style="justify-content:flex-end;">
          <button class="btn">Continue Shopping</button>
          <button class="btn alt">Checkout (demo)</button>
        </div>
      ` : ''}
    </div>
  `;

  document.querySelectorAll('[data-remove]').forEach(btn => {
    btn.onclick = () => {
      const id = Number(btn.getAttribute('data-remove'));
      localCart.remove(id);
      mirrorToBackendRemove(id);
      viewCart();
    };
  });
}

// Router
async function render(hash) {
  document.getElementById('year').textContent = new Date().getFullYear();
  setAuthArea();
  updateCartCount();

  const h = (hash || location.hash || '#shop').split('?')[0];
  if (h === '#login') return viewLogin();
  if (h === '#cart') return viewCart();
  return viewShop();
}

window.addEventListener('hashchange', () => render());
render();