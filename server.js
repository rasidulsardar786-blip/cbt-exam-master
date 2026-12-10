
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const app = express();
app.set('trust proxy', 1);

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB = path.join(DATA_DIR, 'db.json');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL
    ? { rejectUnauthorized: false }
    : false
});

app.use(express.json({ limit: '2mb' }));

app.use(session({
  secret: process.env.SESSION_SECRET || 'change-this-session-secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 8 * 60 * 60 * 1000
  }
}));

app.use(express.static(path.join(__dirname, 'public')));

function adminOnly(req, res, next) {
  if (req.session.admin) return next();
  return res.status(401).json({ error: 'Admin login required' });
}

function candidateOnly(req, res, next) {
  if (req.session.candidate) return next();
  return res.status(401).json({ error: 'Candidate login required' });
}

const asyncRoute = fn => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

function emptyData() {
  return { exams: [], candidates: [], results: [] };
}

/* DATABASE INITIALIZATION AND ONE-TIME JSON MIGRATION */
async function initializeDatabase() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is missing in Render Environment');
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS cbt_app_data (
      id INTEGER PRIMARY KEY,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const existing = await pool.query(
    'SELECT id FROM cbt_app_data WHERE id = 1'
  );

  if (existing.rowCount === 0) {
    let initialData = emptyData();

    if (fs.existsSync(DB)) {
      console.log('Old JSON database found. Importing data...');

      const oldData = JSON.parse(fs.readFileSync(DB, 'utf8'));

      initialData = {
        exams: Array.isArray(oldData.exams) ? oldData.exams : [],
        candidates: Array.isArray(oldData.candidates) ? oldData.candidates : [],
        results: Array.isArray(oldData.results) ? oldData.results : []
      };
    } else {
      console.log('No old JSON database found. Starting with empty data.');
    }

    await pool.query(
      `INSERT INTO cbt_app_data (id, data)
       VALUES (1, $1::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [JSON.stringify(initialData)]
    );

    console.log('Initial database setup completed.');
  } else {
    console.log('Existing Neon database found. Keeping its data.');
  }
}

async function readData() {
  const result = await pool.query(
    'SELECT data FROM cbt_app_data WHERE id = 1'
  );

  if (!result.rows.length) return emptyData();

  const data = result.rows[0].data || emptyData();

  return {
    exams: Array.isArray(data.exams) ? data.exams : [],
    candidates: Array.isArray(data.candidates) ? data.candidates : [],
    results: Array.isArray(data.results) ? data.results : []
  };
}

async function writeData(data) {
  await pool.query(
    `INSERT INTO cbt_app_data (id, data, updated_at)
     VALUES (1, $1::jsonb, NOW())
     ON CONFLICT (id)
     DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
    [JSON.stringify(data)]
  );
}

/* ADMIN LOGOUT */
app.post('/api/admin/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

/* ADMIN LOGIN */
app.post('/api/admin/login', asyncRoute(async (req, res) => {
  const { username, password } = req.body || {};

  if (username !== (process.env.ADMIN_USER || 'admin')) {
    return res.status(401).json({ error: 'Invalid login' });
  }

  const hash = process.env.ADMIN_PASSWORD_HASH;
  const adminPassword = process.env.ADMIN_PASSWORD;

  const isValidPassword = adminPassword
    ? String(password || '') === adminPassword
    : (hash ? await bcrypt.compare(String(password || ''), hash) : false);

  if (!isValidPassword) {
    return res.status(401).json({ error: 'Invalid login' });
  }

  req.session.admin = true;

  req.session.save(err => {
    if (err) {
      return res.status(500).json({ error: 'Session save failed' });
    }
    res.json({ ok: true });
  });
}));

/* GET ALL EXAMS - ADMIN */
app.get('/api/admin/exams', adminOnly, asyncRoute(async (req, res) => {
  const d = await readData();

  res.json(d.exams.map(e => ({
    id: e.id,
    title: e.title,
    category: e.category,
    duration: e.duration,
    code: e.code,
    active: e.active,
    questionCount: e.questions.length,
    createdAt: e.createdAt
  })));
}));

/* CREATE EXAM */
app.post('/api/admin/exams', adminOnly, asyncRoute(async (req, res) => {
  const { title, category, duration, code, password, questions } = req.body || {};

  if (!title || !code || !password ||
      !Array.isArray(questions) || !questions.length) {
    return res.status(400).json({
      error: 'Title, exam code, password and at least one question are required'
    });
  }

  const d = await readData();

  if (d.exams.some(e => e.code === code)) {
    return res.status(409).json({ error: 'Exam code already exists' });
  }

  const exam = {
    id: Date.now().toString(),
    title,
    category: category === 'technical' ? 'technical' : 'nontechnical',
    duration: Math.max(1, Number(duration) || 30),
    code,
    password,
    questions: questions.map(q => ({
      text: String(q.text || ''),
      options: (q.options || []).slice(0, 4).map(String),
      answer: Number(q.answer) || 0,
      marks: Number(q.marks) || 1
    })),
    active: true,
    createdAt: new Date().toISOString()
  };

  d.exams.push(exam);
  await writeData(d);

  res.json({ ok: true, id: exam.id });
}));

/* ACTIVATE / DEACTIVATE EXAM */
app.patch('/api/admin/exams/:id', adminOnly, asyncRoute(async (req, res) => {
  const d = await readData();
  const exam = d.exams.find(e => e.id === req.params.id);

  if (!exam) {
    return res.status(404).json({ error: 'Exam not found' });
  }

  if (typeof req.body.active !== 'boolean') {
    return res.status(400).json({ error: 'Active must be true or false' });
  }

  exam.active = req.body.active;
  await writeData(d);

  res.json({ ok: true, id: exam.id, active: exam.active });
}));

/* DELETE EXAM */
app.delete('/api/admin/exams/:id', adminOnly, asyncRoute(async (req, res) => {
  const d = await readData();
  const index = d.exams.findIndex(e => e.id === req.params.id);

  if (index === -1) {
    return res.status(404).json({ error: 'Exam not found' });
  }

  const deletedExam = d.exams[index];
  d.exams.splice(index, 1);

  await writeData(d);

  res.json({
    ok: true,
    message: 'Exam deleted successfully',
    deletedId: deletedExam.id
  });
}));

/* ADMIN RESULTS */
app.get('/api/admin/results', adminOnly, asyncRoute(async (req, res) => {
  const d = await readData();

  res.json(d.results.map(r => ({
    candidate: r.candidate,
    examTitle: r.examTitle,
    score: r.score,
    total: r.total,
    submittedAt: r.submittedAt
  })));
}));

/* CANDIDATE LOGIN */
app.post('/api/candidate/login', asyncRoute(async (req, res) => {
  const { name, code, password } = req.body || {};
  const d = await readData();

  const exam = d.exams.find(e =>
    e.code === code &&
    e.password === password &&
    e.active
  );

  if (!exam) {
    return res.status(401).json({
      error: 'Exam code or password is incorrect'
    });
  }

  if (!name) {
    return res.status(400).json({ error: 'Candidate name is required' });
  }

  const candidateId = Date.now().toString();

  req.session.candidate = {
    id: candidateId,
    name,
    examId: exam.id
  };

  res.json({
    ok: true,
    exam: {
      id: exam.id,
      title: exam.title,
      category: exam.category,
      duration: exam.duration,
      questions: exam.questions.map((q, i) => ({
        number: i + 1,
        text: q.text,
        options: q.options,
        marks: q.marks
      }))
    }
  });
}));

/* SUBMIT EXAM */
app.post('/api/candidate/submit', candidateOnly, asyncRoute(async (req, res) => {
  const d = await readData();
  const candidate = req.session.candidate;

  const exam = d.exams.find(e => e.id === candidate.examId);

  if (!exam) {
    return res.status(404).json({ error: 'Exam not found' });
  }

  if (d.results.some(r => r.candidateId === candidate.id)) {
    return res.status(409).json({ error: 'Already submitted' });
  }

  const answers = Array.isArray(req.body.answers) ? req.body.answers : [];

  let score = 0;
  let total = 0;

  exam.questions.forEach((q, i) => {
    total += q.marks;
    if (Number(answers[i]) === q.answer) score += q.marks;
  });

  const result = {
    candidateId: candidate.id,
    candidate: candidate.name,
    examTitle: exam.title,
    score,
    total,
    submittedAt: new Date().toISOString()
  };

  d.results.push(result);
  await writeData(d);

  req.session.destroy(() => {});
  res.json({ ok: true, score, total });
}));

/* HEALTH CHECK */
app.get('/api/health', asyncRoute(async (req, res) => {
  await pool.query('SELECT 1');

  res.json({
    ok: true,
    app: 'CBT Exam Master',
    database: 'connected'
  });
}));

/* ERROR HANDLER */
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ error: 'Server error. Please try again.' });
});

/* START SERVER ONLY AFTER DATABASE INITIALIZATION */
initializeDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`CBT Exam Master listening on ${PORT}`);
    });
  })
  .catch(err => {
    console.error('Database initialization failed:', err);
    process.exit(1);
  });
