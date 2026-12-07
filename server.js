
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

const app = express();
app.set('trust proxy', 1);

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB = path.join(DATA_DIR, 'db.json');

fs.mkdirSync(DATA_DIR, { recursive: true });

if (!fs.existsSync(DB)) {
  fs.writeFileSync(DB, JSON.stringify({
    exams: [],
    candidates: [],
    results: []
  }));
}

const read = () => JSON.parse(fs.readFileSync(DB, 'utf8'));
const write = d => fs.writeFileSync(DB, JSON.stringify(d, null, 2));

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

const adminOnly = (req, res, next) =>
  req.session.admin
    ? next()
    : res.status(401).json({ error: 'Admin login required' });

const candidateOnly = (req, res, next) =>
  req.session.candidate
    ? next()
    : res.status(401).json({ error: 'Candidate login required' });

/* ADMIN LOGOUT */
app.post('/api/admin/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

/* ADMIN LOGIN */
app.post('/api/admin/login', async (req, res) => {
  try {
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

  } catch (err) {
    res.status(500).json({ error: 'Login server error' });
  }
});

/* GET ALL EXAMS - ADMIN */
app.get('/api/admin/exams', adminOnly, (req, res) => {
  const d = read();

  const exams = d.exams.map(e => ({
    id: e.id,
    title: e.title,
    category: e.category,
    duration: e.duration,
    code: e.code,
    active: e.active,
    questionCount: e.questions.length,
    createdAt: e.createdAt
  }));

  res.json(exams);
});

/* CREATE EXAM */
app.post('/api/admin/exams', adminOnly, (req, res) => {
  const {
    title,
    category,
    duration,
    code,
    password,
    questions
  } = req.body || {};

  if (!title || !code || !password ||
      !Array.isArray(questions) || !questions.length) {
    return res.status(400).json({
      error: 'Title, exam code, password and at least one question are required'
    });
  }

  const d = read();

  if (d.exams.some(e => e.code === code)) {
    return res.status(409).json({
      error: 'Exam code already exists'
    });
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
  write(d);

  res.json({ ok: true, id: exam.id });
});

/* ACTIVATE / DEACTIVATE EXAM */
app.patch('/api/admin/exams/:id', adminOnly, (req, res) => {
  const d = read();

  const exam = d.exams.find(e => e.id === req.params.id);

  if (!exam) {
    return res.status(404).json({ error: 'Exam not found' });
  }

  if (typeof req.body.active !== 'boolean') {
    return res.status(400).json({
      error: 'Active must be true or false'
    });
  }

  exam.active = req.body.active;
  write(d);

  res.json({
    ok: true,
    id: exam.id,
    active: exam.active
  });
});

/* DELETE EXAM */
app.delete('/api/admin/exams/:id', adminOnly, (req, res) => {
  const d = read();

  const index = d.exams.findIndex(e => e.id === req.params.id);

  if (index === -1) {
    return res.status(404).json({ error: 'Exam not found' });
  }

  const deletedExam = d.exams[index];

  d.exams.splice(index, 1);

  // Previous results are deliberately preserved.
  write(d);

  res.json({
    ok: true,
    message: 'Exam deleted successfully',
    deletedId: deletedExam.id
  });
});

/* ADMIN RESULTS */
app.get('/api/admin/results', adminOnly, (req, res) => {
  const d = read();

  res.json(d.results.map(r => ({
    candidate: r.candidate,
    examTitle: r.examTitle,
    score: r.score,
    total: r.total,
    submittedAt: r.submittedAt
  })));
});

/* CANDIDATE LOGIN */
app.post('/api/candidate/login', (req, res) => {
  const { name, code, password } = req.body || {};
  const d = read();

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
    return res.status(400).json({
      error: 'Candidate name is required'
    });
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
});

/* SUBMIT EXAM */
app.post('/api/candidate/submit', candidateOnly, (req, res) => {
  const d = read();
  const candidate = req.session.candidate;

  const exam = d.exams.find(e => e.id === candidate.examId);

  if (!exam) {
    return res.status(404).json({ error: 'Exam not found' });
  }

  if (d.results.some(r => r.candidateId === candidate.id)) {
    return res.status(409).json({ error: 'Already submitted' });
  }

  const answers = Array.isArray(req.body.answers)
    ? req.body.answers
    : [];

  let score = 0;
  let total = 0;

  exam.questions.forEach((q, i) => {
    total += q.marks;

    if (Number(answers[i]) === q.answer) {
      score += q.marks;
    }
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
  write(d);

  req.session.destroy(() => {});

  res.json({ ok: true, score, total });
});

/* HEALTH CHECK */
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    app: 'CBT Exam Master'
  });
});

/* START SERVER */
app.listen(PORT, () => {
  console.log(`CBT Exam Master listening on ${PORT}`);
});
