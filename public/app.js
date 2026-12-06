
let lang = 'bn';
let exam = null;
let timerId = null;
let remaining = 0;
let currentQuestion = 0;
let savedAnswers = [];
let submitting = false;

const $ = id => document.getElementById(id);

function say(msg, bad = false) {
  $('message').textContent = msg;
  $('message').classList.remove('hidden');
  $('message').style.background = bad ? '#fde8e8' : '#e3f4e9';
  $('message').style.color = bad ? '#8a2020' : '#155b32';
}

function tr(bn, en) {
  return lang === 'bn' ? bn : en;
}

async function api(url, body) {
  const r = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });

  const d = await r.json();

  if (!r.ok) throw Error(d.error || 'Request failed');

  return d;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

// LANGUAGE
$('lang').onclick = () => {
  lang = lang === 'bn' ? 'en' : 'bn';

  $('lang').textContent = lang === 'bn' ? 'English' : 'বাংলা';

  document.querySelectorAll('[data-bn]').forEach(el => {
    el.textContent = el.dataset[lang];
  });
};

// TABS
document.querySelectorAll('.tab').forEach(b => {
  b.onclick = () => {
    document.querySelectorAll('.tab').forEach(x =>
      x.classList.remove('active')
    );

    b.classList.add('active');

    $('candidate').classList.toggle(
      'hidden', b.dataset.tab !== 'candidate'
    );

    $('admin').classList.toggle(
      'hidden', b.dataset.tab !== 'admin'
    );

    $('message').classList.add('hidden');
  };
});

// ADMIN LOGIN
$('alogin').onclick = async () => {
  try {
    await api('/api/admin/login', {
      username: $('auser').value,
      password: $('apass').value
    });

    $('adminarea').classList.remove('hidden');

    say(tr('Admin Login সফল হয়েছে', 'Admin login successful'));

  } catch (e) {
    say(e.message, true);
  }
};

// CREATE EXAM
$('create').onclick = async () => {
  try {
    const qs = $('questions').value
      .split('\n')
      .filter(Boolean)
      .map(line => {
        const p = line.split('|').map(x => x.trim());

        if (p.length < 7) {
          throw Error('প্রতি প্রশ্নে ৭টি অংশ দিন');
        }

        return {
          text: p[0],
          options: p.slice(1, 5),
          answer: Number(p[5]),
          marks: Number(p[6])
        };
      });

    await api('/api/admin/exams', {
      title: $('etitle').value,
      category: $('category').value,
      duration: $('duration').value,
      code: $('ecode').value,
      password: $('epass').value,
      questions: qs
    });

    say(tr(
      'পরীক্ষা তৈরি হয়েছে। Candidate-দের Exam Code ও Password দিন।',
      'Exam created successfully.'
    ));

  } catch (e) {
    say(e.message, true);
  }
};

// RESULTS
$('results').onclick = async () => {
  try {
    const rows = await api('/api/admin/results');

    $('resultlist').textContent = JSON.stringify(rows, null, 2);

    if (!rows.length) {
      say(tr('এখনও কোনো ফলাফল নেই', 'No results yet'));
    }

  } catch (e) {
    say(e.message, true);
  }
};

// CANDIDATE LOGIN
$('start').onclick = async () => {
  try {
    exam = await api('/api/candidate/login', {
      name: $('cname').value,
      code: $('ccode').value,
      password: $('cpass').value
    });

    const questions = exam.exam.questions;

    if (!questions || !questions.length) {
      throw Error('No questions found');
    }

    currentQuestion = 0;
    savedAnswers = new Array(questions.length).fill(-1);
    submitting = false;

    $('candidate').classList.add('hidden');
    $('admin').classList.add('hidden');
    $('exam').classList.remove('hidden');

    $('examtitle').textContent = exam.exam.title;

    // CREATE NAVIGATION
    $('questionsarea').innerHTML = `
      <div id="questionStatus"
        style="padding:10px;background:#f1f5f9;border-radius:8px;margin-bottom:15px">
      </div>

      <div id="singleQuestion"></div>

      <div id="questionButtons"
        style="display:flex;gap:8px;flex-wrap:wrap;margin-top:20px">

        <button id="previousBtn" type="button"
          style="padding:12px;background:#64748b;color:white;border:0;border-radius:6px">
          Previous
        </button>

        <button id="nextBtn" type="button"
          style="padding:12px;background:#2563eb;color:white;border:0;border-radius:6px">
          Next
        </button>

        <button id="saveNextBtn" type="button"
          style="padding:12px;background:#16834a;color:white;border:0;border-radius:6px">
          Save & Next
        </button>

      </div>

      <hr style="margin:22px 0">

      <h3>Question Palette</h3>

      <div id="questionPalette"
        style="display:flex;flex-wrap:wrap;gap:9px;margin:15px 0">
      </div>

      <div style="display:flex;gap:15px;flex-wrap:wrap;font-size:13px">
        <span style="color:green">🟢 Answered</span>
        <span style="color:red">🔴 Unanswered</span>
        <span style="color:#2563eb">🔵 Current</span>
      </div>
    `;

    $('previousBtn').onclick = previousQuestion;
    $('nextBtn').onclick = nextQuestion;
    $('saveNextBtn').onclick = saveNextQuestion;

    renderQuestion();
    renderPalette();

    remaining = Number(exam.exam.duration) * 60;

    tick();
    timerId = setInterval(tick, 1000);

  } catch (e) {
    say(e.message, true);
  }
};

// SHOW QUESTION
function renderQuestion() {
  if (!exam) return;

  const q = exam.exam.questions[currentQuestion];

  $('singleQuestion').innerHTML = `
    <div style="padding:15px;border:1px solid #ddd;border-radius:10px">

      <h3 style="margin-bottom:18px">
        Question ${currentQuestion + 1}
        of ${exam.exam.questions.length}
      </h3>

      <p style="font-weight:bold;font-size:16px">
        ${escapeHtml(q.text)}
        <span style="color:#2563eb">(${q.marks} marks)</span>
      </p>

      ${q.options.map((o, j) => `
        <label style="
          display:flex;
          align-items:center;
          gap:10px;
          padding:12px;
          margin:7px 0;
          border:1px solid #e2e8f0;
          border-radius:7px;
          cursor:pointer;
        ">
          <input
            type="radio"
            name="currentAnswer"
            value="${j}"
            ${savedAnswers[currentQuestion] === j ? 'checked' : ''}
            style="width:auto"
          >

          ${String.fromCharCode(65 + j)}.
          ${escapeHtml(o)}

        </label>
      `).join('')}

    </div>
  `;

  document.querySelectorAll('input[name="currentAnswer"]').forEach(input => {
    input.onchange = () => {
      savedAnswers[currentQuestion] = Number(input.value);
      renderPalette();
    };
  });

  $('previousBtn').disabled = currentQuestion === 0;

  $('nextBtn').disabled =
    currentQuestion === exam.exam.questions.length - 1;

  $('questionStatus').textContent =
    `Question ${currentQuestion + 1} / ${exam.exam.questions.length}`;
}

// QUESTION PALETTE
function renderPalette() {
  if (!exam) return;

  const total = exam.exam.questions.length;

  $('questionPalette').innerHTML = savedAnswers.map((answer, i) => {
    const current = i === currentQuestion;
    const answered = answer !== -1;

    const color = current
      ? '#2563eb'
      : answered ? '#16834a' : '#dc2626';

    return `
      <button type="button"
        data-question="${i}"
        style="
          width:43px;
          height:43px;
          border:2px solid ${color};
          background:${color};
          color:white;
          border-radius:7px;
          font-weight:bold;
          cursor:pointer;
        ">
        ${i + 1}
      </button>
    `;
  }).join('');

  document.querySelectorAll('[data-question]').forEach(btn => {
    btn.onclick = () => {
      currentQuestion = Number(btn.dataset.question);
      renderQuestion();
      renderPalette();
    };
  });

  const answered = savedAnswers.filter(a => a !== -1).length;

  $('questionStatus').textContent =
    `Answered: ${answered} | Unanswered: ${total - answered}`;
}

// PREVIOUS
function previousQuestion() {
  if (currentQuestion > 0) {
    currentQuestion--;
    renderQuestion();
    renderPalette();
  }
}

// NEXT
function nextQuestion() {
  if (currentQuestion < exam.exam.questions.length - 1) {
    currentQuestion++;
    renderQuestion();
    renderPalette();
  }
}

// SAVE AND NEXT
function saveNextQuestion() {
  const selected = document.querySelector(
    'input[name="currentAnswer"]:checked'
  );

  if (selected) {
    savedAnswers[currentQuestion] = Number(selected.value);
  }

  if (currentQuestion < exam.exam.questions.length - 1) {
    currentQuestion++;
  }

  renderQuestion();
  renderPalette();
}

// TIMER
function tick() {
  if (!exam) return;

  const m = Math.floor(remaining / 60);
  const s = remaining % 60;

  $('timer').textContent =
    `${m}:${String(s).padStart(2, '0')}`;

  if (remaining <= 0) {
    clearInterval(timerId);
    submitExam();
    return;
  }

  remaining--;
}

// SUBMIT EXAM
async function submitExam() {
  if (!exam || submitting) return;

  submitting = true;

  clearInterval(timerId);

  try {
    const r = await api('/api/candidate/submit', {
      answers: savedAnswers
    });

    exam = null;

    $('exam').classList.add('hidden');

    say(
      tr(
        `আপনার ফলাফল: ${r.score}/${r.total}`,
        `Your result: ${r.score}/${r.total}`
      )
    );

  } catch (e) {
    submitting = false;
    say(e.message, true);
  }
}

// FINAL SUBMIT BUTTON
$('submit').onclick = () => {
  if (confirm(tr(
    'আপনি কি পরীক্ষা জমা দিতে চান?',
    'Are you sure you want to submit the exam?'
  ))) {
    submitExam();
  }
};
