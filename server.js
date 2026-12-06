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
fs.mkdirSync(DATA_DIR, {recursive:true});
if (!fs.existsSync(DB)) fs.writeFileSync(DB, JSON.stringify({exams:[], candidates:[], results:[]}));
const read = () => JSON.parse(fs.readFileSync(DB,'utf8'));
const write = d => fs.writeFileSync(DB, JSON.stringify(d,null,2));
app.use(express.json({limit:'2mb'}));
app.use(session({secret:process.env.SESSION_SECRET || 'change-this-session-secret',resave:false,saveUninitialized:false,cookie:{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',maxAge:8*60*60*1000}}));
app.use(express.static(path.join(__dirname,'public')));
const adminOnly=(req,res,next)=>req.session.admin?next():res.status(401).json({error:'Admin login required'});
const candidateOnly=(req,res,next)=>req.session.candidate?next():res.status(401).json({error:'Candidate login required'});;
app.post('/api/admin/logout',(req,res)=>{req.session.destroy(()=>res.json({ok:true}));});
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
app.get('/api/admin/exams',adminOnly,(req,res)=>res.json(read().exams));
app.post('/api/admin/exams',adminOnly,(req,res)=>{const {title,category,duration,code,password,questions}=req.body||{}; if(!title||!code||!password||!Array.isArray(questions)||!questions.length) return res.status(400).json({error:'Title, exam code, password and at least one question are required'}); const d=read(); if(d.exams.some(e=>e.code===code)) return res.status(409).json({error:'Exam code already exists'}); const exam={id:Date.now().toString(),title,category:category==='technical'?'technical':'nontechnical',duration:Math.max(1,Number(duration)||30),code,password,questions:questions.map(q=>({text:String(q.text||''),options:(q.options||[]).slice(0,4).map(String),answer:Number(q.answer)||0,marks:Number(q.marks)||1})),active:true,createdAt:new Date().toISOString()}; d.exams.push(exam); write(d); res.json({ok:true,id:exam.id});});
app.patch('/api/admin/exams/:id',(req,res)=>{if(!req.session.admin)return res.status(401).json({error:'Admin login required'}); const d=read(); const e=d.exams.find(x=>x.id===req.params.id); if(!e)return res.status(404).json({error:'Not found'}); e.active=!!req.body.active; write(d);res.json({ok:true});});
app.get('/api/admin/results',adminOnly,(req,res)=>res.json(read().results.map(r=>({candidate:r.candidate,examTitle:r.examTitle,score:r.score,total:r.total,submittedAt:r.submittedAt}))));
app.post('/api/candidate/login',(req,res)=>{const {name,code,password}=req.body||{}; const d=read(); const e=d.exams.find(x=>x.code===code&&x.password===password&&x.active); if(!e)return res.status(401).json({error:'Exam code or password is incorrect'}); if(!name)return res.status(400).json({error:'Candidate name is required'}); const cid=Date.now().toString(); req.session.candidate={id:cid,name,examId:e.id}; res.json({ok:true,exam:{id:e.id,title:e.title,category:e.category,duration:e.duration,questions:e.questions.map((q,i)=>({number:i+1,text:q.text,options:q.options,marks:q.marks}))}});});
app.post('/api/candidate/submit',candidateOnly,(req,res)=>{const d=read(); const c=req.session.candidate; const e=d.exams.find(x=>x.id===c.examId); if(!e)return res.status(404).json({error:'Exam not found'}); if(d.results.some(r=>r.candidateId===c.id))return res.status(409).json({error:'Already submitted'}); const answers=req.body.answers||[]; let score=0,total=0; e.questions.forEach((q,i)=>{total+=q.marks; if(Number(answers[i])===q.answer)score+=q.marks;}); const result={candidateId:c.id,candidate:c.name,examTitle:e.title,score,total,submittedAt:new Date().toISOString()}; d.results.push(result); write(d); req.session.destroy(()=>{}); res.json({ok:true,score,total});});
app.get('/api/health',(req,res)=>res.json({ok:true,app:'CBT Exam Master'}));
app.listen(PORT,()=>console.log(`CBT Exam Master listening on ${PORT}`));
