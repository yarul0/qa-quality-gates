import http from 'node:http';
import crypto from 'node:crypto';
import { URL } from 'node:url';

const PORT = Number(process.env.PORT ?? 3100);

const DEMO_USERS = new Map([
  ['admin@demo.local', { email: 'admin@demo.local', password: 'Admin123!', role: 'admin' }],
  ['viewer@demo.local', { email: 'viewer@demo.local', password: 'Viewer123!', role: 'viewer' }],
]);

const VALID_PRIORITIES = new Set(['low', 'medium', 'high', 'critical']);
const VALID_STATUSES = new Set(['todo', 'in_progress', 'done']);
const VALID_TRANSITIONS = {
  todo: new Set(['todo', 'in_progress']),
  in_progress: new Set(['in_progress', 'todo', 'done']),
  done: new Set(['done', 'in_progress']),
};

const SEED_TASKS = [
  {
    id: 1,
    title: 'Verify checkout idempotency headers',
    priority: 'critical',
    status: 'todo',
    createdBy: 'admin@demo.local',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 2,
    title: 'Audit RBAC boundaries on admin portal',
    priority: 'high',
    status: 'in_progress',
    createdBy: 'admin@demo.local',
    updatedAt: '2026-01-10T09:30:00.000Z',
  },
  {
    id: 3,
    title: 'Validate smoke checklist for mobile release',
    priority: 'medium',
    status: 'done',
    createdBy: 'admin@demo.local',
    updatedAt: '2026-01-10T10:00:00.000Z',
  },
];

let nextId = 4;
let tasks = SEED_TASKS.map((t) => ({ ...t }));
const sessions = new Map();
const idempotencyStore = new Map();

function resetState() {
  nextId = 4;
  tasks = SEED_TASKS.map((t) => ({ ...t }));
  idempotencyStore.clear();
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function parseCookies(req) {
  const header = req.headers.cookie ?? '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function getSessionUser(req) {
  const cookies = parseCookies(req);
  if (!cookies.sid) return null;
  return sessions.get(cookies.sid) ?? null;
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders,
  });
  res.end(body);
}

function sendHtml(res, status, html) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(html),
  });
  res.end(html);
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 64 * 1024) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function buildOpenApiSpec() {
  return {
    openapi: '3.0.3',
    info: {
      title: 'QA Quality Gates — Release Task Portal API',
      version: '1.0.0',
    },
    paths: {
      '/api/health': {
        get: { summary: 'Health check', responses: { 200: { description: 'OK' } } },
      },
      '/api/auth/login': {
        post: {
          summary: 'Authenticate user',
          responses: {
            200: { description: 'Logged in' },
            401: { description: 'Invalid credentials' },
          },
        },
      },
      '/api/auth/logout': {
        post: { summary: 'Logout user', responses: { 204: { description: 'Logged out' } } },
      },
      '/api/auth/me': {
        get: {
          summary: 'Current user',
          responses: {
            200: { description: 'Authenticated user' },
            401: { description: 'Unauthorized' },
          },
        },
      },
      '/api/tasks': {
        get: {
          summary: 'List tasks with optional filters',
          responses: { 200: { description: 'Task list' }, 401: { description: 'Unauthorized' } },
        },
        post: {
          summary: 'Create task (admin only, supports Idempotency-Key)',
          responses: {
            201: { description: 'Created' },
            400: { description: 'Validation error' },
            401: { description: 'Unauthorized' },
            403: { description: 'Forbidden' },
          },
        },
      },
      '/api/tasks/{id}': {
        patch: {
          summary: 'Update task status (admin only)',
          responses: {
            200: { description: 'Updated' },
            400: { description: 'Invalid transition' },
            403: { description: 'Forbidden' },
            404: { description: 'Not found' },
          },
        },
        delete: {
          summary: 'Delete task (admin only)',
          responses: {
            204: { description: 'Deleted' },
            403: { description: 'Forbidden' },
            404: { description: 'Not found' },
          },
        },
      },
    },
  };
}

function renderLoginHtml() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Sign In — Release Task Portal</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #e2e8f0; display: grid; place-items: center; min-height: 100vh; margin: 0; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 28px; width: 100%; max-width: 380px; }
    h1 { margin: 0 0 6px; font-size: 20px; }
    p.sub { margin: 0 0 20px; color: #94a3b8; font-size: 13px; }
    label { display: block; font-size: 13px; margin-bottom: 6px; color: #cbd5e1; }
    input { width: 100%; box-sizing: border-box; padding: 10px 12px; border-radius: 8px; border: 1px solid #475569; background: #0f172a; color: #f8fafc; margin-bottom: 14px; font-size: 14px; }
    button { width: 100%; padding: 10px 14px; border: 0; border-radius: 8px; background: #2563eb; color: #fff; font-weight: 600; font-size: 14px; cursor: pointer; }
    button:hover { background: #1d4ed8; }
    .error { color: #fca5a5; background: #450a0a; border: 1px solid #991b1b; border-radius: 8px; padding: 8px 10px; font-size: 13px; margin-bottom: 12px; display: none; }
    .error.visible { display: block; }
  </style>
</head>
<body>
  <main class="card">
    <h1>Release Task Portal</h1>
    <p class="sub">Sign in to manage release verification gates</p>
    <div id="login-error" data-testid="login-error" class="error" role="alert"></div>
    <form id="login-form">
      <label for="email">Email</label>
      <input id="email" name="email" type="email" data-testid="email-input" autocomplete="username" required />
      <label for="password">Password</label>
      <input id="password" name="password" type="password" data-testid="password-input" autocomplete="current-password" required />
      <button type="submit" data-testid="login-submit">Sign in</button>
    </form>
  </main>
  <script>
    const form = document.getElementById('login-form');
    const errBox = document.getElementById('login-error');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.classList.remove('visible');
      errBox.textContent = '';
      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      if (res.ok) {
        window.location.href = '/';
        return;
      }
      const data = await res.json().catch(() => ({ error: 'Login failed' }));
      errBox.textContent = data.error || 'Invalid credentials';
      errBox.classList.add('visible');
    });
  </script>
</body>
</html>`;
}

function renderDashboardHtml(user) {
  const isAdmin = user.role === 'admin';
  const createSection = isAdmin
    ? `<section class="panel" aria-label="Create task">
        <h2>Create Release Task</h2>
        <div id="form-error" data-testid="form-error" class="error" role="alert"></div>
        <form id="create-task-form" class="row">
          <input id="task-title" data-testid="task-title-input" aria-label="Task title" placeholder="Task title (3-100 chars)" />
          <select id="task-priority" data-testid="task-priority-select" aria-label="Priority">
            <option value="low">low</option>
            <option value="medium" selected>medium</option>
            <option value="high">high</option>
            <option value="critical">critical</option>
          </select>
          <button type="submit" data-testid="create-task-btn">Add Task</button>
        </form>
      </section>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Dashboard — Release Task Portal</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #e2e8f0; margin: 0; padding: 24px; }
    .container { max-width: 900px; margin: 0 auto; }
    header { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 20px; flex-wrap: wrap; }
    h1 { margin: 0; font-size: 22px; }
    h2 { margin: 0 0 12px; font-size: 16px; }
    .user-meta { display: flex; align-items: center; gap: 10px; font-size: 13px; }
    .badge { padding: 3px 9px; border-radius: 999px; font-weight: 600; background: #1d4ed8; color: #eff6ff; text-transform: uppercase; font-size: 11px; }
    .panel { background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 16px; margin-bottom: 16px; }
    .row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
    input, select { padding: 8px 10px; border-radius: 8px; border: 1px solid #475569; background: #0f172a; color: #f8fafc; font-size: 13px; }
    input[type="text"], input:not([type]) { flex: 1; min-width: 220px; }
    button { padding: 8px 14px; border: 0; border-radius: 8px; background: #2563eb; color: #fff; font-weight: 600; font-size: 13px; cursor: pointer; }
    button.secondary { background: #334155; }
    button.danger { background: #b91c1c; }
    .task-list { display: flex; flex-direction: column; gap: 8px; }
    .task-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px; border-radius: 8px; background: #0f172a; border: 1px solid #334155; flex-wrap: wrap; }
    .task-info { display: flex; flex-direction: column; gap: 4px; }
    .task-title { font-weight: 600; font-size: 14px; }
    .task-tags { display: flex; gap: 8px; font-size: 12px; color: #94a3b8; }
    .task-actions { display: flex; gap: 8px; align-items: center; }
    .error { color: #fca5a5; background: #450a0a; border: 1px solid #991b1b; border-radius: 8px; padding: 8px 10px; font-size: 13px; margin-bottom: 10px; display: none; }
    .error.visible { display: block; }
    .empty { color: #94a3b8; font-size: 13px; padding: 16px 0; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>Release Task Portal</h1>
      <div class="user-meta">
        <span data-testid="user-email">${escapeHtml(user.email)}</span>
        <span class="badge" data-testid="user-role">${escapeHtml(user.role)}</span>
        <button id="logout-btn" class="secondary" data-testid="logout-btn" type="button">Logout</button>
      </div>
    </header>

    ${createSection}

    <section class="panel" aria-label="Filters">
      <div class="row">
        <select id="status-filter" data-testid="status-filter" aria-label="Filter by status">
          <option value="">All statuses</option>
          <option value="todo">todo</option>
          <option value="in_progress">in_progress</option>
          <option value="done">done</option>
        </select>
        <select id="priority-filter" data-testid="priority-filter" aria-label="Filter by priority">
          <option value="">All priorities</option>
          <option value="low">low</option>
          <option value="medium">medium</option>
          <option value="high">high</option>
          <option value="critical">critical</option>
        </select>
        <input id="search-input" data-testid="search-input" aria-label="Search tasks" placeholder="Search tasks..." />
      </div>
    </section>

    <section class="panel" aria-label="Tasks">
      <div id="task-count" data-testid="task-count" style="font-size:12px;color:#94a3b8;margin-bottom:10px;"></div>
      <div id="task-list" data-testid="task-list" class="task-list"></div>
    </section>
  </div>

  <script>
    const IS_ADMIN = ${isAdmin ? 'true' : 'false'};
    const statusFilter = document.getElementById('status-filter');
    const priorityFilter = document.getElementById('priority-filter');
    const searchInput = document.getElementById('search-input');
    const taskList = document.getElementById('task-list');
    const taskCount = document.getElementById('task-count');

    document.getElementById('logout-btn').addEventListener('click', async () => {
      await fetch('/api/auth/logout', { method: 'POST' });
      window.location.href = '/login';
    });

    async function loadTasks() {
      const params = new URLSearchParams();
      if (statusFilter.value) params.set('status', statusFilter.value);
      if (priorityFilter.value) params.set('priority', priorityFilter.value);
      if (searchInput.value.trim()) params.set('q', searchInput.value.trim());
      const res = await fetch('/api/tasks?' + params.toString());
      if (res.status === 401) {
        window.location.href = '/login';
        return;
      }
      const data = await res.json();
      renderTasks(data.items || []);
    }

    function nextStatusFor(status) {
      if (status === 'todo') return 'in_progress';
      if (status === 'in_progress') return 'done';
      return 'in_progress';
    }

    function renderTasks(items) {
      taskCount.textContent = items.length + ' tasks';
      taskList.innerHTML = '';
      if (items.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'empty';
        empty.setAttribute('data-testid', 'empty-state');
        empty.textContent = 'No tasks match current filters.';
        taskList.appendChild(empty);
        return;
      }
      for (const task of items) {
        const row = document.createElement('div');
        row.className = 'task-row';
        row.setAttribute('data-testid', 'task-row');
        row.setAttribute('data-task-id', String(task.id));

        const info = document.createElement('div');
        info.className = 'task-info';

        const title = document.createElement('span');
        title.className = 'task-title';
        title.setAttribute('data-testid', 'task-title');
        title.textContent = task.title;

        const tags = document.createElement('div');
        tags.className = 'task-tags';
        const statusSpan = document.createElement('span');
        statusSpan.setAttribute('data-testid', 'task-status');
        statusSpan.textContent = task.status;
        const prioSpan = document.createElement('span');
        prioSpan.setAttribute('data-testid', 'task-priority');
        prioSpan.textContent = task.priority;
        tags.append(statusSpan, '·', prioSpan);

        info.append(title, tags);
        row.appendChild(info);

        if (IS_ADMIN) {
          const actions = document.createElement('div');
          actions.className = 'task-actions';

          const nextBtn = document.createElement('button');
          nextBtn.type = 'button';
          nextBtn.className = 'secondary';
          nextBtn.setAttribute('data-testid', 'advance-status-btn');
          const next = nextStatusFor(task.status);
          nextBtn.textContent = 'Move to ' + next;
          nextBtn.addEventListener('click', async () => {
            await fetch('/api/tasks/' + task.id, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: next })
            });
            await loadTasks();
          });

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'danger';
          delBtn.setAttribute('data-testid', 'delete-task-btn');
          delBtn.textContent = 'Delete';
          delBtn.addEventListener('click', async () => {
            await fetch('/api/tasks/' + task.id, { method: 'DELETE' });
            await loadTasks();
          });

          actions.append(nextBtn, delBtn);
          row.appendChild(actions);
        }

        taskList.appendChild(row);
      }
    }

    if (IS_ADMIN) {
      const form = document.getElementById('create-task-form');
      const titleInput = document.getElementById('task-title');
      const prioSelect = document.getElementById('task-priority');
      const errBox = document.getElementById('form-error');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        errBox.classList.remove('visible');
        errBox.textContent = '';
        const res = await fetch('/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: titleInput.value, priority: prioSelect.value })
        });
        if (res.ok) {
          titleInput.value = '';
          await loadTasks();
          return;
        }
        const data = await res.json().catch(() => ({ error: 'Validation error' }));
        errBox.textContent = data.error || 'Failed to create task';
        errBox.classList.add('visible');
      });
    }

    statusFilter.addEventListener('change', loadTasks);
    priorityFilter.addEventListener('change', loadTasks);
    searchInput.addEventListener('input', loadTasks);
    loadTasks();
  </script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? '127.0.0.1'}`);
  const path = url.pathname;
  const method = req.method ?? 'GET';

  try {
    if (method === 'GET' && path === '/api/health') {
      return sendJson(res, 200, { status: 'ok', service: 'qa-quality-gates-demo' });
    }

    if (method === 'GET' && path === '/api/openapi.json') {
      return sendJson(res, 200, buildOpenApiSpec());
    }

    if (method === 'POST' && path === '/api/reset') {
      resetState();
      return sendJson(res, 200, { reset: true });
    }

    if (method === 'POST' && path === '/api/auth/login') {
      const body = await readJsonBody(req);
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const user = DEMO_USERS.get(email);
      if (!user || user.password !== password) {
        return sendJson(res, 401, { error: 'Invalid email or password' });
      }
      const sid = crypto.randomBytes(16).toString('hex');
      const publicUser = { email: user.email, role: user.role };
      sessions.set(sid, publicUser);
      return sendJson(
        res,
        200,
        { user: publicUser },
        { 'Set-Cookie': `sid=${encodeURIComponent(sid)}; HttpOnly; Path=/; SameSite=Lax` },
      );
    }

    if (method === 'POST' && path === '/api/auth/logout') {
      const cookies = parseCookies(req);
      if (cookies.sid) sessions.delete(cookies.sid);
      res.writeHead(204, {
        'Set-Cookie': 'sid=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax',
      });
      return res.end();
    }

    if (method === 'GET' && path === '/api/auth/me') {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
      return sendJson(res, 200, { user });
    }

    if (method === 'GET' && path === '/api/tasks') {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
      const status = url.searchParams.get('status') ?? '';
      const priority = url.searchParams.get('priority') ?? '';
      const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();

      const items = tasks.filter((t) => {
        if (status && t.status !== status) return false;
        if (priority && t.priority !== priority) return false;
        if (q && !t.title.toLowerCase().includes(q)) return false;
        return true;
      });
      return sendJson(res, 200, { items, total: items.length });
    }

    if (method === 'POST' && path === '/api/tasks') {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
      if (user.role !== 'admin') return sendJson(res, 403, { error: 'Admin role required' });

      const idemKeyHeader = req.headers['idempotency-key'];
      const idemKey = typeof idemKeyHeader === 'string' ? idemKeyHeader.trim() : '';
      if (idemKey && idempotencyStore.has(idemKey)) {
        const cached = idempotencyStore.get(idemKey);
        return sendJson(res, 200, { task: cached, deduplicated: true });
      }

      const body = await readJsonBody(req);
      const rawTitle = typeof body.title === 'string' ? body.title.trim() : '';
      const priority = typeof body.priority === 'string' ? body.priority.trim() : 'medium';

      if (rawTitle.length < 3 || rawTitle.length > 100) {
        return sendJson(res, 400, {
          error: 'Title must be between 3 and 100 characters',
          field: 'title',
        });
      }
      if (!VALID_PRIORITIES.has(priority)) {
        return sendJson(res, 400, {
          error: 'Priority must be one of: low, medium, high, critical',
          field: 'priority',
        });
      }

      const task = {
        id: nextId++,
        title: rawTitle,
        priority,
        status: 'todo',
        createdBy: user.email,
        updatedAt: new Date().toISOString(),
      };
      tasks.push(task);
      if (idemKey) {
        idempotencyStore.set(idemKey, task);
      }
      return sendJson(res, 201, { task });
    }

    const taskMatch = path.match(/^\/api\/tasks\/(\d+)$/);
    if (taskMatch && (method === 'PATCH' || method === 'DELETE')) {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
      if (user.role !== 'admin') return sendJson(res, 403, { error: 'Admin role required' });

      const taskId = Number(taskMatch[1]);
      const idx = tasks.findIndex((t) => t.id === taskId);
      if (idx === -1) return sendJson(res, 404, { error: 'Task not found' });

      if (method === 'DELETE') {
        tasks.splice(idx, 1);
        res.writeHead(204);
        return res.end();
      }

      const body = await readJsonBody(req);
      const nextStatus = typeof body.status === 'string' ? body.status.trim() : '';
      if (!VALID_STATUSES.has(nextStatus)) {
        return sendJson(res, 400, {
          error: 'Status must be one of: todo, in_progress, done',
          field: 'status',
        });
      }
      const current = tasks[idx];
      if (!VALID_TRANSITIONS[current.status].has(nextStatus)) {
        return sendJson(res, 400, {
          error: `Invalid transition from ${current.status} to ${nextStatus}`,
          field: 'status',
        });
      }
      current.status = nextStatus;
      current.updatedAt = new Date().toISOString();
      return sendJson(res, 200, { task: current });
    }

    if (method === 'GET' && path === '/login') {
      return sendHtml(res, 200, renderLoginHtml());
    }

    if (method === 'GET' && path === '/') {
      const user = getSessionUser(req);
      if (!user) {
        res.writeHead(302, { Location: '/login' });
        return res.end();
      }
      return sendHtml(res, 200, renderDashboardHtml(user));
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    if (err instanceof SyntaxError) {
      return sendJson(res, 400, { error: 'Invalid JSON body' });
    }
    return sendJson(res, 500, { error: 'Internal server error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Demo server listening on http://127.0.0.1:${PORT}`);
});
