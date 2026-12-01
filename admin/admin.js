(function () {
  'use strict';
  var cfg, defaults, mauList = [], banks = [], rsvps = [], wishes = [], dirty = false;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------- Gọi API ---------- */
  function api(method, url, body, isForm) {
    var opt = { method: method, headers: {} };
    if (body && !isForm) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    if (isForm) opt.body = body;
    return fetch('/admin/api' + url, opt).then(function (r) {
      if (r.status === 401) { // hết phiên đăng nhập → về trang đăng nhập
        dirty = false;
        location.href = '/admin/login?next=' + encodeURIComponent('/admin/');
        throw new Error('Phiên đăng nhập đã hết');
      }
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.error || ('Lỗi ' + r.status));
        return j;
      });
    });
  }

  /* ---------- Thông báo ---------- */
  var toastT;
  function toast(msg, isErr) {
    var t = $('#toast'); t.textContent = msg; t.className = 'show' + (isErr ? ' error' : '');
    clearTimeout(toastT); toastT = setTimeout(function () { t.className = ''; }, 2800);
  }
  function setDirty(v) {
    dirty = v;
    $('#save').disabled = !v;
    var st = $('#status'); st.textContent = v ? 'Có thay đổi chưa lưu' : 'Đã lưu'; st.className = 'status' + (v ? ' dirty' : '');
  }
  window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  $('#logout-form').addEventListener('submit', function (e) {
    if (dirty && !confirm('Có thay đổi chưa lưu. Vẫn đăng xuất?')) { e.preventDefault(); return; }
    dirty = false;
  });

  /* ---------- Tabs ---------- */
  $('#tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-tab]'); if (!b) return;
    $$('#tabs button').forEach(function (x) { x.classList.toggle('active', x === b); });
    $$('.panel').forEach(function (p) { p.classList.toggle('active', p.getAttribute('data-panel') === b.getAttribute('data-tab')); });
    if (b.getAttribute('data-tab') === 'phanhoi' || b.getAttribute('data-tab') === 'khach') loadFeedback();
  });

  /* ---------- Mẫu đang dùng ---------- */
  // T(): thông tin + nội dung mặc định của mẫu; M(): nội dung đã sửa của mẫu (chữ, ảnh, chỉnh ảnh, link, nhạc)
  function T(id) { id = id || cfg.mauThiep; return mauList.filter(function (m) { return m.id === id; })[0]; }
  function M() { return cfg.mau[cfg.mauThiep]; }

  /* ---------- Mẫu thiệp ---------- */
  function renderTemplates() {
    $('#tpl-list').innerHTML = mauList.map(function (m) {
      var on = m.id === cfg.mauThiep;
      return '<div class="tpl' + (on ? ' on' : '') + '" data-id="' + esc(m.id) + '">' +
        '<div class="tpl-img" style="background-image:url(\'' + esc(m.anhXemTruoc) + '\')"></div>' +
        '<div class="tpl-body"><b>' + esc(m.ten) + '</b>' + (on ? ' <span class="tag yes">Đang dùng</span>' : '') +
        '<p>' + esc(m.moTa) + '</p><div class="btns">' +
        (on ? '' : '<button class="btn small primary" type="button" data-use>Dùng mẫu này</button>') +
        '<a class="btn small ghost" target="_blank" href="/?mau=' + encodeURIComponent(m.id) + '">Xem thử ↗</a></div></div></div>';
    }).join('');
    var t = T(); $('#tpl-current').textContent = t ? t.ten : '';
  }
  $('#tpl-list').addEventListener('click', function (e) {
    if (!e.target.hasAttribute('data-use')) return;
    var id = e.target.closest('.tpl').getAttribute('data-id');
    cfg.mauThiep = id;
    save('Đã đổi sang mẫu "' + T(id).ten + '". Chữ & ảnh của mỗi mẫu được lưu riêng.').catch(function () { });
  });

  /* ---------- Thông tin chung ---------- */
  function renderGeneral() {
    $('#og-select').innerHTML = T().images.map(function (i) { return '<option value="' + i.slot + '">' + esc(i.label) + '</option>'; }).join('');
    $('#og-select').value = M().anhChiaSe;
    $$('[data-bind]').forEach(function (el) { el.value = cfg[el.getAttribute('data-bind')] || ''; });
  }
  $$('[data-bind]').forEach(function (el) {
    el.addEventListener('input', function () { cfg[el.getAttribute('data-bind')] = el.value; setDirty(true); });
  });
  $('#og-select').addEventListener('change', function () { M().anhChiaSe = this.value; setDirty(true); });

  /* ---------- Ảnh ---------- */
  function renderImages() {
    var t = T(), m = M();
    $('#img-grid').innerHTML = t.images.map(function (i) {
      var edited = !!m.chinhAnh[i.slot], isSample = m.images[i.slot] === t.macDinh.images[i.slot];
      return '<div class="img-card" data-slot="' + i.slot + '">' +
        '<div class="thumb" title="Bấm để chỉnh / cắt ảnh" style="aspect-ratio:' + (i.tiLe || 0.8) + ';background-image:url(\'' + esc(m.images[i.slot]) + '\')">' +
        (edited ? '<span class="badge">Đã chỉnh</span>' : '') + '</div>' +
        '<div class="meta"><b>' + esc(i.label) + '</b><div class="btns">' +
        '<label class="btn small">Đổi ảnh<input type="file" accept="image/*" hidden></label>' +
        '<button class="btn small" type="button" data-edit>Chỉnh / cắt</button>' +
        (isSample ? '' : '<button class="btn small ghost" type="button" data-reset>Ảnh mẫu</button>') +
        '</div></div></div>';
    }).join('');
    $('#music-preview').src = m.nhacNen;
  }
  function slotInfo(slot) { return T().images.filter(function (i) { return i.slot === slot; })[0]; }
  /** Mở trình chỉnh ảnh. file: ảnh mới chọn (nếu có); nếu không thì chỉnh lại từ ảnh gốc đã lưu. */
  function editImage(slot, file) {
    var m = M(), info = slotInfo(slot), old = m.chinhAnh[slot];
    var gocUrl = file ? null : (old ? old.goc : m.images[slot]);
    var src = file ? URL.createObjectURL(file) : gocUrl;
    return ImageEditor.open({ src: src, tiLe: info.tiLe, label: info.label, state: file ? null : old }).then(function (r) {
      if (file) URL.revokeObjectURL(src);
      if (!r) return;
      var card = $('.img-card[data-slot="' + slot + '"] .thumb'); if (card) card.classList.add('loading');
      toast('Đang tải ảnh lên…');
      // Ảnh mới: lưu cả ảnh gốc để sau này chỉnh lại không bị giảm chất lượng
      var goc = file ? prepareOriginal(file).then(function (b) { return upload(b, 'goc' + extOf(b)); }) : Promise.resolve(gocUrl);
      return goc.then(function (g) {
        return upload(r.blob, 'anh.jpg').then(function (url) {
          m.images[slot] = url;
          m.chinhAnh[slot] = Object.assign({ goc: g }, r.state);
          return save('Đã cập nhật ảnh (' + r.width + '×' + r.height + ' px)');
        });
      });
    }).catch(function (err) { toast(err.message, true); renderImages(); });
  }
  $('#img-grid').addEventListener('change', function (e) {
    var card = e.target.closest('.img-card'); var file = e.target.files[0]; if (!card || !file) return;
    e.target.value = '';
    editImage(card.getAttribute('data-slot'), file);
  });
  $('#img-grid').addEventListener('click', function (e) {
    var card = e.target.closest('.img-card'); if (!card) return;
    var slot = card.getAttribute('data-slot');
    if (e.target.hasAttribute('data-edit') || e.target.closest('.thumb')) { editImage(slot); return; }
    if (e.target.hasAttribute('data-reset')) {
      M().images[slot] = T().macDinh.images[slot]; delete M().chinhAnh[slot];
      save('Đã khôi phục ảnh mẫu').catch(function () { });
    }
  });
  $('#music-file').addEventListener('change', function (e) {
    var f = e.target.files[0]; if (!f) return;
    toast('Đang tải nhạc lên…');
    upload(f).then(function (url) { M().nhacNen = url; return save('Đã cập nhật nhạc nền'); })
      .catch(function (err) { toast(err.message, true); });
    e.target.value = '';
  });
  $('#music-reset').addEventListener('click', function () { M().nhacNen = T().macDinh.nhacNen; save('Đã dùng lại nhạc mẫu').catch(function () { }); });

  function extOf(b) { return b.type === 'image/png' ? '.png' : b.type === 'image/webp' ? '.webp' : '.jpg'; }
  /** Ảnh gốc giữ nguyên file (không nén lại); chỉ nén khi quá lớn (>20MB) hoặc định dạng lạ. */
  function prepareOriginal(file) {
    if (/^image\/(jpeg|png|webp)$/.test(file.type) && file.size <= 20e6) return Promise.resolve(file);
    return resize(file, 4096, 'image/jpeg', 0.95);
  }
  /** Thu nhỏ ảnh trong trình duyệt (dùng cho ảnh QR và ảnh gốc quá lớn). */
  function resize(file, max, type, quality) {
    return new Promise(function (resolve, reject) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        URL.revokeObjectURL(url);
        var scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        if (scale === 1 && file.size < 1.5e6 && /^image\/(jpeg|png|webp)$/.test(file.type)) return resolve(file);
        var c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
        var ctx = c.getContext('2d');
        if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(function (b) { resolve(b || file); }, type, quality || 0.9);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Không đọc được ảnh này. Hãy chọn ảnh JPG, PNG hoặc WebP.')); };
      img.src = url;
    });
  }
  function upload(blob, name) {
    var fd = new FormData(); fd.append('file', blob, name || blob.name || 'file');
    return api('POST', '/upload', fd, true).then(function (j) { return j.url; });
  }
  function uploadImage(file, max, type) {
    return resize(file, max, type).then(function (b) { return upload(b, type === 'image/png' ? 'anh.png' : 'anh.jpg'); });
  }

  /* ---------- Nội dung chữ & link ---------- */
  function renderTexts() {
    var t = T(), m = M(), def = t.macDinh.texts, groups = [];
    t.texts.forEach(function (f) {
      var g = groups.filter(function (x) { return x.name === f.group; })[0];
      if (!g) { g = { name: f.group, items: [] }; groups.push(g); }
      g.items.push(f);
    });
    $('#text-groups').innerHTML = groups.map(function (g) {
      return '<div class="group"><h3>' + esc(g.name) + '</h3>' + g.items.map(function (f) {
        var v = m.texts[f.key] || '';
        var rows = Math.max(1, Math.min(8, v.split('\n').length + (v.length > 60 ? Math.floor(v.length / 60) : 0)));
        return '<div class="text-field' + (v !== def[f.key] ? ' changed' : '') + '" data-key="' + f.key + '">' +
          '<div class="head"><span>' + esc(f.label) + '</span><button type="button" data-reset title="' + esc(def[f.key]) + '">Chữ mẫu</button></div>' +
          '<textarea rows="' + rows + '">' + esc(v) + '</textarea></div>';
      }).join('') + '</div>';
    }).join('');
    $('#link-box').style.display = t.links.length ? '' : 'none';
    $('#link-list').innerHTML = t.links.map(function (l) {
      return '<label class="field"><span>' + esc(l.label) + '</span><input data-link="' + l.key + '" value="' + esc(m.links[l.key]) + '" placeholder="https://maps.app.goo.gl/..."></label>';
    }).join('');
  }
  $('#text-groups').addEventListener('input', function (e) {
    var box = e.target.closest('.text-field'); if (!box) return;
    var k = box.getAttribute('data-key');
    M().texts[k] = e.target.value;
    box.classList.toggle('changed', e.target.value !== T().macDinh.texts[k]);
    setDirty(true);
  });
  $('#text-groups').addEventListener('click', function (e) {
    if (!e.target.hasAttribute('data-reset')) return;
    var box = e.target.closest('.text-field'), k = box.getAttribute('data-key'), d = T().macDinh.texts[k];
    M().texts[k] = d; box.querySelector('textarea').value = d;
    box.classList.remove('changed'); setDirty(true);
  });
  $('#link-list').addEventListener('input', function (e) {
    var k = e.target.getAttribute('data-link'); if (!k) return;
    M().links[k] = e.target.value.trim(); setDirty(true);
  });

  /* ---------- Hộp quà ---------- */
  // Nhận ra ngân hàng từ tên nhập vào (giống server): tên ngắn, mã viết tắt hoặc tên đầy đủ
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function findBank(name) {
    var n = norm(name); if (!n) return null;
    return banks.filter(function (b) { return norm(b.ten) === n || norm(b.code) === n || norm(b.tenDay) === n; })[0] || null;
  }
  function qrState(g) {
    if (g.qr) return { src: g.qr, msg: 'Đang dùng ảnh QR bạn tải lên.' };
    var acc = String(g.soTaiKhoan || '').replace(/[\s.\-]/g, '');
    if (!findBank(g.nganHang)) return { msg: g.nganHang ? 'Không nhận ra ngân hàng — hãy chọn tên trong danh sách gợi ý, hoặc tải ảnh QR riêng.' : 'Chọn ngân hàng và nhập số tài khoản để tự tạo mã QR.' };
    if (!/^[0-9A-Za-z]{4,19}$/.test(acc)) return { msg: 'Nhập số tài khoản để tự tạo mã QR.' };
    return {
      auto: true, msg: '✓ Mã VietQR tự tạo — quét được bằng mọi app ngân hàng.',
      src: ('/admin/api/qr.png?nh=' + encodeURIComponent(g.nganHang) + '&stk=' + encodeURIComponent(acc) + '&nd=' + encodeURIComponent(g.noiDung || '')).replace(/'/g, '%27')
    };
  }
  function qrHtml(g) {
    var st = qrState(g);
    return '<div class="box' + (st.src ? ' has' : '') + '" style="' + (st.src ? 'background-image:url(\'' + esc(st.src) + '\')' : '') + '">' + (st.src ? '' : 'Chưa có QR') + '</div>' +
      '<p class="qr-msg' + (st.auto ? ' ok' : '') + '">' + esc(st.msg) + '</p>' +
      '<label class="btn small ghost">' + (g.qr ? 'Đổi ảnh QR' : 'Tải ảnh QR riêng') + '<input type="file" accept="image/*" hidden></label>' +
      (g.qr ? ' <button class="btn small ghost" type="button" data-qr-remove>Dùng QR tự tạo</button>' : '');
  }
  function renderGifts() {
    $('#bank-list').innerHTML = banks.map(function (b) { return '<option value="' + esc(b.ten) + '">' + esc(b.tenDay) + '</option>'; }).join('');
    $('#gift-list').innerHTML = cfg.hopQua.map(function (g, i) {
      var f = function (k, label, extra) { return '<label class="field f-' + k + '"><span>' + label + '</span><input data-k="' + k + '" value="' + esc(g[k]) + '"' + (extra || '') + '></label>'; };
      return '<div class="gift" data-i="' + i + '">' +
        f('tieuDe', 'Tiêu đề') + f('nganHang', 'Ngân hàng', ' list="bank-list" placeholder="Gõ để chọn, ví dụ: Vietcombank" autocomplete="off"') +
        f('soTaiKhoan', 'Số tài khoản', ' inputmode="numeric"') + f('chuTaiKhoan', 'Chủ tài khoản') +
        f('noiDung', 'Nội dung chuyển khoản (không bắt buộc, tự bỏ dấu, tối đa 25 ký tự)', ' maxlength="40" placeholder="Mung cuoi Minh Ngoc"') +
        '<div class="qr">' + qrHtml(g) + '</div>' +
        '<button class="btn small danger remove" type="button" data-remove>Xoá tài khoản này</button></div>';
    }).join('') || '<p class="empty">Chưa có tài khoản nào.</p>';
    $('#gift-add').style.display = cfg.hopQua.length >= 4 ? 'none' : '';
  }
  var qrTimer;
  $('#gift-list').addEventListener('input', function (e) {
    var box = e.target.closest('.gift'); if (!box || !e.target.dataset.k) return;
    var g = cfg.hopQua[+box.dataset.i];
    g[e.target.dataset.k] = e.target.value; setDirty(true);
    clearTimeout(qrTimer);
    qrTimer = setTimeout(function () { $('.qr', box).innerHTML = qrHtml(g); }, 350);
  });
  $('#gift-list').addEventListener('click', function (e) {
    var box = e.target.closest('.gift'); if (!box) return;
    var i = +box.dataset.i;
    if (e.target.hasAttribute('data-remove')) { cfg.hopQua.splice(i, 1); renderGifts(); setDirty(true); }
    if (e.target.hasAttribute('data-qr-remove')) { cfg.hopQua[i].qr = ''; renderGifts(); setDirty(true); }
  });
  $('#gift-list').addEventListener('change', function (e) {
    var box = e.target.closest('.gift'); var file = e.target.files && e.target.files[0]; if (!box || !file) return;
    toast('Đang tải QR lên…');
    uploadImage(file, 800, 'image/png').then(function (url) { cfg.hopQua[+box.dataset.i].qr = url; return save('Đã cập nhật QR'); })
      .catch(function (err) { toast(err.message, true); });
  });
  $('#gift-add').addEventListener('click', function () {
    cfg.hopQua.push({ tieuDe: 'Mừng cưới', nganHang: '', soTaiKhoan: '', chuTaiKhoan: '', noiDung: '', qr: '' }); renderGifts(); setDirty(true);
  });

  /* ---------- Khách mời ---------- */
  $('#base-url').value = location.origin;
  $('#base-url').addEventListener('input', renderGuests);
  function linkOf(g) { return g.slug ? $('#base-url').value.replace(/\/+$/, '') + '/m/' + g.slug : ''; }
  function renderGuestInput() { $('#guest-input').value = cfg.khachMoi.map(function (g) { return g.ten; }).join('\n'); }
  $('#guest-input').addEventListener('input', function () {
    var old = cfg.khachMoi;
    cfg.khachMoi = this.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean).map(function (ten) {
      var same = old.filter(function (g) { return g.ten === ten; })[0];
      return { ten: ten, slug: same ? same.slug : '' };
    });
    setDirty(true); renderGuests();
  });
  function renderGuests() {
    var responded = {};
    rsvps.forEach(function (r) { if (r.khach) responded[r.khach] = r.thamDu; });
    $('#guest-table tbody').innerHTML = cfg.khachMoi.map(function (g) {
      var l = linkOf(g), st = responded[g.ten];
      return '<tr><td>' + esc(g.ten) + '</td><td class="link">' + (l ? esc(l) : '<em>Lưu để tạo link</em>') + '</td>' +
        '<td>' + (st ? '<span class="tag ' + (st === 'co' ? 'yes' : 'no') + '">' + (st === 'co' ? 'Tham dự' : 'Không') + '</span>' : '') + '</td>' +
        '<td>' + (l ? '<button class="btn small" type="button" data-copy="' + esc(l) + '">Sao chép</button> <a class="btn small ghost" target="_blank" href="' + esc(l) + '">Mở</a>' : '') + '</td></tr>';
    }).join('') || '<tr><td colspan="4" class="empty">Chưa có khách nào.</td></tr>';
  }
  document.addEventListener('click', function (e) {
    var c = e.target.getAttribute && e.target.getAttribute('data-copy'); if (!c) return;
    copy(c).then(function () { toast('Đã sao chép link'); });
  });
  $('#copy-all').addEventListener('click', function () {
    var lines = cfg.khachMoi.filter(function (g) { return g.slug; }).map(function (g) { return g.ten + ': ' + linkOf(g); });
    if (!lines.length) return toast('Chưa có link nào — hãy nhập tên khách và lưu', true);
    copy(lines.join('\n')).then(function () { toast('Đã sao chép ' + lines.length + ' link'); });
  });
  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    var t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
    document.execCommand('copy'); t.remove(); return Promise.resolve();
  }

  /* ---------- Phản hồi ---------- */
  function fmt(iso) { var d = new Date(iso); return d.toLocaleDateString('vi-VN') + ' ' + d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }); }
  function loadFeedback() {
    return Promise.all([api('GET', '/rsvp'), api('GET', '/wishes')]).then(function (r) {
      rsvps = r[0]; wishes = r[1]; renderFeedback(); renderGuests();
    }).catch(function (err) { toast(err.message, true); });
  }
  function renderFeedback() {
    var yes = rsvps.filter(function (r) { return r.thamDu === 'co'; }).length;
    $('#rsvp-stats').innerHTML = '<div class="stat">Tham dự<b>' + yes + '</b></div><div class="stat">Không tham dự<b>' + (rsvps.length - yes) + '</b></div>' +
      '<div class="stat">Lời chúc<b>' + wishes.length + '</b></div>';
    $('#rsvp-table tbody').innerHTML = rsvps.slice().reverse().map(function (r) {
      return '<tr><td>' + fmt(r.luc) + '</td><td>' + esc(r.ten) + '</td><td><span class="tag ' + (r.thamDu === 'co' ? 'yes">Có' : 'no">Không') + '</span></td>' +
        '<td>' + esc(r.khach || '') + '</td><td><button class="btn small ghost" type="button" data-del-rsvp="' + r.id + '">Xoá</button></td></tr>';
    }).join('') || '<tr><td colspan="5" class="empty">Chưa có ai xác nhận.</td></tr>';
    $('#wish-list').innerHTML = wishes.slice().reverse().map(function (w) {
      return '<div class="wish"><div class="who"><span><b>' + esc(w.ten) + '</b>' + (w.khach && w.khach !== w.ten ? ' · link của ' + esc(w.khach) : '') + '</span>' +
        '<span>' + fmt(w.luc) + ' · <a href="#" data-del-wish="' + w.id + '">Xoá</a></span></div><p>' + esc(w.loiChuc) + '</p></div>';
    }).join('') || '<p class="empty">Chưa có lời chúc nào.</p>';
  }
  $('#reload-feedback').addEventListener('click', loadFeedback);
  document.addEventListener('click', function (e) {
    var r = e.target.getAttribute && e.target.getAttribute('data-del-rsvp');
    var w = e.target.getAttribute && e.target.getAttribute('data-del-wish');
    if (!r && !w) return;
    e.preventDefault();
    if (!confirm('Xoá mục này?')) return;
    api('DELETE', r ? '/rsvp/' + r : '/wishes/' + w).then(loadFeedback);
  });

  /* ---------- Lưu ---------- */
  function renderAll() { renderTemplates(); renderGeneral(); renderImages(); renderTexts(); renderGifts(); renderGuestInput(); renderGuests(); }
  function save(msg) {
    $('#save').disabled = true;
    return api('PUT', '/config', cfg).then(function (j) {
      cfg = j.config; renderAll(); setDirty(false); toast(msg || 'Đã lưu');
      $('#preview').src = '/?t=' + Date.now();
    }).catch(function (err) { $('#save').disabled = false; toast(err.message, true); throw err; });
  }
  $('#save').addEventListener('click', function () { save().catch(function () { }); });
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); if (dirty) save().catch(function () { }); }
  });
  $('#reset').addEventListener('click', function () {
    if (!confirm('Khôi phục chữ, ảnh, nhạc của mẫu đang dùng cùng thông tin chung và hộp quà về bản mẫu?\n(Danh sách khách và nội dung các mẫu khác giữ nguyên)')) return;
    api('POST', '/reset').then(function (j) { cfg = j.config; renderAll(); setDirty(false); toast('Đã khôi phục mẫu'); $('#preview').src = '/?t=' + Date.now(); });
  });

  /* ---------- Khởi động ---------- */
  api('GET', '/config').then(function (j) {
    cfg = j.config; defaults = j.defaults; mauList = j.mau || []; banks = j.banks || [];
    renderAll(); setDirty(false); loadFeedback();
    (j.warnings || []).forEach(function (w) {
      var b = document.createElement('div'); b.className = 'warn-banner'; b.textContent = '⚠ ' + w;
      document.querySelector('.layout').before(b);
    });
  }).catch(function (err) { toast(err.message, true); });
})();
