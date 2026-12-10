
let lang='bn',exam=null,timerId=null,remaining=0,deadline=0;
let attemptAnswers=[],markedQuestions=[],currentQuestion=0,isSubmitting=false;
let allResults=[],allExams=[];

const $=id=>document.getElementById(id);
const ATTEMPT_KEY='cbt_exam_master_active_attempt_v1';
const PASS_PERCENT=60;

/* MESSAGE */
function say(msg,bad=false){
  $('message').textContent=msg;
  $('message').classList.remove('hidden');
  $('message').style.background=bad?'#fde8e8':'#e3f4e9';
  $('message').style.color=bad?'#8a2020':'#155b32';
}
function tr(bn,en){return lang==='bn'?bn:en}

/* API - GET, POST, PATCH, DELETE */
async function api(url,body,method){
  method=method||(body?'POST':'GET');

  const r=await fetch(url,{
    method,
    credentials:'same-origin',
    headers:{'Content-Type':'application/json'},
    body:body===undefined||body===null?undefined:JSON.stringify(body)
  });

  let d={};
  try{d=await r.json()}catch(e){}

  if(!r.ok)throw Error(d.error||'Request failed');
  return d;
}

function escapeHtml(s){
  return String(s).replace(/[&<>"']/g,c=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
}

/* STYLES */
function addExamStyles(){
  if($('examNavigationStyles'))return;

  const style=document.createElement('style');
  style.id='examNavigationStyles';

  style.textContent=`
    .exam-controls{display:flex;gap:8px;flex-wrap:wrap;margin:15px 0}
    .exam-controls button,.palette-grid button{
      border:0;border-radius:7px;padding:11px 14px;
      font-weight:600;cursor:pointer
    }
    .exam-controls button:disabled{opacity:.4}
    .nav-prev{background:#e5e7eb;color:#222}
    .nav-next{background:#1769aa;color:white}
    .nav-save{background:#198754;color:white}
    .nav-clear{background:#f3d36a;color:#333}
    .nav-review{background:#7952a3;color:white}
    .question-palette{margin:18px 0;padding:14px;border:1px solid #ddd;border-radius:10px}
    .palette-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(43px,1fr));gap:8px}
    .palette-grid button{min-height:42px;background:#e5e7eb;color:#222}
    .palette-grid button.answered{background:#198754;color:white}
    .palette-grid button.unanswered{background:#dc3545;color:white}
    .palette-grid button.marked{background:#7952a3;color:white}
    .palette-grid button.answered-marked{background:#087f8c;color:white}
    .palette-grid button.current{outline:3px solid #1769aa;outline-offset:2px}
    .palette-legend{display:flex;gap:12px;flex-wrap:wrap;margin-top:14px;font-size:13px}
    .legend-item{display:flex;align-items:center;gap:5px}
    .legend-dot{width:13px;height:13px;border-radius:3px}
    .question-count{font-weight:600;margin:12px 0}
    .question-card{padding:14px;border:1px solid #ddd;border-radius:9px;margin:12px 0}
    .question-card label{display:block;padding:9px 5px;cursor:pointer}
    .review-status{font-size:13px;color:#7952a3;font-weight:bold}
    .timer-warning{color:#d00000!important;animation:timerBlink 1s infinite}
    @keyframes timerBlink{50%{opacity:.45}}

    .result-dashboard{margin-top:15px}
    .result-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:15px 0}
    .result-stat{padding:14px;border-radius:9px;background:#edf3fa;border:1px solid #dce6f1}
    .result-stat strong{display:block;font-size:24px;margin-top:5px}
    .result-search{width:100%;padding:12px;border:1px solid #ccc;border-radius:8px;margin:10px 0}
    .result-table-wrap{overflow-x:auto}
    .result-table{width:100%;border-collapse:collapse;font-size:14px;min-width:620px}
    .result-table th,.result-table td{padding:11px;border:1px solid #ddd;text-align:left}
    .result-table th{background:#123b70;color:white}
    .result-table tr:nth-child(even){background:#f5f7fa}
    .result-pass{color:#168044;font-weight:bold}
    .result-fail{color:#d12b37;font-weight:bold}
    .result-actions{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}
    .result-actions button{padding:10px 14px;border:0;border-radius:7px;cursor:pointer}
    .result-print{background:#1769aa;color:white}
    .result-refresh{background:#198754;color:white}
    .result-empty{padding:15px;background:#f5f5f5;border-radius:8px}

    .manage-exams{margin:20px 0;padding:15px;border:1px solid #ddd;border-radius:10px}
    .manage-exam-card{padding:13px;margin:12px 0;border:1px solid #ddd;border-radius:9px;background:#fff}
    .manage-exam-card h4{margin:0 0 9px}
    .manage-exam-info{font-size:13px;line-height:1.8;color:#555}
    .manage-exam-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
    .manage-exam-actions button{border:0;border-radius:6px;padding:9px 12px;cursor:pointer;font-weight:600}
    .exam-active{background:#d9f3e3;color:#176b38;padding:4px 8px;border-radius:5px}
    .exam-inactive{background:#fce1e1;color:#a32222;padding:4px 8px;border-radius:5px}
    .exam-toggle{background:#1769aa;color:white}
    .exam-delete{background:#dc3545;color:white}
    .exam-refresh{background:#198754;color:white;padding:9px 13px;border:0;border-radius:6px}
    .manage-search{width:100%;padding:11px;border:1px solid #ccc;border-radius:7px;margin:10px 0}
    .manage-empty{padding:15px;background:#f5f5f5;border-radius:8px}
    .manage-count{font-size:13px;color:#555}

    @media(max-width:480px){
      .exam-controls button{flex:1 1 42%;font-size:13px}
      .question-palette{padding:10px}
      .result-stats{grid-template-columns:repeat(2,minmax(0,1fr))}
    }
    @media print{
      body *{visibility:hidden!important}
      #resultlist,#resultlist *{visibility:visible!important}
      #resultlist{position:absolute;left:0;top:0;width:100%;padding:10px}
      .result-actions,.result-search{display:none!important}
      .result-table{font-size:10px;min-width:0}
      .result-table th,.result-table td{padding:5px}
    }
  `;

  document.head.appendChild(style);
}

/* EXAM SAVE AND RESTORE */
function collectAnswers(){
  if(!exam)return[];

  const selected=document.querySelector(
    `input[name="q${currentQuestion}"]:checked`
  );

  if(selected)attemptAnswers[currentQuestion]=Number(selected.value);

  return attemptAnswers.slice();
}

function saveAttempt(){
  if(!exam)return;

  try{
    localStorage.setItem(ATTEMPT_KEY,JSON.stringify({
      exam,
      deadline,
      answers:collectAnswers(),
      markedQuestions,
      currentQuestion,
      savedAt:Date.now()
    }));
  }catch(e){
    say(tr('পরীক্ষার অগ্রগতি সংরক্ষণ করা যাচ্ছে না।','Could not save exam progress.'),true);
  }
}

/* QUESTION NAVIGATION */
function ensureExamUI(){
  addExamStyles();

  if(!$('questionMeta')){
    const meta=document.createElement('div');
    meta.id='questionMeta';
    meta.className='question-count';
    $('questionsarea').before(meta);
  }

  if(!$('examControls')){
    const controls=document.createElement('div');
    controls.id='examControls';
    controls.className='exam-controls';
    controls.innerHTML=`
      <button id="previousQuestion" class="nav-prev"></button>
      <button id="clearResponse" class="nav-clear"></button>
      <button id="markReview" class="nav-review"></button>
      <button id="saveNext" class="nav-save"></button>
      <button id="nextQuestion" class="nav-next"></button>
    `;
    $('questionsarea').before(controls);
  }

  if(!$('questionPalette')){
    const palette=document.createElement('div');
    palette.id='questionPalette';
    palette.className='question-palette';
    $('submit').before(palette);
  }

  $('previousQuestion').onclick=()=>{
    collectAnswers();
    if(currentQuestion>0){
      currentQuestion--;
      renderQuestion();
    }
  };

  $('nextQuestion').onclick=()=>{
    collectAnswers();
    if(currentQuestion<exam.exam.questions.length-1){
      currentQuestion++;
      renderQuestion();
    }
  };

  $('saveNext').onclick=()=>{
    collectAnswers();
    saveAttempt();

    if(currentQuestion<exam.exam.questions.length-1){
      currentQuestion++;
      renderQuestion();
    }else{
      updatePalette();
      say(tr('উত্তর সংরক্ষিত হয়েছে। শেষ প্রশ্নে আছেন।','Answer saved. You are on the last question.'));
    }
  };

  $('clearResponse').onclick=()=>{
    attemptAnswers[currentQuestion]=-1;
    renderQuestion();
    saveAttempt();
  };

  $('markReview').onclick=()=>{
    const i=currentQuestion;

    markedQuestions=markedQuestions.includes(i)
      ?markedQuestions.filter(x=>x!==i)
      :[...markedQuestions,i];

    renderQuestion();
    saveAttempt();
  };
}

function updatePalette(){
  if(!exam)return;

  const total=exam.exam.questions.length;
  let html=`<h3>${tr('Question Palette','Question Palette')}</h3><div class="palette-grid">`;

  for(let i=0;i<total;i++){
    const answered=Number.isInteger(attemptAnswers[i])&&attemptAnswers[i]>=0;
    const marked=markedQuestions.includes(i);

    const status=answered
      ?(marked?'answered-marked':'answered')
      :(marked?'marked':'unanswered');

    html+=`<button type="button" class="${status} ${i===currentQuestion?'current':''}" data-question="${i}">${i+1}</button>`;
  }

  html+=`</div>
    <div class="palette-legend">
      <span class="legend-item"><i class="legend-dot" style="background:#198754"></i>Answered</span>
      <span class="legend-item"><i class="legend-dot" style="background:#dc3545"></i>Unanswered</span>
      <span class="legend-item"><i class="legend-dot" style="background:#7952a3"></i>Review</span>
      <span class="legend-item"><i class="legend-dot" style="background:#087f8c"></i>Answered + Review</span>
    </div>`;

  $('questionPalette').innerHTML=html;

  $('questionPalette').querySelectorAll('[data-question]').forEach(btn=>{
    btn.onclick=()=>{
      collectAnswers();
      currentQuestion=Number(btn.dataset.question);
      renderQuestion();
    };
  });
}

function renderQuestion(){
  if(!exam)return;

  ensureExamUI();

  const questions=exam.exam.questions;
  const q=questions[currentQuestion];
  if(!q)return;

  const selected=attemptAnswers[currentQuestion];
  const marked=markedQuestions.includes(currentQuestion);

  $('questionMeta').textContent=tr(
    `প্রশ্ন ${currentQuestion+1} / ${questions.length}`,
    `Question ${currentQuestion+1} / ${questions.length}`
  );

  $('questionsarea').innerHTML=`
    <div class="question-card">
      <p><strong>${currentQuestion+1}. ${escapeHtml(q.text)}</strong></p>
      <p class="review-status">${marked?'★ '+tr('Review-এর জন্য চিহ্নিত','Marked for Review'):''}</p>
      ${q.options.map((o,j)=>`
        <label>
          <input type="radio" name="q${currentQuestion}" value="${j}" ${selected===j?'checked':''}>
          ${String.fromCharCode(65+j)}. ${escapeHtml(o)}
        </label>
      `).join('')}
      <p>${tr('নম্বর','Marks')}: ${escapeHtml(q.marks)}</p>
    </div>
  `;

  $('questionsarea').querySelectorAll('input[type="radio"]').forEach(input=>{
    input.addEventListener('change',()=>{
      attemptAnswers[currentQuestion]=Number(input.value);
      updatePalette();
      saveAttempt();
    });
  });

  $('previousQuestion').textContent='Previous';
  $('nextQuestion').textContent='Next';
  $('saveNext').textContent='Save & Next';
  $('clearResponse').textContent='Clear Response';
  $('markReview').textContent=marked?'Remove Review':'Mark for Review';

  $('previousQuestion').disabled=currentQuestion===0;
  $('nextQuestion').disabled=currentQuestion===questions.length-1;

  updatePalette();
  saveAttempt();
}

function renderExam(){
  $('candidate').classList.add('hidden');
  $('admin').classList.add('hidden');
  $('exam').classList.remove('hidden');
  $('examtitle').textContent=exam.exam.title;

  if(!Array.isArray(attemptAnswers)||attemptAnswers.length!==exam.exam.questions.length){
    attemptAnswers=Array(exam.exam.questions.length).fill(-1);
  }

  currentQuestion=Math.max(0,Math.min(currentQuestion,exam.exam.questions.length-1));
  renderQuestion();
}

/* TIMER */
function startTimer(){
  clearInterval(timerId);
  tick();

  if(exam&&remaining>0){
    timerId=setInterval(tick,250);
  }
}

function tick(){
  if(!exam)return;

  remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));

  const m=Math.floor(remaining/60);
  const s=remaining%60;

  $('timer').textContent=`${m}:${String(s).padStart(2,'0')}`;

  const warning=remaining>0&&remaining<=300;

  $('timer').classList.toggle('timer-warning',warning);
  $('timerWarning').classList.toggle('hidden',!warning);

  if(warning){
    $('timerWarning').textContent=tr(
      'সতর্কতা: পরীক্ষার আর ৫ মিনিট বা তার কম সময় বাকি!',
      'Warning: 5 minutes or less remaining!'
    );
  }

  if(remaining<=0){
    clearInterval(timerId);
    $('timerWarning').classList.remove('hidden');
    $('timerWarning').textContent=tr(
      'সময় শেষ! পরীক্ষা জমা দেওয়া হচ্ছে...',
      'Time is up! Submitting exam...'
    );
    submitExam(true);
  }
}

/* RESTORE ATTEMPT */
function restoreAttempt(){
  try{
    const raw=localStorage.getItem(ATTEMPT_KEY);
    if(!raw)return false;

    const saved=JSON.parse(raw);

    if(!saved||!saved.exam||!saved.exam.exam||
      !Array.isArray(saved.exam.exam.questions)||
      !Number.isFinite(saved.deadline)){
      return false;
    }

    exam=saved.exam;
    deadline=saved.deadline;
    attemptAnswers=Array.isArray(saved.answers)?saved.answers:[];
    markedQuestions=Array.isArray(saved.markedQuestions)?saved.markedQuestions:[];
    currentQuestion=Number.isInteger(saved.currentQuestion)?saved.currentQuestion:0;

    if(deadline<=Date.now()){
      localStorage.removeItem(ATTEMPT_KEY);
      exam=null;
      return false;
    }

    renderExam();
    startTimer();

    say(tr(
      'আগের পরীক্ষা পুনরায় চালু হয়েছে।',
      'Your previous exam has been restored.'
    ));

    return true;

  }catch(e){
    localStorage.removeItem(ATTEMPT_KEY);
    return false;
  }
}

/* RESULT DASHBOARD */
function formatDate(dateString){
  const d=new Date(dateString);
  if(Number.isNaN(d.getTime()))return '-';
  return d.toLocaleString();
}

function renderResults(rows){
  allResults=Array.isArray(rows)?rows:[];

  const total=allResults.length;

  const passed=allResults.filter(r=>
    Number(r.total)>0&&
    Number(r.score)/Number(r.total)*100>=PASS_PERCENT
  ).length;

  const failed=total-passed;

  const average=total
    ?allResults.reduce((sum,r)=>
      sum+(Number(r.total)>0?Number(r.score)/Number(r.total)*100:0),0
    )/total
    :0;

  $('resultlist').innerHTML=`
    <div class="result-dashboard">
      <h2>📊 ${tr('পরীক্ষার ফলাফল Dashboard','Exam Result Dashboard')}</h2>
      <p>${tr('Pass Mark','Pass Mark')}: <strong>${PASS_PERCENT}%</strong></p>

      <div class="result-stats">
        <div class="result-stat">${tr('মোট পরীক্ষার্থী','Total Candidates')}<strong>${total}</strong></div>
        <div class="result-stat">${tr('Pass','Passed')}<strong class="result-pass">${passed}</strong></div>
        <div class="result-stat">${tr('Fail','Failed')}<strong class="result-fail">${failed}</strong></div>
        <div class="result-stat">${tr('গড় Percentage','Average Percentage')}<strong>${average.toFixed(1)}%</strong></div>
      </div>

      <input id="resultSearch" class="result-search" placeholder="${tr('নাম অথবা পরীক্ষার নাম লিখে Search করুন','Search candidate or exam name')}">

      <div class="result-actions">
        <button class="result-print" id="printResults">🖨️ ${tr('Print / Save PDF','Print / Save PDF')}</button>
        <button class="result-refresh" id="refreshResults">↻ ${tr('Refresh Results','Refresh Results')}</button>
      </div>

      <div class="result-table-wrap">
        <table class="result-table">
          <thead><tr>
            <th>SL</th>
            <th>${tr('পরীক্ষার্থীর নাম','Candidate')}</th>
            <th>${tr('পরীক্ষার নাম','Exam')}</th>
            <th>${tr('নম্বর','Marks')}</th>
            <th>Percentage</th>
            <th>Status</th>
            <th>${tr('তারিখ ও সময়','Date & Time')}</th>
          </tr></thead>
          <tbody id="resultRows"></tbody>
        </table>
      </div>
      <p id="resultCount"></p>
    </div>
  `;

  function showRows(query=''){
    const filtered=allResults.filter(r=>
      String(r.candidate||'').toLowerCase().includes(query.toLowerCase())||
      String(r.examTitle||'').toLowerCase().includes(query.toLowerCase())
    );

    $('resultRows').innerHTML=filtered.map((r,i)=>{
      const score=Number(r.score)||0;
      const marks=Number(r.total)||0;
      const percent=marks>0?score/marks*100:0;
      const pass=marks>0&&percent>=PASS_PERCENT;

      return `<tr>
        <td>${i+1}</td>
        <td>${escapeHtml(r.candidate||'-')}</td>
        <td>${escapeHtml(r.examTitle||'-')}</td>
        <td>${score} / ${marks}</td>
        <td>${percent.toFixed(1)}%</td>
        <td class="${pass?'result-pass':'result-fail'}">${pass?'PASS':'FAIL'}</td>
        <td>${escapeHtml(formatDate(r.submittedAt))}</td>
      </tr>`;
    }).join('');

    $('resultCount').textContent=
      `${tr('দেখানো হচ্ছে','Showing')} ${filtered.length} ${tr('জন পরীক্ষার্থী','candidates')}`;

    if(!filtered.length){
      $('resultRows').innerHTML=
        `<tr><td colspan="7">${tr('কোনো ফলাফল পাওয়া যায়নি','No results found')}</td></tr>`;
    }
  }

  showRows();

  $('resultSearch').addEventListener('input',e=>showRows(e.target.value));
  $('printResults').onclick=()=>window.print();
  $('refreshResults').onclick=()=>loadResults();
}

async function loadResults(){
  try{
    const rows=await api('/api/admin/results');
    renderResults(rows);
    if(!rows.length)say(tr('এখনও কোনো ফলাফল নেই','No results yet'));
  }catch(e){
    say(e.message,true);
  }
}

/* EXAM MANAGEMENT UI */
function ensureManageExamsUI(){
  if($('manageExamsSection'))return;

  addExamStyles();

  const section=document.createElement('section');
  section.id='manageExamsSection';
  section.className='manage-exams';

  section.innerHTML=`
    <hr>
    <h3>📚 ${tr('পরীক্ষা পরিচালনা','Manage Exams')}</h3>
    <p>${tr('তৈরি করা পরীক্ষাগুলি এখানে দেখুন, Active/Inactive করুন অথবা Delete করুন।','View, activate, deactivate or delete created exams here.')}</p>

    <input id="examManageSearch" class="manage-search"
      placeholder="${tr('পরীক্ষার নাম অথবা Exam Code দিয়ে Search করুন','Search by exam title or exam code')}">

    <button type="button" id="refreshExams" class="exam-refresh">
      ↻ ${tr('পরীক্ষার তালিকা Refresh','Refresh Exam List')}
    </button>

    <p id="manageExamCount" class="manage-count"></p>
    <div id="manageExamList">
      <p class="manage-empty">${tr('পরীক্ষার তালিকা লোড করুন।','Load the exam list.')}</p>
    </div>
  `;

  $('adminarea').appendChild(section);

  $('refreshExams').onclick=loadExams;
  $('examManageSearch').addEventListener('input',e=>{
    renderExamList(e.target.value);
  });

  $('manageExamList').addEventListener('click',async e=>{
    const button=e.target.closest('button[data-action]');
    if(!button)return;

    const id=button.dataset.id;
    const action=button.dataset.action;
    const selected=allExams.find(x=>String(x.id)===String(id));

    if(!selected)return;

    if(action==='toggle'){
      try{
        await api(
          '/api/admin/exams/'+encodeURIComponent(id),
          {active:!selected.active},
          'PATCH'
        );

        say(selected.active
          ?tr('পরীক্ষাটি Inactive করা হয়েছে।','Exam deactivated.')
          :tr('পরীক্ষাটি Active করা হয়েছে।','Exam activated.')
        );

        await loadExams();

      }catch(err){
        say(err.message,true);
      }
    }

    if(action==='delete'){
      const confirmed=confirm(
        tr(
          'আপনি কি নিশ্চিতভাবে এই পরীক্ষা Delete করতে চান? আগের ফলাফল থাকবে, কিন্তু পরীক্ষাটি মুছে যাবে।',
          'Are you sure you want to delete this exam? Previous results will remain, but the exam will be removed.'
        )
      );

      if(!confirmed)return;

      try{
        await api(
          '/api/admin/exams/'+encodeURIComponent(id),
          null,
          'DELETE'
        );

        say(tr('পরীক্ষাটি Delete হয়েছে।','Exam deleted successfully.'));
        await loadExams();

      }catch(err){
        say(err.message,true);
      }
    }
  });
}

/* LOAD EXAMS */
async function loadExams(){
  try{
    const rows=await api('/api/admin/exams');
    allExams=Array.isArray(rows)?rows:[];
    renderExamList($('examManageSearch')?.value||'');
  }catch(e){
    say(e.message,true);
  }
}

/* SHOW EXAMS */
function renderExamList(query=''){
  if(!$('manageExamList'))return;

  const filtered=allExams.filter(e=>
    String(e.title||'').toLowerCase().includes(query.toLowerCase())||
    String(e.code||'').toLowerCase().includes(query.toLowerCase())
  );

  $('manageExamCount').textContent=
    `${tr('মোট পরীক্ষা','Total Exams')}: ${filtered.length}`;

  if(!filtered.length){
    $('manageExamList').innerHTML=`
      <p class="manage-empty">
        ${tr('কোনো পরীক্ষা পাওয়া যায়নি।','No exams found.')}
      </p>
    `;
    return;
  }

  $('manageExamList').innerHTML=filtered.map(e=>{
    const active=!!e.active;

    return `
      <div class="manage-exam-card">
        <h4>${escapeHtml(e.title||'Untitled Exam')}</h4>

        <div class="manage-exam-info">
          <div>Exam Code: <strong>${escapeHtml(e.code||'-')}</strong></div>
          <div>Category: ${escapeHtml(e.category||'-')}</div>
          <div>Duration: ${escapeHtml(e.duration||'-')} minutes</div>
          <div>Questions: ${escapeHtml(e.questionCount??0)}</div>
          <div>Status:
            <span class="${active?'exam-active':'exam-inactive'}">
              ${active?'ACTIVE':'INACTIVE'}
            </span>
          </div>
          <div>Created: ${escapeHtml(formatDate(e.createdAt))}</div>
        </div>

        <div class="manage-exam-actions">
          <button type="button"
            class="exam-toggle"
            data-action="toggle"
            data-id="${escapeHtml(e.id)}">
            ${active?'Deactivate':'Activate'}
          </button>

          <button type="button"
            class="exam-delete"
            data-action="delete"
            data-id="${escapeHtml(e.id)}">
            🗑 Delete Exam
          </button>
        </div>
      </div>
    `;
  }).join('');
}

/* LANGUAGE */
$('lang').onclick=()=>{
  lang=lang==='bn'?'en':'bn';
  $('lang').textContent=lang==='bn'?'English':'বাংলা';

  document.querySelectorAll('[data-bn]').forEach(el=>{
    el.textContent=el.dataset[lang];
  });

  document.querySelectorAll('input').forEach(el=>{
    if(el.placeholder){
      el.placeholder=el.placeholder.replace(
        'আপনার নাম / Your name',
        lang==='bn'?'আপনার নাম':'Your name'
      );
    }
  });

  if(exam){
    renderQuestion();
    tick();
  }

  if(allResults.length)renderResults(allResults);

  if($('manageExamsSection')){
    ensureManageExamsUI();
    renderExamList($('examManageSearch')?.value||'');
  }
};

/* TABS */
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('.tab').forEach(x=>x.classList.remove('active'));
  b.classList.add('active');

  $('candidate').classList.toggle('hidden',b.dataset.tab!=='candidate');
  $('admin').classList.toggle('hidden',b.dataset.tab!=='admin');
  $('message').classList.add('hidden');
});

/* ADMIN LOGIN */
$('alogin').onclick=async()=>{
  try{
    await api('/api/admin/login',{
      username:$('auser').value,
      password:$('apass').value
    });

    $('adminarea').classList.remove('hidden');ensureQuestionToolsUI();

    ensureManageExamsUI();
    await loadExams();

    say(tr('Admin Login সফল হয়েছে','Admin login successful'));

  }catch(e){
    say(e.message,true);
  }
};

/* CREATE EXAM */
$('create').onclick=async()=>{
  try{
    const qs=$('questions').value.split('\n').filter(Boolean).map(line=>{
      const p=line.split('|').map(x=>x.trim());

      if(p.length<7){
        throw Error('প্রতি প্রশ্নে ৭টি অংশ দিন / Provide 7 fields per question');
      }

      const answer=Number(p[5]);

      if(!Number.isInteger(answer)||answer<0||answer>3){
        throw Error('সঠিক অপশনের নম্বর 0 থেকে 3 হতে হবে');
      }

      return {
        text:p[0],
        options:p.slice(1,5),
        answer,
        marks:Number(p[6])||1
      };
    });

    await api('/api/admin/exams',{
      title:$('etitle').value,
      category:$('category').value,
      duration:$('duration').value,
      code:$('ecode').value,
      password:$('epass').value,
      questions:qs
    });

    say(tr(
      'পরীক্ষা তৈরি হয়েছে। Candidate-দের Exam Code ও Password দিন।',
      'Exam created. Share the exam code and password with candidates.'
    ));

    $('etitle').value='';
    $('ecode').value='';
    $('epass').value='';
    $('questions').value='';

    if($('manageExamsSection'))await loadExams();

  }catch(e){
    say(e.message,true);
  }
};

/* RESULTS */
$('results').onclick=loadResults;

/* CANDIDATE LOGIN */
$('start').onclick=async()=>{
  try{
    const response=await api('/api/candidate/login',{
      name:$('cname').value,
      code:$('ccode').value,
      password:$('cpass').value
    });

    exam=response;

    const durationSeconds=Number(exam.exam.duration)*60;

    if(!Number.isFinite(durationSeconds)||durationSeconds<=0){
      throw Error('Invalid exam duration');
    }

    attemptAnswers=Array(exam.exam.questions.length).fill(-1);
    markedQuestions=[];
    currentQuestion=0;
    deadline=Date.now()+durationSeconds*1000;

    renderExam();
    startTimer();

  }catch(e){
    say(e.message,true);
  }
};

/* SUBMIT */
async function submitExam(automatic=false){
  if(!exam||isSubmitting)return;

  isSubmitting=true;

  const answers=collectAnswers();
  attemptAnswers=answers;
  saveAttempt();

  try{
    const r=await api('/api/candidate/submit',{answers});

    clearInterval(timerId);

    exam=null;
    deadline=0;
    attemptAnswers=[];
    markedQuestions=[];
    currentQuestion=0;
    isSubmitting=false;

    localStorage.removeItem(ATTEMPT_KEY);

    $('exam').classList.add('hidden');
    $('timer').classList.remove('timer-warning');
    $('timerWarning').classList.add('hidden');

    say(tr(
      `আপনার ফলাফল: ${r.score}/${r.total}`,
      `Your result: ${r.score}/${r.total}`
    ));

  }catch(e){
    isSubmitting=false;

    say(
      (automatic
        ?tr('স্বয়ংক্রিয় জমা সম্পন্ন হয়নি। Submit চাপুন।','Automatic submission failed. Press Submit. ')
        :'')+e.message,
      true
    );
  }
}

$('submit').onclick=()=>{
  if(!exam)return;

  if(confirm(tr(
    'আপনি কি পরীক্ষা জমা দিতে চান?',
    'Are you sure you want to submit the exam?'
  ))){
    clearInterval(timerId);
    submitExam(false);
  }
};

/* REFRESH PROTECTION */
window.addEventListener('beforeunload',()=>{
  if(exam)saveAttempt();
});

window.addEventListener('storage',event=>{
  if(event.key===ATTEMPT_KEY&&!event.newValue&&exam){
    clearInterval(timerId);
    exam=null;
  }
});

document.addEventListener('DOMContentLoaded',restoreAttempt);


/* TESTMOZ STYLE QUESTION MANAGEMENT */

function ensureQuestionToolsUI(){

  if($('questionTools')) return;

  const box=document.createElement('div');
  box.id='questionTools';
  box.className='manage-exams';

  box.innerHTML=`
    <hr>
    <h3>📝 Question Management</h3>

    <div id="manualQuestionList"></div>

    <button type="button" id="addAnotherQuestion" class="primary">
      + Add Another Question
    </button>

    <button type="button" id="addManualQuestions" class="primary">
      Add Manual Questions to Exam
    </button>

    <hr>

    <h4>📄 PDF Question Import</h4>

    <input id="questionPdf" type="file"
      accept=".pdf,application/pdf">

    <button type="button" id="extractPdf" class="outline">
      Extract PDF Text
    </button>

    <p id="pdfStatus"></p>

    <textarea id="pdfExtractedText" rows="8"
      placeholder="Extracted PDF text will appear here"></textarea>

    <button type="button" id="importPdfQuestions" class="primary">
      Import PDF Questions to Exam
    </button>

    <p class="hint">
      PDF থেকে Text Extract করে Import বাটনে চাপুন।
    </p>
  `;

  $('questions').before(box);

  const list=$('manualQuestionList');

  function createQuestion(){

    const card=document.createElement('div');
    card.className='manual-question-card';

    card.innerHTML=`
      <hr>
      <h4 class="manual-question-title"></h4>

      <label>Question</label>
      <textarea data-field="question" rows="2"
        placeholder="Enter question"></textarea>

      <label>Option A</label>
      <input data-field="a" placeholder="Option A">

      <label>Option B</label>
      <input data-field="b" placeholder="Option B">

      <label>Option C</label>
      <input data-field="c" placeholder="Option C">

      <label>Option D</label>
      <input data-field="d" placeholder="Option D">

      <label>Correct Answer</label>
      <select data-field="answer">
        <option value="0">Option A</option>
        <option value="1">Option B</option>
        <option value="2">Option C</option>
        <option value="3">Option D</option>
      </select>

      <label>Marks</label>
      <input data-field="marks" type="number" min="1" value="1">

      <button type="button" class="delete-manual-question">
        🗑 Delete Question
      </button>
    `;

    list.appendChild(card);
    updateNumbers();
  }

  function updateNumbers(){

    list.querySelectorAll('.manual-question-card')
      .forEach((card,i)=>{
        card.querySelector('.manual-question-title').textContent=
          'Question '+(i+1);
      });
  }

  function appendQuestions(newQuestions){

  const textarea=$('questions');

  const existing=textarea.value
    .split(/\r?\n/)
    .map(line=>line.trim())
    .filter(Boolean);

  const seen=new Set(
    existing.map(line=>line.toLowerCase().replace(/\s+/g,' '))
  );

  const unique=[];

  newQuestions.forEach(line=>{
    const normalized=line.trim().toLowerCase().replace(/\s+/g,' ');

    if(normalized && !seen.has(normalized)){
      seen.add(normalized);
      unique.push(line.trim());
    }
  });

  if(unique.length){
    textarea.value=[
      ...existing,
      ...unique
    ].join('\n');
  }

  return unique.length;
}

  /* MANUAL QUESTION ADD */

  $('addAnotherQuestion').onclick=()=>{
    createQuestion();
  };

  $('addManualQuestions').onclick=()=>{

    const lines=[];

    list.querySelectorAll('.manual-question-card')
      .forEach(card=>{

        const get=field=>
          card.querySelector('[data-field="'+field+'"]').value.trim();

        const values=[
          get('question'),
          get('a'),
          get('b'),
          get('c'),
          get('d')
        ];

        if(!values[0]) return;

        if(values.slice(1).some(v=>!v)){
          say('সব Option পূরণ করুন।',true);
          return;
        }

        lines.push([
          ...values,
          get('answer'),
          get('marks') || '1'
        ].join(' | '));
      });

    if(!lines.length){
      say('আগে Manual Question লিখুন।',true);
      return;
    }

    appendQuestions(lines);

    list.innerHTML='';
    createQuestion();

    say('Manual Questions Exam-এ যোগ হয়েছে।');
  };

  list.addEventListener('click',e=>{

    if(!e.target.classList.contains('delete-manual-question'))
      return;

    e.target.closest('.manual-question-card').remove();
    updateNumbers();
  });

  createQuestion();

  /* PDF TEXT TO MCQ */

  function parsePdfMcqText(source){

    const questions=[];
    let current=null;
    let currentOption=-1;

    const finish=()=>{
      if(current) questions.push(current);
    };

    source.split(/\r?\n/).forEach(raw=>{

      const line=raw.trim();
      if(!line) return;

      const answerMatch=line.match(/^Answer\s*:\s*(.*)$/i);

      if(answerMatch && current){
        current.answer=answerMatch[1].trim();
        currentOption=-1;
        return;
      }

      const questionMatch=line.match(/^\d+\s*[.)]\s*(.+)$/);

      if(questionMatch){
        finish();

        current={
          question:questionMatch[1].trim(),
          options:['','','',''],
          answer:''
        };

        currentOption=-1;
        return;
      }

      const optionMatch=line.match(/^([A-D])[\s.)\-:]+\s*(.+)$/i);

      if(optionMatch && current){
        currentOption=optionMatch[1].toUpperCase().charCodeAt(0)-65;
        current.options[currentOption]=optionMatch[2].trim();
        return;
      }

      if(current){

        if(currentOption>=0){
          current.options[currentOption]+=' '+line;
        }else{
          current.question+=' '+line;
        }
      }
    });

    finish();

    const output=[];

    questions.forEach(q=>{

      if(!q.question || q.options.some(o=>!o.trim()))
        return;

      const answer=q.answer.trim();
      let correct=-1;

      if(/^[A-D]$/i.test(answer)){
        correct=answer.toUpperCase().charCodeAt(0)-65;
      }else if(/^[1-4]$/.test(answer)){
        correct=Number(answer)-1;
      }else{
        correct=q.options.findIndex(o=>
          o.toLowerCase()===answer.toLowerCase()
        );
      }

      if(correct<0 || correct>3) return;

      output.push([
        q.question,
        ...q.options,
        correct,
        1
      ].join(' | '));
    });

    return output;
  }

  /* PDF EXTRACT */

  $('extractPdf').onclick=async()=>{

    const file=$('questionPdf').files[0];

    if(!file){
      say('প্রথমে একটি PDF File নির্বাচন করুন।',true);
      return;
    }

    try{

      $('pdfStatus').textContent='PDF পড়া হচ্ছে...';

      if(!window.pdfjsLib){

        await new Promise((resolve,reject)=>{

          const script=document.createElement('script');

          script.src='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';

          script.onload=resolve;
          script.onerror=reject;

          document.head.appendChild(script);
        });
      }

      pdfjsLib.GlobalWorkerOptions.workerSrc=
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

      const buffer=await file.arrayBuffer();

      const pdf=await pdfjsLib.getDocument({
        data:new Uint8Array(buffer)
      }).promise;

      let extracted='';

      for(let pageNo=1;pageNo<=pdf.numPages;pageNo++){

        const page=await pdf.getPage(pageNo);
        const content=await page.getTextContent();

        const items=content.items
          .filter(item=>item.str && item.str.trim())
          .map(item=>({
            text:item.str.trim(),
            x:item.transform ? item.transform[4] : 0,
            y:item.transform ? item.transform[5] : 0
          }))
          .sort((a,b)=>b.y-a.y || a.x-b.x);

        const rows=[];

        items.forEach(item=>{

          let row=rows.find(r=>Math.abs(r.y-item.y)<3);

          if(!row){
            row={y:item.y,items:[]};
            rows.push(row);
          }

          row.items.push(item);
        });

        rows.sort((a,b)=>b.y-a.y);

        rows.forEach(row=>{
          row.items.sort((a,b)=>a.x-b.x);
          extracted+=row.items.map(i=>i.text).join(' ')+'\n';
        });

        extracted+='\n';
      }

      $('pdfExtractedText').value=extracted;

      $('pdfStatus').textContent=
        'PDF Text Extract হয়েছে। এবার Import বাটনে চাপুন।';

      say('PDF Text Extract সফল হয়েছে।');

    }catch(error){

      $('pdfStatus').textContent='PDF পড়া যায়নি।';

      say('PDF Extract Error: '+error.message,true);
    }
  };

  /* PDF QUESTIONS IMPORT */

  
$('importPdfQuestions').onclick=()=>{

  const source=$('pdfExtractedText').value;

  if(!source.trim()){
    say('আগে PDF Text Extract করুন।',true);
    return;
  }

  const parsed=parsePdfMcqText(source);

  if(!parsed.length){
    say('প্রশ্ন পাওয়া যায়নি। PDF Text ও Answer Format পরীক্ষা করুন।',true);
    return;
  }

  const added=appendQuestions(parsed);

  if(added===0){
    $('pdfStatus').textContent=
      'এই PDF-এর প্রশ্নগুলি আগে থেকেই যোগ করা আছে।';

    say('Duplicate Question আটকানো হয়েছে।',true);
    return;
  }

  $('pdfStatus').textContent=
    added+' টি নতুন Question Exam-এ যোগ হয়েছে।';

  say(added+' টি নতুন PDF Question যোগ হয়েছে।');
};


}

/* END QUESTION MANAGEMENT */

