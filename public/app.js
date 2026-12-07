
let lang='bn',exam=null,timerId=null,remaining=0,deadline=0;
let attemptAnswers=[],markedQuestions=[],currentQuestion=0,isSubmitting=false;

const $=id=>document.getElementById(id);
const ATTEMPT_KEY='cbt_exam_master_active_attempt_v1';

function say(msg,bad=false){
  $('message').textContent=msg;
  $('message').classList.remove('hidden');
  $('message').style.background=bad?'#fde8e8':'#e3f4e9';
  $('message').style.color=bad?'#8a2020':'#155b32';
}
function tr(bn,en){return lang==='bn'?bn:en}

async function api(url,body){
  const r=await fetch(url,{
    method:body?'POST':'GET',
    credentials:'same-origin',
    headers:{'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined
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

function addExamStyles(){
  if($('examNavigationStyles'))return;
  const style=document.createElement('style');
  style.id='examNavigationStyles';
  style.textContent=`
    .exam-controls{display:flex;gap:8px;flex-wrap:wrap;margin:15px 0}
    .exam-controls button,.palette-grid button{
      border:0;border-radius:7px;padding:11px 14px;
      font-weight:600;cursor:pointer;
    }
    .exam-controls button:disabled{opacity:.4;cursor:not-allowed}
    .nav-prev{background:#e5e7eb;color:#222}
    .nav-next{background:#1769aa;color:white}
    .nav-save{background:#198754;color:white}
    .nav-clear{background:#f3d36a;color:#333}
    .nav-review{background:#7952a3;color:white}
    .question-palette{margin:18px 0;padding:14px;
      border:1px solid #ddd;border-radius:10px}
    .question-palette h3{margin:0 0 12px}
    .palette-grid{display:grid;
      grid-template-columns:repeat(auto-fill,minmax(43px,1fr));gap:8px}
    .palette-grid button{min-height:42px;background:#e5e7eb;color:#222}
    .palette-grid button.answered{background:#198754;color:white}
    .palette-grid button.unanswered{background:#dc3545;color:white}
    .palette-grid button.marked{background:#7952a3;color:white}
    .palette-grid button.answered-marked{
      background:#087f8c;color:white}
    .palette-grid button.current{
      outline:3px solid #1769aa;outline-offset:2px;
      transform:scale(1.04)}
    .palette-legend{display:flex;gap:12px;flex-wrap:wrap;
      margin-top:14px;font-size:13px}
    .legend-item{display:flex;align-items:center;gap:5px}
    .legend-dot{width:13px;height:13px;border-radius:3px}
    .question-count{font-weight:600;margin:12px 0}
    .question-card{padding:14px;border:1px solid #ddd;
      border-radius:9px;margin:12px 0}
    .question-card label{display:block;padding:9px 5px;
      cursor:pointer}
    .question-card input{margin-right:7px}
    .review-status{font-size:13px;color:#7952a3;font-weight:bold}
    .timer-warning{color:#d00000!important;
      animation:timerBlink 1s infinite}
    @keyframes timerBlink{50%{opacity:.45}}
    @media(max-width:480px){
      .exam-controls button{flex:1 1 42%;font-size:13px}
      .question-palette{padding:10px}
    }
  `;
  document.head.appendChild(style);
}

function saveAttempt(){
  if(!exam)return;
  try{
    localStorage.setItem(ATTEMPT_KEY,JSON.stringify({
      exam,deadline,answers:collectAnswers(),
      markedQuestions,currentQuestion,savedAt:Date.now()
    }));
  }catch(e){
    say(tr('পরীক্ষার অগ্রগতি সংরক্ষণ করা যাচ্ছে না।',
      'Could not save exam progress.'),true);
  }
}

function collectAnswers(){
  if(!exam)return[];
  const selected=document.querySelector(
    `input[name="q${currentQuestion}"]:checked`
  );
  if(selected)attemptAnswers[currentQuestion]=Number(selected.value);
  return attemptAnswers.slice();
}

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
      <button type="button" id="previousQuestion" class="nav-prev"></button>
      <button type="button" id="clearResponse" class="nav-clear"></button>
      <button type="button" id="markReview" class="nav-review"></button>
      <button type="button" id="saveNext" class="nav-save"></button>
      <button type="button" id="nextQuestion" class="nav-next"></button>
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
      say(tr('উত্তর সংরক্ষিত হয়েছে। শেষ প্রশ্নে আছেন।',
        'Answer saved. You are on the last question.'));
    }
  };

  $('clearResponse').onclick=()=>{
    attemptAnswers[currentQuestion]=-1;
    renderQuestion();
    saveAttempt();
  };

  $('markReview').onclick=()=>{
    const i=currentQuestion;
    if(markedQuestions.includes(i)){
      markedQuestions=markedQuestions.filter(x=>x!==i);
    }else{
      markedQuestions.push(i);
    }
    renderQuestion();
    saveAttempt();
  };
}

function renderQuestion(){
  if(!exam)return;

  ensureExamUI();
  const questions=exam.exam.questions;
  const q=questions[currentQuestion];
  if(!q)return;

  const selected=attemptAnswers[currentQuestion];
  const isMarked=markedQuestions.includes(currentQuestion);

  $('questionMeta').textContent=
    tr(`প্রশ্ন ${currentQuestion+1} / ${questions.length}`,
       `Question ${currentQuestion+1} / ${questions.length}`);

  $('questionsarea').innerHTML=`
    <div class="question-card">
      <p><strong>${currentQuestion+1}. ${escapeHtml(q.text)}</strong></p>
      <p class="review-status">${isMarked?
        tr('★ Review-এর জন্য চিহ্নিত','★ Marked for Review'):''}</p>
      ${q.options.map((o,j)=>`
        <label>
          <input type="radio" name="q${currentQuestion}"
            value="${j}" ${selected===j?'checked':''}>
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

  $('previousQuestion').textContent=tr('Previous','Previous');
  $('nextQuestion').textContent=tr('Next','Next');
  $('saveNext').textContent=tr('Save & Next','Save & Next');
  $('clearResponse').textContent=tr('Clear Response','Clear Response');
  $('markReview').textContent=isMarked?
    tr('Remove Review','Remove Review'):
    tr('Mark for Review','Mark for Review');

  $('previousQuestion').disabled=currentQuestion===0;
  $('nextQuestion').disabled=currentQuestion===questions.length-1;

  updatePalette();
  saveAttempt();
}

function updatePalette(){
  if(!exam)return;

  const total=exam.exam.questions.length;
  let html=`
    <h3>${tr('Question Palette','Question Palette')}</h3>
    <div class="palette-grid">
  `;

  for(let i=0;i<total;i++){
    const answered=Number.isInteger(attemptAnswers[i])&&attemptAnswers[i]>=0;
    const marked=markedQuestions.includes(i);
    let status=answered?(marked?'answered-marked':'answered'):
      (marked?'marked':'unanswered');

    html+=`
      <button type="button" class="${status} ${i===currentQuestion?'current':''}"
        data-question="${i}" aria-label="Question ${i+1}">
        ${i+1}
      </button>
    `;
  }

  html+=`</div>
    <div class="palette-legend">
      <span class="legend-item"><i class="legend-dot" style="background:#198754"></i>${tr('উত্তর দেওয়া','Answered')}</span>
      <span class="legend-item"><i class="legend-dot" style="background:#dc3545"></i>${tr('উত্তর দেওয়া হয়নি','Unanswered')}</span>
      <span class="legend-item"><i class="legend-dot" style="background:#7952a3"></i>${tr('Review','Marked for Review')}</span>
      <span class="legend-item"><i class="legend-dot" style="background:#087f8c"></i>${tr('উত্তর + Review','Answered + Review')}</span>
    </div>
  `;

  $('questionPalette').innerHTML=html;

  $('questionPalette').querySelectorAll('[data-question]').forEach(btn=>{
    btn.onclick=()=>{
      collectAnswers();
      currentQuestion=Number(btn.dataset.question);
      renderQuestion();
    };
  });
}

function renderExam(){
  $('candidate').classList.add('hidden');
  $('admin').classList.add('hidden');
  $('exam').classList.remove('hidden');
  $('examtitle').textContent=exam.exam.title;

  if(!Array.isArray(attemptAnswers)||
     attemptAnswers.length!==exam.exam.questions.length){
    attemptAnswers=Array(exam.exam.questions.length).fill(-1);
  }

  currentQuestion=Math.max(0,Math.min(
    currentQuestion,exam.exam.questions.length-1
  ));

  renderQuestion();
}

function startTimer(){
  clearInterval(timerId);
  tick();
  if(exam&&remaining>0)timerId=setInterval(tick,250);
}

function tick(){
  if(!exam)return;

  remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));
  const m=Math.floor(remaining/60),s=remaining%60;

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

function restoreAttempt(){
  try{
    const raw=localStorage.getItem(ATTEMPT_KEY);
    if(!raw)return false;

    const saved=JSON.parse(raw);

    if(!saved||!saved.exam||!saved.exam.exam||
       !Array.isArray(saved.exam.exam.questions)||
       !Number.isFinite(saved.deadline))return false;

    exam=saved.exam;
    deadline=saved.deadline;
    attemptAnswers=Array.isArray(saved.answers)?saved.answers:[];
    markedQuestions=Array.isArray(saved.markedQuestions)?
      saved.markedQuestions:[];
    currentQuestion=Number.isInteger(saved.currentQuestion)?
      saved.currentQuestion:0;

    if(deadline<=Date.now()){
      localStorage.removeItem(ATTEMPT_KEY);
      exam=null;
      return false;
    }

    renderExam();
    startTimer();

    say(tr('আগের পরীক্ষা পুনরায় চালু হয়েছে।',
      'Your previous exam has been restored.'));
    return true;
  }catch(e){
    localStorage.removeItem(ATTEMPT_KEY);
    return false;
  }
}

/* Language */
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

  if(exam)renderQuestion();
  if(exam)tick();
};

/* Tabs */
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('.tab').forEach(x=>x.classList.remove('active'));
  b.classList.add('active');

  $('candidate').classList.toggle('hidden',b.dataset.tab!=='candidate');
  $('admin').classList.toggle('hidden',b.dataset.tab!=='admin');
  $('message').classList.add('hidden');
});

/* Admin Login */
$('alogin').onclick=async()=>{
  try{
    await api('/api/admin/login',{
      username:$('auser').value,
      password:$('apass').value
    });
    $('adminarea').classList.remove('hidden');
    say(tr('Admin Login সফল হয়েছে','Admin login successful'));
  }catch(e){say(e.message,true)}
};

/* Create Exam */
$('create').onclick=async()=>{
  try{
    const qs=$('questions').value.split('\n').filter(Boolean).map(line=>{
      const p=line.split('|').map(x=>x.trim());

      if(p.length<7)throw Error(
        'প্রতি প্রশ্নে ৭টি অংশ দিন / Provide 7 fields per question'
      );

      const answer=Number(p[5]);
      if(!Number.isInteger(answer)||answer<0||answer>3){
        throw Error('সঠিক অপশনের নম্বর 0 থেকে 3 হতে হবে');
      }

      return{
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

    say(tr('পরীক্ষা তৈরি হয়েছে। Candidate-দের Exam Code ও Password দিন।',
      'Exam created. Share the exam code and password with candidates.'));
  }catch(e){say(e.message,true)}
};

/* Results */
$('results').onclick=async()=>{
  try{
    const rows=await api('/api/admin/results');
    $('resultlist').textContent=JSON.stringify(rows,null,2);
    if(!rows.length)say(tr('এখনও কোনো ফলাফল নেই','No results yet'));
  }catch(e){say(e.message,true)}
};

/* Candidate Login */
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
  }catch(e){say(e.message,true)}
};

/* Submit Exam */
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

    say(tr(`আপনার ফলাফল: ${r.score}/${r.total}`,
      `Your result: ${r.score}/${r.total}`));
  }catch(e){
    isSubmitting=false;
    say((automatic?
      tr('স্বয়ংক্রিয় জমা সম্পন্ন হয়নি। Submit চাপুন।',
         'Automatic submission failed. Press Submit. '):
      '')+e.message,true);
  }
}

$('submit').onclick=()=>{
  if(!exam)return;
  if(confirm(tr('আপনি কি পরীক্ষা জমা দিতে চান?',
    'Are you sure you want to submit the exam?'))){
    clearInterval(timerId);
    submitExam(false);
  }
};

/* Save on refresh */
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
