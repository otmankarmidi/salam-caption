// CAPS, PEAKS and RIWAYAT come from data.js.
{
  const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)];
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, END = 66;

  // ---------------------------------------------------------------- the video on the first screen
  const names = { en: 'English', fr: 'Français', es: 'Español', id: 'Indonesia' };
  let t = 9.6, on = !still, tr = 'en', shown = -1, words = [], last = 0, seen = true;
  const arabic = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
  const clips = CAPS.map((c) => { const s = el('span', c.w.join(' ')); s.style.left = (c.s / END) * 100 + '%'; s.style.width = `calc(${((c.e - c.s) / END) * 100}% - 3px)`; $('#clips').append(s); return s; });
  for (const k in names) { const b = el('button', names[k]); b.type = 'button'; b.lang = k; b.onclick = () => { tr = k; chips(); text(); }; b.dataset.k = k; $('#chips').append(b); }
  function chips() { for (const b of $('#chips').children) b.setAttribute('aria-pressed', b.dataset.k === tr); }
  function text() { const c = CAPS[shown]; $('#tr').textContent = c ? c.tr[tr].trim() : ''; $('#tr').lang = tr; }
  function show(i) {
    shown = i; const c = CAPS[i]; clips.forEach((s, n) => s.classList.toggle('on', n === i)); words = [];
    if (!c) return;
    const p = $('#ar'); p.replaceChildren(); c.w.forEach((w, n) => { const s = el('span', w); words.push(s); p.append(s, n < c.w.length - 1 ? ' ' : ''); }); if (c.n) p.append('\u00a0' + arabic(c.n)); text();
  }
  const cv = $('#wave'), g = cv.getContext('2d');
  function wave() {
    const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!w) return;
    if (cv.width !== Math.round(w * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    const n = Math.min(PEAKS.length, Math.floor(w / 3.6)), b = w / n, x = t / END;
    for (let i = 0; i < n; i++) { const v = PEAKS[Math.floor((i / n) * PEAKS.length)] / 100, q = Math.max(2, v * h); g.fillStyle = (i + .5) / n < x ? '#4be0b0' : '#39706c'; g.fillRect(i * b, (h - q) / 2, Math.max(1.4, b - 1.6), q); }
  }
  function draw() {
    const i = CAPS.findIndex((c) => t >= c.s && t < c.e); if (i !== shown && i >= 0) show(i); clips.forEach((s, n) => s.classList.toggle('on', n === i));
    const c = CAPS[shown], live = c && i >= 0; $('#cap').style.opacity = live && t > c.e - .22 && t < CAPS.at(-1).e - .3 ? 0 : live ? 1 : 0;
    if (c) { let k = -1; c.t.forEach((a, n) => { if (t >= a) k = n; }); words.forEach((s, n) => s.classList.toggle('on', live && n === k)); }
    $('#head').style.transform = `translateX(${(t / END) * $('#line').clientWidth}px)`; const m = Math.floor(t); $('#clock').textContent = `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; $('#line').setAttribute('aria-valuenow', m); wave();
  }
  function tick(now) { const d = Math.min(.1, (now - last) / 1000); last = now; if (on && seen && !document.hidden) { t += d; if (t > 65.7) t = .5; draw(); } requestAnimationFrame(tick); }
  function key() { $('#ppi').setAttribute('d', on ? 'M7 5h3.500v14H7zM13.500 5H17v14h-3.500z' : 'M8 5v14l11-7z'); $('#pp').setAttribute('aria-label', on ? 'Pause' : 'Play'); }
  $('#pp').onclick = () => { on = !on; key(); };
  const line = $('#line'), go = (e) => { const r = line.getBoundingClientRect(); t = Math.min(65.5, Math.max(0, ((e.clientX - r.left) / r.width) * END)); draw(); };
  line.onpointerdown = (e) => { line.setPointerCapture(e.pointerId); go(e); line.onpointermove = go; }; line.onpointerup = line.onpointercancel = () => { line.onpointermove = null; };
  line.onkeydown = (e) => { const d = { ArrowRight: 2, ArrowLeft: -2 }[e.key]; if (d) { e.preventDefault(); t = Math.min(65.5, Math.max(0, t + d)); draw(); } };
  const eye = new IntersectionObserver((l) => { seen = l[0].isIntersecting; }); eye.observe($('.hero'));
  const size = new ResizeObserver(() => draw()); size.observe(line);
  chips(); key(); draw(); requestAnimationFrame((n) => { last = n; tick(n); });

  // ---------------------------------------------------------------- top bar, languages, export
  const bar = () => $('.top').classList.toggle('on', scrollY > 40); addEventListener('scroll', bar, { passive: true }); bar();
  const L = 'English|Français|Türkçe|اردو|Bahasa Indonesia|Español|Русский|বাংলা|Deutsch|हिन्दी|Português|فارسی|Italiano|Shqip|Bosanski|中文|日本語|한국어|Kiswahili|Hausa|Soomaali|Nederlands|Українська|Azərbaycanca|ไทย|Tiếng Việt|മലയാളം|தமிழ்|తెలుగు|Română|Čeština|Svenska|Norsk|Suomi|አማርኛ|Yorùbá'.split('|');
  for (let r = 0; r < 3; r++) { const d = el('div'), l = L.slice(r * 12, r * 12 + 12); for (const n of [...l, ...l]) d.append(el('span', n)); $('#belt').append(d); }
  const run = new IntersectionObserver((l) => $('#trio').classList.toggle('go', l[0].isIntersecting), { threshold: .2 }); run.observe($('#trio'));

  // ---------------------------------------------------------------- riwayat
  let rw = 0, lang = 'en';
  RIWAYAT.forEach((r, i) => { const b = el('button'); b.type = 'button'; b.onclick = () => { rw = i; riw(); }; $('#tabs').append(b); });
  function riw() {
    [...$('#tabs').children].forEach((b, i) => { b.textContent = RIWAYAT[i][lang === 'ar' ? 2 : 1]; b.setAttribute('aria-pressed', i === rw); });
    const [id, en, ar, w] = RIWAYAT[rw], p = $('#rtext'); p.style.fontFamily = `${id}, hafs, serif`; p.replaceChildren(el('b', w[0]), ' ' + w.slice(1).join(' ')); $('#rname').textContent = lang === 'ar' ? `من سورة الفاتحة برواية ${ar}` : `From Al-Fatihah, riwayah of ${en}`;
  }

  // ---------------------------------------------------------------- tutorial
  // One file for each chapter: they start fast, and the next one follows by itself.
  const PARTS = [['0:34', 'New project', 'المشروع'], ['1:17', 'Ayahs', 'الآيات'], ['1:06', 'Timeline and sound', 'التلاوة والصوت'], ['2:38', 'Design', 'التصميم'], ['2:31', 'Languages and export', 'اللغات والنشر']], film = $('#film');
  let part = 0;
  PARTS.forEach(([len], i) => { const b = el('button'); b.type = 'button'; b.append(el('b'), el('span', len)); b.onclick = () => watch(i); $('#parts').append(b); });
  function watch(i) { part = i; film.src = `video/part${i + 1}.mp4`; film.play().catch(() => {}); parts(); }
  function parts() { [...$('#parts').children].forEach((b, i) => { b.firstChild.textContent = PARTS[i][lang === 'ar' ? 2 : 1]; b.setAttribute('aria-pressed', i === part); }); }
  film.addEventListener('ended', () => { if (part < PARTS.length - 1) watch(part + 1); });
  film.addEventListener('play', () => { if (on) { on = false; key(); } });

  // ---------------------------------------------------------------- Arabic
  const AR = {
    skip: 'انتقل إلى المحتوى', nHow: 'كيف يعمل', nTut: 'الشرح', nLang: 'اللغات', nExport: 'التصدير', nFaq: 'أسئلة', nDet: 'كاشف الآيات', get: 'تحميل',
    h1: 'حوّل التلاوة إلى فيديو بالآيات والترجمة', sub: 'أضف الصوت، والبرنامج يتعرّف على الآيات ويضبط وقت كل كلمة ويضيف ترجمة منشورة.', dl: 'تحميل لويندوز', dlNote: 'مجاني. الإصدار 7.3، الحجم 16.1 ميغابايت.',
    howH: 'من ملف صوتي إلى فيديو جاهز', howP: 'هذه صور من البرنامج نفسه، والمثال هنا سورة الملك.',
    s1h: 'أضف التلاوة', s1p: 'ضع ملفًا صوتيًا أو فيديو أو أكثر. اختر المقاس والرواية والترجمة، ثم اضغط Create.',
    s2h: 'الآيات تُكتب وحدها', s2p: 'يستمع البرنامج للتلاوة، ويضع كل آية في وقتها على الخط الزمني مع ترجمتها. ولكل كلمة وقتها، فيمكن أن تضيء عند تلاوتها.',
    s3h: 'راجعها مرة واحدة وبسرعة', s3p: 'يشغّل Quick check كل آية وحدها. اضغط Enter إن كانت صحيحة، وإلا فغيّر بدايتها أو كلماتها أو اختر الآية الصحيحة.',
    s4h: 'اجعل التصميم لك', s4p: 'ضع صورتك أو فيديو خلف الآيات، وغيّر الألوان، وأضف شعارك. احفظ التصميم قالبًا ليبدأ منه الفيديو التالي.',
    tH: 'شاهد كل خطوة', tP: 'الشرح الكامل لصنع فيديو لسورة الملك، من الملف الصوتي إلى التصدير، في 8 دقائق.', tN: 'الفيديو صامت عمدًا، وتُسمع التلاوة في الجزء الأخير فقط، أثناء إضافة الترجمات.',
    lH: 'أكثر من 300 ترجمة منشورة', lP: 'كل ترجمة هي النص المنشور كما هو. البرنامج يختار فقط مكان تقسيمها بين مقطعين.',
    l1h: 'فيديو لكل لغة', l1p: 'أضف الفرنسية والأردية والتركية إلى المشروع نفسه، وشاهد كل نسخة، ثم صدّرها كلها.', l2h: 'لغتان في فيديو واحد', l2p: 'ضع الإنجليزية والإندونيسية تحت الآية نفسها، ولكل واحدة حجمها ولونها.', l3h: 'مظهر خاص لكل لغة', l3p: 'غيّر تصميم لغة واحدة، وتبقى اللغات الأخرى كما هي.',
    eH: 'ثلاثة فيديوهات بضغطة واحدة', eP: 'اختر مقاس يوتيوب والريلز والمربع معًا. يصدّرها البرنامج واحدًا بعد الآخر وأنت تعمل شيئًا آخر.', yt: 'يوتيوب', rl: 'ريلز وتيك توك', ps: 'منشورات',
    fA: '3:25 دقيقة من الفيديو في', fB: '11 ثانية', fN: 'قيس هذا الوقت في البرنامج لهذه الفيديوهات الثلاثة بجودة 1080p، على حاسوب محمول فيه بطاقة رسومات وبخلفية صورة ثابتة. الخلفية المتحركة أو الحاسوب الأبطأ يحتاجان وقتًا أطول.',
    rH: 'ثماني روايات، لكل واحدة نصّها', rP: 'اختر رواية القارئ فتتغيّر الآيات فورًا، بخطّها وترقيمها.',
    mH: 'التفاصيل محسوبة مسبقًا', b1h: 'لا شيء تحت الأزرار', b1p: 'دليل ليوتيوب وإنستغرام وتيك توك وسناب شات يبيّن المكان المغطّى. وزر Move inside ينقل النص إلى المكان الحر.', b2h: 'أسماء بخط عربي', b2p: 'أسماء السور كلها وأسماء 116 شيخًا مخطوطة. ومئات القرّاء الآخرين تُكتب أسماؤهم بخط واضح.',
    a1: 'تقسيم الآيات الطويلة بين الكلمات لا داخلها', a2: 'مستوى الصوت وبداية ونهاية ناعمة', a3: 'قصّ الصمت وإغلاق الفراغ', a4: 'صوت مطر أو غيره خلف التلاوة', a5: 'مقاطع قصيرة من الآيات التي تختارها', a6: 'أقنعة ودمج وانتقالات للصور', a7: 'فتح ملفات SRT وحفظها', a8: 'تصدير حتى 4K، ويمكن إيقافه وإكماله غدًا',
    dH: 'تثبيت في دقيقة', d1: 'حمّل ملف التثبيت وافتحه.', d2: 'إذا ظهرت رسالة أن ويندوز حمى جهازك، فاضغط More info ثم Run anyway. الملف بلا شهادة مدفوعة، لذلك لا يعرفه ويندوز بعد.', d3: 'اضغط Install. ستجد Salam Caption على سطح المكتب وفي قائمة ابدأ.', need: 'ويندوز 10 أو 11، مع Microsoft Edge أو Google Chrome.',
    qH: 'أسئلة', q1: 'هل هو مجاني فعلًا؟', r1: 'نعم. بلا حساب ولا فترة تجريبية ولا علامة مائية. البرنامج وبيانات القرآن فيه للاستخدام الشخصي غير التجاري.', q2: 'أين تُحفظ مشاريعي؟', r2: 'تبقى على حاسوبك في المستندات، في مجلد Salam Caption، وتُحفظ أثناء عملك. حذف البرنامج لا يحذفها.', q3: 'ماذا يُرسل عبر الإنترنت؟', r3: 'للتعرّف على الآيات تُرسل التلاوة إلى خدمة على Hugging Face. وتُحمَّل الترجمات وصفحات المصحف والتحديثات من الإنترنت. أما مشاريعك فلا تُرفع.',
    q4: 'هل يتعرّف على الآيات دائمًا بشكل صحيح؟', r4: 'غالبًا، لكن استمع قبل النشر. يمرّ معك Quick check على كل آية، ويمكنك تصحيح كل كلمة وكل وقت.', q5: 'كيف أحصل على الإصدارات الجديدة؟', r5: 'تخبرك الشاشة الأولى في البرنامج عند صدور إصدار جديد. اضغط Update now وتبقى مشاريعك كما هي.', q6: 'هل توجد نسخة لماك؟', r6: 'لا، ويندوز فقط حاليًا.',
    by: 'تم إنشاؤه من طرف', up: 'إلى الأعلى', credit: 'نص القرآن وأسماء السور والشيوخ والخطوط وقائمة الترجمات من Quran.com ومجمع الملك فهد وzonetecde/QuranCaption (رخصة CC BY-NC 4.0). التعرّف على الآيات من QUD-Technologies على Hugging Face. الترجمة الإنجليزية: Saheeh International. والترجمات الأخرى لناشريها.',
  };
  const EN = {}; for (const e of $$('[data-t]')) EN[e.dataset.t] = e.textContent;
  function speak(l) {
    lang = l; const d = document.documentElement; d.lang = l; d.dir = l === 'ar' ? 'rtl' : 'ltr';
    for (const e of $$('[data-t]')) e.textContent = (l === 'ar' ? AR : EN)[e.dataset.t] ?? EN[e.dataset.t];
    $('#lang').textContent = l === 'ar' ? 'English' : 'العربية'; $('#lang').lang = l === 'ar' ? 'en' : 'ar'; riw(); parts(); draw(); try { localStorage.setItem('lang', l); } catch { /* not kept */ }
  }
  $('#lang').onclick = () => speak(lang === 'ar' ? 'en' : 'ar');
  let first = null; try { first = localStorage.getItem('lang'); } catch { /* not kept */ }
  speak(first || (/^ar/i.test(navigator.language || '') ? 'ar' : 'en'));
}
