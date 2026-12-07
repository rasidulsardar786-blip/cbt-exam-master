let lang='bn',exam=null,timerId=null,remaining=0,deadline=0,attemptAnswers=[],isSubmitting=false;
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
  const r=await fetch(url,{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  const d=await r.json();
  if(!r.ok)throw Error(d.error||'Request failed');
  return d;
}
function saveAttempt(){
  if(!exam)return;
  try{
    localStorage.setItem(ATTEMPT_KEY,JSON.stringify({
      exam,deadline,answers:collectAnswers(),savedAt:Date.now()
    }));
  }catch(e){
    say(tr('এই ব্রাউজারে পরীক্ষার অগ্রগতি সংরক্ষণ করা যাচ্ছে না।','This browser could not save your exam progress.'),true);
  }
}
function collectAnswers(){
  if(!exam)return [];
  return exam.exam.questions.map((q,i)=>{
    const selected=document.querySelector(`input[name="q${i}"]:checked`);
    return selected?Number(selected.value):(Number.isInteger(attemptAnswers[i])?attemptAnswers[i]:-1);
  });
}
function renderExam(){
  $('candidate').classList.add('hidden');
  $('admin').classList.add('hidden');
  $('exam').classList.remove('hidden');
  $('examtitle').textContent=exam.exam.title;
  $('questionsarea').innerHTML=exam.exam.questions.map((q,i)=>{
    const selected=attemptAnswers[i];
    return `<div class="q"><p>${i+1}. ${escapeHtml(q.text)} (${escapeHtml(q.marks)} mark)</p>${q.options.map((o,j)=>`<label><input type="radio" name="q${i}" value="${j}" style="width:auto" ${selected===j?'checked':''}> ${String.fromCharCode(65+j)}. ${escapeHtml(o)}</label>`).join('')}</div>`;
  }).join('');
  $('questionsarea').querySelectorAll('input[type="radio"]').forEach(input=>{
    input.addEventListener('change',()=>{
      const match=input.name.match(/^q(\d+)$/);
      if(match)attemptAnswers[Number(match[1])]=Number(input.value);
      saveAttempt();
    });
  });
  saveAttempt();
}
function startTimer(){
  clearInterval(timerId);
  tick();
  if(exam && remaining>0)timerId=setInterval(tick,250);
}
function tick(){
  if(!exam)return;
  remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));
  const m=Math.floor(remaining/60),s=remaining%60;
  $('timer').textContent=`${m}:${String(s).padStart(2,'0')}`;
  const warning=remaining>0 && remaining<=300;
  $('timer').classList.toggle('timer-warning',warning);
  $('timerWarning').classList.toggle('hidden',!warning);
  if(warning)$('timerWarning').textContent=tr('সতর্কতা: পরীক্ষার আর ৫ মিনিট বা তার কম সময় বাকি!','Warning: 5 minutes or less remaining!');
  if(remaining<=0){
    clearInterval(timerId);
    $('timerWarning').classList.remove('hidden');
    $('timerWarning').textContent=tr('সময় শেষ! আপনার পরীক্ষা জমা দেওয়া হচ্ছে...','Time is up! Your exam is being submitted...');
    submitExam(true);
  }
}
function escapeHtml(s){
  return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function restoreAttempt(){
  try{
    const raw=localStorage.getItem(ATTEMPT_KEY);
    if(!raw)return false;
    const saved=JSON.parse(raw);
    if(!saved || !saved.exam || !saved.exam.exam || !Array.isArray(saved.exam.exam.questions) || !Number.isFinite(saved.deadline))return false;
    exam=saved.exam;
    deadline=saved.deadline;
    attemptAnswers=Array.isArray(saved.answers)?saved.answers:[];
    renderExam();
    startTimer();
    say(tr('আগের পরীক্ষা পুনরায় চালু হয়েছে। বাকি সময় অপরিবর্তিত আছে।','Your previous exam has been restored. The remaining time is unchanged.'));
    return true;
  }catch(e){
    localStorage.removeItem(ATTEMPT_KEY);
    return false;
  }
}
$('lang').onclick=()=>{
  lang=lang==='bn'?'en':'bn';
  $('lang').textContent=lang==='bn'?'English':'বাংলা';
  document.querySelectorAll('[data-bn]').forEach(el=>el.textContent=el.dataset[lang]);
  document.querySelectorAll('input').forEach(el=>{
    if(el.placeholder)el.placeholder=el.placeholder.replace('আপনার নাম / Your name',lang==='bn'?'আপনার নাম':'Your name');
  });
  if(exam)tick();
};
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('.tab').forEach(x=>x.classList.remove('active'));
  b.classList.add('active');
  $('candidate').classList.toggle('hidden',b.dataset.tab!=='candidate');
  $('admin').classList.toggle('hidden',b.dataset.tab!=='admin');
  $('message').classList.add('hidden');
});
$('alogin').onclick=async()=>{
  try{
    await api('/api/admin/login',{username:$('auser').value,password:$('apass').value});
    $('adminarea').classList.remove('hidden');
    say(tr('Admin Login সফল হয়েছে','Admin login successful'));
  }catch(e){say(e.message,true)}
};
$('create').onclick=async()=>{
  try{
    const qs=$('questions').value.split('\n').filter(Boolean).map(line=>{
      const p=line.split('|').map(x=>x.trim());
      if(p.length<7)throw Error('প্রতি প্রশ্নে ৭টি অংশ দিন / Provide 7 fields per question');
      return{text:p[0],options:p.slice(1,5),answer:Number(p[5]),marks:Number(p[6])};
    });
    await api('/api/admin/exams',{title:$('etitle').value,category:$('category').value,duration:$('duration').value,code:$('ecode').value,password:$('epass').value,questions:qs});
    say(tr('পরীক্ষা তৈরি হয়েছে। Candidate-দের Exam Code ও Password দিন।','Exam created. Share the exam code and password with candidates.'));
  }catch(e){say(e.message,true)}
};
$('results').onclick=async()=>{
  try{
    const rows=await api('/api/admin/results');
    $('resultlist').textContent=JSON.stringify(rows,null,2);
    if(!rows.length)say(tr('এখনও কোনো ফলাফল নেই','No results yet'));
  }catch(e){say(e.message,true)}
};
$('start').onclick=async()=>{
  try{
    const response=await api('/api/candidate/login',{name:$('cname').value,code:$('ccode').value,password:$('cpass').value});
    exam=response;
    const durationSeconds=Number(exam.exam.duration)*60;
    if(!Number.isFinite(durationSeconds)||durationSeconds<=0)throw Error('Invalid exam duration');
    attemptAnswers=Array(exam.exam.questions.length).fill(-1);
    deadline=Date.now()+durationSeconds*1000;
    renderExam();
    startTimer();
  }catch(e){say(e.message,true)}
};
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
    localStorage.removeItem(ATTEMPT_KEY);
    $('exam').classList.add('hidden');
    $('timer').classList.remove('timer-warning');
    $('timerWarning').classList.add('hidden');
    say(tr(`আপনার ফলাফল: ${r.score}/${r.total}`,`Your result: ${r.score}/${r.total}`));
  }catch(e){
    isSubmitting=false;
    say((automatic?tr('স্বয়ংক্রিয় জমা সম্পন্ন হয়নি। ইন্টারনেট সংযোগ পরীক্ষা করে Submit চাপুন। ','Automatic submission did not complete. Check your connection and press Submit. '):'')+e.message,true);
  }
}
$('submit').onclick=()=>{
  if(confirm(tr('আপনি কি পরীক্ষা জমা দিতে চান?','Submit your exam now?'))){
    clearInterval(timerId);
    submitExam(false);
  }
};
window.addEventListener('beforeunload',saveAttempt);
window.addEventListener('storage',event=>{
  if(event.key===ATTEMPT_KEY && !event.newValue && exam){
    clearInterval(timerId);
    exam=null;
  }
});
document.addEventListener('DOMContentLoaded',restoreAttempt);
