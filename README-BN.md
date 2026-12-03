# CBT Exam Master — বাংলা + English

এটি একটি প্রাথমিক bilingual CBT web app project। এতে Admin login, Technical/Non-Technical exam creation, private exam code/password, candidate login, timer, MCQ auto-marking এবং results আছে।

## গুরুত্বপূর্ণ সীমাবদ্ধতা
- এটি এখনো deploy করা হয়নি এবং APK ফাইল নয়।
- Online চালাতে Node.js hosting এবং persistent disk/database দরকার। Render-এ persistent disk `/var/data` mount করে `DATA_DIR=/var/data` দিন।
- `ADMIN_PASSWORD_HASH` হিসেবে bcrypt hash সেট করতে হবে। নিজের নতুন admin password-এর hash তৈরি করতে লোকাল কমান্ড: `node -e "console.log(require('bcryptjs').hashSync('YOUR_NEW_PASSWORD',12))"`
- Render environment variables: `ADMIN_USER=admin`, `ADMIN_PASSWORD_HASH=<উপরের hash>`, `SESSION_SECRET=<দীর্ঘ random secret>`, `DATA_DIR=/var/data`, `NODE_ENV=production`। Build command: `npm install`; Start command: `npm start`.
- Hosting provider-এ persistent disk ও HTTPS ব্যবহার করুন। ডিফল্ট session store production-এর জন্য উপযুক্ত নয়; public launch-এর আগে persistent session store, database, rate limiting, audit/security review যোগ করা দরকার।
- Candidate পরীক্ষার ফলাফল API-তে সেভ হয়; প্রশ্ন/উত্তরের ফরম্যাট: প্রতি লাইনে `প্রশ্ন | অপশন A | অপশন B | অপশন C | অপশন D | সঠিক অপশনের index (0-3) | নম্বর`।

## চালানো
Node.js 20+ ইনস্টল করে project folder-এ `npm install` এবং environment variables সেট করে `npm start` চালান।
