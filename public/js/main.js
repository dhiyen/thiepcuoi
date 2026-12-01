(function () {
  var C = window.CAU_HINH || {};
  var stage = document.getElementById('stage');
  var canvas = document.getElementById('canvas');
  // Kích thước khung lấy từ mẫu đang dùng (mỗi mẫu cao khác nhau)
  var W = parseFloat(canvas.style.width) || 428, H = parseFloat(canvas.style.height) || 6100;

  /* ---------- Co giãn khung thiệp theo màn hình ---------- */
  function fit() {
    var s = Math.min(document.documentElement.clientWidth, W) / W;
    canvas.style.transform = 'scale(' + s + ')';
    stage.style.width = W * s + 'px';
    stage.style.height = H * s + 'px';
  }
  fit();
  window.addEventListener('resize', fit);

  /* ---------- Hiệu ứng hiện dần khi cuộn tới ---------- */
  // Mỗi khối ghi tên hiệu ứng của mẫu trong data-anim (vd animate-fadeInMix, animate-slideUp, animate-albumJump)
  function reveal(el) {
    var anim = el.getAttribute('data-anim') || 'animate-fadeInMix';
    el.classList.add(anim, 'shown');
    // Our Album: các ảnh nhảy vào lần lượt khi cuộn tới
    if (anim === 'animate-albumJump') {
      var photos = el.querySelectorAll('.react-photo-album--photo');
      photos.forEach(function (p, i) {
        p.style.opacity = '0';
        p.style.animation = 'none';
        setTimeout(function () {
          p.style.opacity = '';
          p.classList.add('animate-albumJump');
        }, 80 * i);
      });
    }
  }
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { reveal(e.target); io.unobserve(e.target); }
      });
    }, { threshold: 0.1 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(reveal);
  }
  function typeWrite(el) {
    var target = el.querySelector('span') || el.querySelector('div[style*="font-size"]');
    if (!target || target.dataset.typed) return;
    target.dataset.typed = '1';
    var speed = parseInt(el.getAttribute('data-speed'), 10) || 55; // tốc độ viết (ms/chữ)
    var delay = parseInt(el.getAttribute('data-delay'), 10) || 0;  // độ trễ bắt đầu (ms)
    var text = target.textContent.trim().normalize('NFC');
    target.innerHTML = '';
    var chars = [];
    Array.from(text).forEach(function (ch) {
      if (ch === '\n') {
        target.appendChild(document.createElement('br'));
      } else {
        var s = document.createElement('span');
        s.className = 'tw-char';
        s.textContent = ch;
        target.appendChild(s);
        chars.push(s);
      }
    });
    el.classList.add('shown');
    chars.forEach(function (s, idx) {
      setTimeout(function () { s.classList.add('on'); }, delay + idx * speed);
    });
  }

  function reveal(el) {
    if (el.getAttribute('data-anim') === 'animate-write') {
      typeWrite(el);
      return;
    }
    el.classList.add(el.getAttribute('data-anim') || 'animate-fadeInMix', 'shown');
  }

  /* ---------- Đồng hồ đếm ngược ---------- */
  // Giờ cưới tính theo giờ Việt Nam (UTC+7), khách ở múi giờ khác vẫn đếm đúng
  var target = new Date((C.thoiGianCuoi || '2027-12-19T11:00') + ':00+07:00').getTime();
  var cells = {};
  document.querySelectorAll('[data-cd]').forEach(function (el) { cells[el.getAttribute('data-cd')] = el; });
  function tick() {
    var diff = Math.max(0, target - Date.now());
    var d = Math.floor(diff / 864e5), h = Math.floor(diff / 36e5) % 24,
      m = Math.floor(diff / 6e4) % 60, s = Math.floor(diff / 1e3) % 60;
    if (cells.d) cells.d.textContent = d;
    if (cells.h) cells.h.textContent = h;
    if (cells.m) cells.m.textContent = m;
    if (cells.s) cells.s.textContent = s;
  }
  tick(); setInterval(tick, 1000);

  /* ---------- Lịch tháng ---------- */
  // Lịch tự dựng theo ngày cưới, dùng lại đúng kiểu ô ngày của mẫu (ô thường, ô trái tim, ô trống)
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  (function buildCalendar() {
    var grid = document.getElementById('cal-grid'), title = document.getElementById('cal-title');
    if (!grid || !C.thoiGianCuoi) return;
    var p = C.thoiGianCuoi.split('T')[0].split('-'), y = +p[0], mo = +p[1] - 1, ngayCuoi = +p[2];
    if (title) title.textContent = MONTHS[mo] + ' ' + y;
    var cells = Array.prototype.slice.call(grid.children);
    var hasMark = function (c) { return !!c.querySelector('svg, .anticon'); };
    var normal = cells.filter(function (c) { return c.textContent.trim() && !hasMark(c); })[0];
    var heart = cells.filter(function (c) { return c.textContent.trim() && hasMark(c); })[0] || normal;
    var blank = cells.filter(function (c) { return !c.textContent.trim(); })[0];
    if (!normal) return;
    if (!blank) { blank = document.createElement('div'); blank.style.cssText = 'width:14.28%;height:40px'; }
    function dayCell(tpl, d) {
      var x = tpl.cloneNode(true);
      var num = Array.prototype.slice.call(x.querySelectorAll('span, div')).filter(function (s) {
        return /^\d+$/.test(s.textContent.trim()) && !s.querySelector('span, div');
      }).pop();
      if (num) num.textContent = d;
      return x;
    }
    var frag = document.createDocumentFragment();
    var offset = (new Date(y, mo, 1).getDay() + 6) % 7; // thứ Hai đứng đầu
    var days = new Date(y, mo + 1, 0).getDate();
    for (var i = 0; i < offset; i++) frag.appendChild(blank.cloneNode(true));
    for (var d = 1; d <= days; d++) frag.appendChild(dayCell(d === ngayCuoi ? heart : normal, d));
    grid.innerHTML = '';
    grid.appendChild(frag);
  })();

  /* ---------- Trình chiếu ảnh (tự chạy, vuốt được) ---------- */
  document.querySelectorAll('[data-slider]').forEach(function (sl) {
    var viewport = sl.querySelector('.tc-viewport'), track = sl.querySelector('.tc-track'), dots = sl.querySelector('.tc-dots');
    var slides = Array.prototype.slice.call(track.children), n = slides.length, cur = 0, timer;
    if (!n) return;
    dots.innerHTML = slides.map(function (_, k) { return '<button type="button" aria-label="Ảnh ' + (k + 1) + '"></button>'; }).join('');
    var dotEls = Array.prototype.slice.call(dots.children);
    function go(k) {
      cur = (k + n) % n;
      var w = slides[0].offsetWidth, gap = slides.length > 1 ? slides[1].offsetLeft - slides[0].offsetLeft - w : 0;
      track.style.transform = 'translateX(' + ((viewport.clientWidth - w) / 2 - cur * (w + gap)) + 'px)';
      dotEls.forEach(function (b, j) { b.classList.toggle('on', j === cur); });
    }
    function auto() { clearInterval(timer); timer = setInterval(function () { go(cur + 1); }, 3500); }
    dots.addEventListener('click', function (e) { var k = dotEls.indexOf(e.target); if (k >= 0) { go(k); auto(); } });
    var x0 = null, moved = false;
    viewport.addEventListener('pointerdown', function (e) { x0 = e.clientX; moved = false; });
    viewport.addEventListener('pointermove', function (e) { if (x0 !== null && Math.abs(e.clientX - x0) > 8) moved = true; });
    viewport.addEventListener('pointerup', function (e) {
      if (x0 === null) return;
      var dx = e.clientX - x0; x0 = null;
      if (Math.abs(dx) > 30) { go(cur + (dx < 0 ? 1 : -1)); auto(); }
    });
    viewport.addEventListener('pointercancel', function () { x0 = null; });
    slides.forEach(function (s, k) {
      s.addEventListener('click', function () {
        if (moved) return;
        if (k !== cur) { go(k); auto(); return; } // bấm ảnh bên cạnh: chuyển tới ảnh đó
        openLightbox(slides.map(function (x) { return x.querySelector('img').getAttribute('src'); }), k);
      });
    });
    go(0); auto();
    window.addEventListener('resize', function () { go(cur); });
  });

  /* ---------- Nhạc nền ---------- */
  var audio = new Audio(C.nhacNen || '/static/nhac/nhac-nen.mp3');
  audio.loop = true;
  var musicBtn = document.getElementById('music-btn');
  var musicLabel = document.getElementById('music-label');
  function setMusicUI(on) {
    musicLabel.textContent = on ? 'SOUND ON' : 'SOUND OFF';
    musicBtn.classList.toggle('playing', on);
  }
  function play() { audio.play().then(function () { setMusicUI(true); }).catch(function () { }); }
  musicBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    if (audio.paused) play(); else { audio.pause(); setMusicUI(false); }
  });
  // Trình duyệt chặn tự phát nhạc — phát ở lần chạm/nhấp đầu tiên
  function firstTouch(e) {
    ['click', 'touchstart', 'keydown'].forEach(function (ev) { document.removeEventListener(ev, firstTouch); });
    if (musicBtn.contains(e.target)) return; // để nút nhạc tự xử lý
    if (audio.paused) play();
  }
  ['click', 'touchstart', 'keydown'].forEach(function (ev) { document.addEventListener(ev, firstTouch); });
  play();

  /* ---------- Nút "Xác nhận tham dự" nổi ---------- */
  document.getElementById('rsvp-jump').addEventListener('click', function () {
    var el = document.getElementById('rsvp-name').closest('.widget-wrapper');
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 40, behavior: 'smooth' });
  });

  /* ---------- Form R.S.V.P ---------- */
  var radios = document.querySelectorAll('.ant-radio-input');
  radios.forEach(function (r) {
    r.addEventListener('change', function () {
      radios.forEach(function (x) {
        var wrap = x.closest('.ant-radio-wrapper'), dot = x.closest('.ant-radio');
        wrap.classList.toggle('ant-radio-wrapper-checked', x.checked);
        dot.classList.toggle('ant-radio-checked', x.checked);
      });
    });
  });
  var submit = document.getElementById('rsvp-submit');
  submit.addEventListener('click', function () {
    var name = document.getElementById('rsvp-name').value.trim();
    var chosen = document.querySelector('.ant-radio-input:checked');
    if (!name) { toast('Vui lòng nhập tên của bạn'); return; }
    if (!chosen) { toast('Vui lòng chọn bạn có tham dự không'); return; }
    submit.disabled = true;
    postJson('/api/rsvp', { ten: name, thamDu: chosen.value === '1' ? 'co' : 'khong', khach: C.khach || '' })
      .then(function () {
        toast(chosen.value === '1' ? 'Cảm ơn ' + name + '! Hẹn gặp bạn tại lễ cưới 💕' : 'Cảm ơn ' + name + ' đã phản hồi 💕');
      })
      .catch(function (err) { submit.disabled = false; toast(err.message); });
  });
  if (C.khach) document.getElementById('rsvp-name').value = C.khach;

  function postJson(url, body) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) throw new Error(j.error || 'Gửi không thành công, vui lòng thử lại');
          return j;
        });
      }, function () { throw new Error('Mất kết nối, vui lòng thử lại'); });
  }

  /* ---------- Lời mời có tên khách: thu nhỏ chữ cho vừa 1 dòng ---------- */
  (function fitGuestLine() {
    var el = document.getElementById('loi-moi');
    if (!el || !C.khach) return;
    el.style.whiteSpace = 'nowrap';
    var size = parseFloat(getComputedStyle(el).fontSize);
    while (el.scrollWidth > el.clientWidth && size > 9) { size -= 0.5; el.style.fontSize = size + 'px'; }
    if (el.scrollWidth > el.clientWidth) el.style.whiteSpace = 'pre-wrap';
  })();

  /* ---------- Gửi lời chúc ---------- */
  var wishModal = document.getElementById('wish-modal');
  document.getElementById('wish-btn').addEventListener('click', function () {
    if (C.khach && !document.getElementById('wish-name').value) document.getElementById('wish-name').value = C.khach;
    wishModal.classList.add('open');
  });
  wishModal.addEventListener('click', function (e) {
    if (e.target === wishModal || e.target.classList.contains('modal-close')) wishModal.classList.remove('open');
  });
  document.getElementById('wish-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = this.querySelector('.primary');
    btn.disabled = true;
    postJson('/api/wishes', {
      ten: document.getElementById('wish-name').value.trim(),
      loiChuc: document.getElementById('wish-text').value.trim(),
      khach: C.khach || '',
    }).then(function () {
      document.getElementById('wish-text').value = '';
      wishModal.classList.remove('open');
      toast('Cảm ơn lời chúc của bạn 💕');
    }).catch(function (err) { toast(err.message); }).then(function () { btn.disabled = false; });
  });

  /* ---------- Xem ảnh lớn (album, trình chiếu) ---------- */
  var lb = document.getElementById('lightbox'), lbImg = document.getElementById('lightbox-img'), lbList = [], cur = 0;
  function show(i) { cur = (i + lbList.length) % lbList.length; lbImg.src = lbList[cur]; }
  function openLightbox(list, i) { lbList = list; show(i); lb.classList.add('open'); }
  var photos = Array.prototype.slice.call(document.querySelectorAll('.react-photo-album--image'));
  var albumSrc = function () { return photos.map(function (p) { return p.getAttribute('src'); }); };
  photos.forEach(function (p, i) { p.style.cursor = 'pointer'; p.addEventListener('click', function () { openLightbox(albumSrc(), i); }); });
  var more = document.getElementById('btn-xem-them');
  if (more && photos.length) more.addEventListener('click', function () { openLightbox(albumSrc(), 0); });
  document.getElementById('lb-prev').addEventListener('click', function (e) { e.stopPropagation(); show(cur - 1); });
  document.getElementById('lb-next').addEventListener('click', function (e) { e.stopPropagation(); show(cur + 1); });
  lb.addEventListener('click', function () { lb.classList.remove('open'); });
  lbImg.addEventListener('click', function (e) { e.stopPropagation(); });
  document.addEventListener('keydown', function (e) {
    if (!lb.classList.contains('open')) return;
    if (e.key === 'Escape') lb.classList.remove('open');
    if (e.key === 'ArrowLeft') show(cur - 1);
    if (e.key === 'ArrowRight') show(cur + 1);
  });

  /* ---------- Hộp yêu thương ---------- */
  var gift = document.getElementById('gift-modal');
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  document.getElementById('gift-list').innerHTML = (C.hopQua || []).map(function (g) {
    return '<div class="gift-item"><h4>' + esc(g.tieuDe) + '</h4>' +
      (g.qr ? '<img src="' + esc(g.qr) + '" alt="Mã QR chuyển khoản" onerror="this.nextSibling.remove();this.remove()">' +
        '<a class="qr-save" href="' + esc(g.qr) + '" download="QR-mung-cuoi.png">Lưu ảnh QR</a>' : '') +
      '<p>' + esc(g.nganHang) + '</p><p class="stk">' + esc(g.soTaiKhoan) + '</p><p>' + esc(g.chuTaiKhoan) + '</p>' +
      (g.soTaiKhoan ? '<button type="button" data-copy="' + esc(g.soTaiKhoan) + '">Sao chép số tài khoản</button>' : '') + '</div>';
  }).join('');
  gift.addEventListener('click', function (e) {
    var copy = e.target.getAttribute && e.target.getAttribute('data-copy');
    if (copy) { navigator.clipboard && navigator.clipboard.writeText(copy); toast('Đã sao chép ' + copy); return; }
    if (e.target === gift || e.target.classList.contains('modal-close')) gift.classList.remove('open');
  });
  ['img-hop-qua', 'btn-hop-qua'].forEach(function (id) {
    document.getElementById(id).addEventListener('click', function () { gift.classList.add('open'); });
  });

  /* ---------- Thông báo nhỏ ---------- */
  var toastEl = document.getElementById('toast'), toastT;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('show'); }, 2600);
  }
})();
