(function () {
  var C = window.CAU_HINH || {};
  var W = 428, H = 5544;
  var stage = document.getElementById('stage');
  var canvas = document.getElementById('canvas');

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
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('animate-fadeInMix'); io.unobserve(e.target); }
      });
    }, { threshold: 0.1 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('animate-fadeInMix'); });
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
  var MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  var HEART = '<svg viewBox="64 64 896 896" focusable="false" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M923 283.6a260.04 260.04 0 00-56.9-82.8 264.4 264.4 0 00-84-55.5A265.34 265.34 0 00679.7 125c-49.3 0-97.4 13.5-139.2 39-10 6.1-19.5 12.8-28.5 20.1-9-7.3-18.5-14-28.5-20.1-41.8-25.5-89.9-39-139.2-39-35.5 0-69.9 6.8-102.4 20.3-31.4 13-59.7 31.7-84 55.5a258.44 258.44 0 00-56.9 82.8c-13.9 32.3-21 66.6-21 101.9 0 33.3 6.8 68 20.3 103.3 11.3 29.5 27.5 60.1 48.2 91 32.8 48.9 77.9 99.9 133.9 151.6 92.8 85.7 184.7 144.9 188.6 147.3l23.7 15.2c10.5 6.7 24 6.7 34.5 0l23.7-15.2c3.9-2.5 95.7-61.6 188.6-147.3 56-51.7 101.1-102.7 133.9-151.6 20.7-30.9 37-61.5 48.2-91 13.5-35.3 20.3-70 20.3-103.3.1-35.3-7-69.6-20.9-101.9z"></path></svg>';
  (function buildCalendar() {
    var grid = document.getElementById('cal-grid'), title = document.getElementById('cal-title');
    if (!grid || !C.thoiGianCuoi) return;
    // Lịch tự lấy theo ngày cưới
    var p = C.thoiGianCuoi.split('T')[0].split('-'), y = +p[0], mo = +p[1] - 1, ngayCuoi = +p[2];
    title.textContent = MONTHS[mo] + ' ' + y;
    var offset = (new Date(y, mo, 1).getDay() + 6) % 7; // thứ Hai đứng đầu
    var days = new Date(y, mo + 1, 0).getDate();
    var cell = 'width:14.28%;height:40px;display:flex;align-items:center;justify-content:center;position:relative;color:#666;font-size:14px;font-family:Arial';
    var html = '';
    for (var i = 0; i < offset; i++) html += '<div style="width:14.28%;height:40px"></div>';
    for (var d = 1; d <= days; d++) {
      if (d === ngayCuoi) {
        html += '<div style="' + cell + '"><div style="position:absolute;width:32px;height:32px;display:flex;align-items:center;justify-content:center;z-index:0">' +
          '<span role="img" aria-label="heart" style="font-size:28px;color:#eadcbe;opacity:0.8" class="anticon anticon-heart">' + HEART + '</span></div>' +
          '<span style="z-index:1;color:white;font-weight:bold">' + d + '</span></div>';
      } else {
        html += '<div style="' + cell + '"><span style="z-index:1;color:#666;font-weight:normal">' + d + '</span></div>';
      }
    }
    grid.innerHTML = html;
  })();

  /* ---------- Nhạc nền ---------- */
  var audio = new Audio(C.nhacNen || '/static/nhac/nhac-nen.mp3');
  audio.loop = true;
  var musicBtn = document.getElementById('music-btn');
  var musicLabel = document.getElementById('music-label');
  function setMusicUI(on) {
    musicLabel.textContent = on ? 'SOUND ON' : 'SOUND OFF';
    musicBtn.classList.toggle('playing', on);
  }
  function play() { audio.play().then(function () { setMusicUI(true); }).catch(function () {}); }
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

  /* ---------- Album: xem ảnh lớn ---------- */
  var photos = Array.prototype.slice.call(document.querySelectorAll('.react-photo-album--image'));
  var lb = document.getElementById('lightbox'), lbImg = document.getElementById('lightbox-img'), cur = 0;
  function show(i) { cur = (i + photos.length) % photos.length; lbImg.src = photos[cur].getAttribute('src'); lb.classList.add('open'); }
  photos.forEach(function (p, i) { p.style.cursor = 'pointer'; p.addEventListener('click', function () { show(i); }); });
  document.getElementById('btn-xem-them').addEventListener('click', function () { show(0); });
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
