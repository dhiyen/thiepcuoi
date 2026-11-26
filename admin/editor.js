/*
 * Trình chỉnh ảnh kiểu TikTok/Facebook: khung cố định theo ô ảnh của thiệp, kéo để chọn vùng,
 * phóng to (thanh trượt, lăn chuột, chụm 2 ngón), xoay 90°, chỉnh thẳng, lật, bộ lọc, chỉnh màu.
 *
 * Không làm giảm chất lượng:
 *  - Luôn cắt từ ẢNH GỐC (không cắt chồng lên ảnh đã cắt), mở lại chỉnh tiếp bao nhiêu lần cũng vậy.
 *  - Ảnh xuất ra giữ nguyên độ phân giải của vùng cắt trên ảnh gốc (không phóng to giả), tối đa 2560px cạnh dài,
 *    JPEG chất lượng 0.92.
 *
 * Dùng: ImageEditor.open({ src, tiLe, label, state }) → Promise<{ blob, state } | null>
 */
(function () {
  'use strict';
  var MAX_SIDE = 2560, QUALITY = 0.92;
  var PRESETS = [
    { id: 'goc', ten: 'Gốc', f: '' },
    { id: 'trong-treo', ten: 'Trong trẻo', f: 'brightness(1.06) contrast(1.05) saturate(1.12)' },
    { id: 'am-ap', ten: 'Ấm áp', f: 'sepia(0.2) saturate(1.15) brightness(1.03)' },
    { id: 'mat-lanh', ten: 'Mát lạnh', f: 'saturate(0.9) hue-rotate(-12deg) brightness(1.04)' },
    { id: 'co-dien', ten: 'Cổ điển', f: 'sepia(0.38) contrast(0.92) brightness(1.05) saturate(0.85)' },
    { id: 'den-trang', ten: 'Đen trắng', f: 'grayscale(1) contrast(1.1)' },
    { id: 'diu-nhe', ten: 'Dịu nhẹ', f: 'contrast(0.9) brightness(1.07) saturate(0.9)' },
  ];
  var ADJ = [
    { k: 'sang', ten: 'Độ sáng' }, { k: 'tuongPhan', ten: 'Tương phản' },
    { k: 'baoHoa', ten: 'Độ đậm màu' }, { k: 'am', ten: 'Ấm ↔ Lạnh' },
  ];

  function filterOf(st) {
    var p = PRESETS.filter(function (x) { return x.id === st.loc; })[0] || PRESETS[0];
    var f = p.f;
    if (st.sang) f += ' brightness(' + (1 + st.sang / 200) + ')';
    if (st.tuongPhan) f += ' contrast(' + (1 + st.tuongPhan / 200) + ')';
    if (st.baoHoa) f += ' saturate(' + (1 + st.baoHoa / 100) + ')';
    if (st.am > 0) f += ' sepia(' + st.am / 280 + ') saturate(' + (1 + st.am / 500) + ')';
    if (st.am < 0) f += ' hue-rotate(' + st.am * 0.14 + 'deg) saturate(' + (1 + st.am / 600) + ')';
    return f.trim() || 'none';
  }

  /* ---- Bộ lọc khi xuất ảnh: dùng ctx.filter nếu trình duyệt hỗ trợ, nếu không thì tự tính bằng ma trận màu ---- */
  var ctxFilterOK = (function () {
    try {
      var c = document.createElement('canvas'); c.width = c.height = 1;
      var x = c.getContext('2d'); if (!('filter' in x)) return false;
      x.filter = 'brightness(0)'; x.fillStyle = '#fff'; x.fillRect(0, 0, 1, 1);
      return x.getImageData(0, 0, 1, 1).data[0] < 10;
    } catch (e) { return false; }
  })();
  // Ma trận 3x4 (RGB + hằng số) theo đặc tả Filter Effects của CSS
  function mul(a, b) { // a ∘ b (áp b trước, a sau)
    var r = [];
    for (var i = 0; i < 3; i++) {
      for (var j = 0; j < 4; j++) {
        var v = j === 3 ? a[i * 4 + 3] : 0;
        for (var k = 0; k < 3; k++) v += a[i * 4 + k] * b[k * 4 + j];
        r.push(v);
      }
    }
    return r;
  }
  function fnMatrix(name, v) {
    var c, s, a;
    switch (name) {
      case 'brightness': return [v, 0, 0, 0, 0, v, 0, 0, 0, 0, v, 0];
      case 'contrast': a = 0.5 - 0.5 * v; return [v, 0, 0, a, 0, v, 0, a, 0, 0, v, a];
      case 'saturate': return [0.213 + 0.787 * v, 0.715 - 0.715 * v, 0.072 - 0.072 * v, 0, 0.213 - 0.213 * v, 0.715 + 0.285 * v, 0.072 - 0.072 * v, 0, 0.213 - 0.213 * v, 0.715 - 0.715 * v, 0.072 + 0.928 * v, 0];
      case 'grayscale': v = Math.min(1, v); return fnMatrix('saturate', 1 - v);
      case 'sepia': v = Math.min(1, v); return [0.393 + 0.607 * (1 - v), 0.769 - 0.769 * (1 - v), 0.189 - 0.189 * (1 - v), 0, 0.349 - 0.349 * (1 - v), 0.686 + 0.314 * (1 - v), 0.168 - 0.168 * (1 - v), 0, 0.272 - 0.272 * (1 - v), 0.534 - 0.534 * (1 - v), 0.131 + 0.869 * (1 - v), 0];
      case 'hue-rotate': a = v * Math.PI / 180; c = Math.cos(a); s = Math.sin(a);
        return [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0,
          0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283, 0,
          0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072, 0];
    }
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  }
  function applyFilterManually(ctx, w, h, f) {
    if (f === 'none') return;
    var m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], re = /([\w-]+)\(([-\d.]+)(deg)?\)/g, t;
    // mỗi bộ lọc thực hiện sau và sau các bộ lọc đứng trước nó (vì vậy kết hợp theo thứ tự)
    while ((t = re.exec(f))) m = mul(fnMatrix(t[1], parseFloat(t[2])), m);
    var img = ctx.getImageData(0, 0, w, h), d = img.data;
    var cl = function (v) { return v < 0 ? 0 : v > 1 ? 255 : Math.round(v * 255); };
    for (var i = 0; i < d.length; i += 4) {
      var r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, nr, ng, nb;
      nr = m[0] * r + m[1] * g + m[2] * b + m[3];
      ng = m[4] * r + m[5] * g + m[6] * b + m[7];
      nb = m[8] * r + m[9] * g + m[10] * b + m[11];
      d[i] = cl(nr); d[i + 1] = cl(ng); d[i + 2] = cl(nb);
    }
    ctx.putImageData(img, 0, 0);
  }

  var el = null;
  function build() {
    el = document.createElement('div');
    el.className = 'ie-overlay';
    el.innerHTML =
      '<div class="ie-top"><button type="button" class="ie-btn" data-act="huy">Huỷ</button>' +
      '<div class="ie-title"></div><button type="button" class="ie-btn primary" data-act="xong">Xong</button></div>' +
      '<div class="ie-stage"><img class="ie-img" alt="" draggable="false"><div class="ie-frame"><i></i><i></i><i></i><i></i></div>' +
      '<div class="ie-loading">Đang mở ảnh…</div></div>' +
      '<div class="ie-panel">' +
      '<div class="ie-tabs"><button type="button" data-tab="cat" class="on">Cắt &amp; xoay</button><button type="button" data-tab="loc">Bộ lọc</button><button type="button" data-tab="mau">Chỉnh màu</button></div>' +
      '<div class="ie-pane on" data-pane="cat">' +
      '<label class="ie-range"><span>Thu phóng</span><input type="range" data-k="zoom" min="1" max="5" step="0.01" value="1"><b data-v="zoom"></b></label>' +
      '<label class="ie-range"><span>Chỉnh thẳng</span><input type="range" data-k="xoay" min="-45" max="45" step="0.5" value="0"><b data-v="xoay"></b></label>' +
      '<div class="ie-row"><button type="button" class="ie-btn" data-act="quay">⟳ Xoay 90°</button><button type="button" class="ie-btn" data-act="lat">⇋ Lật ngang</button>' +
      '<button type="button" class="ie-btn" data-act="datlai">Đặt lại</button></div></div>' +
      '<div class="ie-pane" data-pane="loc"><div class="ie-presets"></div></div>' +
      '<div class="ie-pane" data-pane="mau">' + ADJ.map(function (a) {
        return '<label class="ie-range"><span>' + a.ten + '</span><input type="range" data-k="' + a.k + '" min="-100" max="100" step="1" value="0"><b data-v="' + a.k + '"></b></label>';
      }).join('') + '<div class="ie-row"><button type="button" class="ie-btn" data-act="mau0">Đặt lại màu</button></div></div>' +
      '<p class="ie-hint">Kéo ảnh để chọn vùng hiển thị · Lăn chuột hoặc chụm 2 ngón để phóng to · Ảnh luôn được cắt từ ảnh gốc, không giảm chất lượng</p>' +
      '</div>';
    document.body.appendChild(el);
  }

  function open(opt) {
    if (!el) build();
    var stage = el.querySelector('.ie-stage'), frame = el.querySelector('.ie-frame'), imgEl = el.querySelector('.ie-img');
    var tiLe = opt.tiLe || 0.8;
    var st = Object.assign({ cx: 0, cy: 0, kw: 0, quay: 0, xoay: 0, lat: false, loc: 'goc', sang: 0, tuongPhan: 0, baoHoa: 0, am: 0 }, opt.state || {});
    var W = 0, H = 0, fw = 0, fh = 0, s = 1, c = { x: 0, y: 0 }, busy = false;
    var resolveFn;
    el.querySelector('.ie-title').textContent = opt.label || 'Chỉnh ảnh';
    el.querySelector('.ie-loading').style.display = '';
    imgEl.style.visibility = 'hidden';
    el.classList.add('open');
    document.documentElement.style.overflow = 'hidden';

    function theta() { return (st.quay * 90 + st.xoay) * Math.PI / 180; }
    function sMin() {
      var t = theta(), co = Math.abs(Math.cos(t)), si = Math.abs(Math.sin(t));
      return Math.max((fw * co + fh * si) / W, (fw * si + fh * co) / H);
    }
    function clamp() {
      s = Math.max(s, sMin());
      s = Math.min(s, sMin() * 5);
      var t = theta(), co = Math.abs(Math.cos(t)), si = Math.abs(Math.sin(t));
      var ex = W / 2 - (fw * co + fh * si) / (2 * s), ey = H / 2 - (fw * si + fh * co) / (2 * s);
      c.x = Math.max(-ex, Math.min(ex, c.x));
      c.y = Math.max(-ey, Math.min(ey, c.y));
    }
    function layout() {
      var r = stage.getBoundingClientRect(), pad = 28;
      var aw = r.width - pad * 2, ah = r.height - pad * 2;
      fw = Math.min(aw, ah * tiLe); fh = fw / tiLe;
      frame.style.width = fw + 'px'; frame.style.height = fh + 'px';
      frame.style.left = (r.width - fw) / 2 + 'px'; frame.style.top = (r.height - fh) / 2 + 'px';
    }
    function render() {
      clamp();
      var r = stage.getBoundingClientRect(), f = st.lat ? -1 : 1;
      imgEl.style.width = W + 'px'; imgEl.style.height = H + 'px';
      imgEl.style.transform = 'translate(' + r.width / 2 + 'px,' + r.height / 2 + 'px) rotate(' + theta() + 'rad) scale(' + s * f + ',' + s + ') translate(' + (-W / 2 - c.x) + 'px,' + (-H / 2 - c.y) + 'px)';
      imgEl.style.filter = filterOf(st);
      var z = el.querySelector('[data-k="zoom"]'); z.value = (s / sMin()).toFixed(2);
      el.querySelector('[data-v="zoom"]').textContent = Math.round(s / sMin() * 100) + '%';
      el.querySelector('[data-v="xoay"]').textContent = (st.xoay > 0 ? '+' : '') + st.xoay + '°';
      el.querySelector('[data-k="xoay"]').value = st.xoay;
      ADJ.forEach(function (a) {
        el.querySelector('[data-k="' + a.k + '"]').value = st[a.k];
        el.querySelector('[data-v="' + a.k + '"]').textContent = (st[a.k] > 0 ? '+' : '') + st[a.k];
      });
      Array.prototype.forEach.call(el.querySelectorAll('.ie-preset'), function (b) { b.classList.toggle('on', b.getAttribute('data-loc') === st.loc); });
    }
    // điểm trên màn hình (so với tâm khung) → toạ độ trên ảnh gốc
    function toLocal(mx, my) {
      var t = theta(), co = Math.cos(t), si = Math.sin(t), f = st.lat ? -1 : 1;
      return { x: f * (mx * co + my * si) / s, y: (-mx * si + my * co) / s };
    }
    function zoomAt(newS, mx, my) {
      var a = toLocal(mx, my), ux = c.x + a.x, uy = c.y + a.y;
      s = Math.max(sMin(), Math.min(sMin() * 5, newS));
      var b = toLocal(mx, my); c.x = ux - b.x; c.y = uy - b.y;
      render();
    }
    function centerOffset(e) {
      var r = stage.getBoundingClientRect();
      return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
    }

    // kéo / chụm
    var pts = {}, last = null, pinch = null;
    function onDown(e) { if (busy) return; stage.setPointerCapture(e.pointerId); pts[e.pointerId] = { x: e.clientX, y: e.clientY }; last = null; pinch = null; }
    function onMove(e) {
      if (!pts[e.pointerId]) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(pts);
      if (ids.length >= 2) {
        var p1 = pts[ids[0]], p2 = pts[ids[1]], d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
        var mid = centerOffset({ clientX: (p1.x + p2.x) / 2, clientY: (p1.y + p2.y) / 2 });
        if (pinch) zoomAt(s * d / pinch, mid.x, mid.y);
        pinch = d; return;
      }
      if (last) {
        var a = toLocal(e.clientX - last.x, e.clientY - last.y);
        c.x -= a.x; c.y -= a.y; render();
      }
      last = { x: e.clientX, y: e.clientY };
    }
    function onUp(e) { delete pts[e.pointerId]; last = null; pinch = null; }
    function onWheel(e) { e.preventDefault(); var m = centerOffset(e); zoomAt(s * Math.exp(-e.deltaY * 0.0015), m.x, m.y); }
    function onInput(e) {
      var k = e.target.getAttribute('data-k'); if (!k) return;
      var v = parseFloat(e.target.value);
      if (k === 'zoom') { zoomAt(sMin() * v, 0, 0); return; }
      st[k] = v; render();
    }
    function onClick(e) {
      var tab = e.target.getAttribute('data-tab');
      if (tab) {
        Array.prototype.forEach.call(el.querySelectorAll('.ie-tabs button'), function (b) { b.classList.toggle('on', b === e.target); });
        Array.prototype.forEach.call(el.querySelectorAll('.ie-pane'), function (p) { p.classList.toggle('on', p.getAttribute('data-pane') === tab); });
        return;
      }
      var loc = e.target.closest && e.target.closest('.ie-preset');
      if (loc) { st.loc = loc.getAttribute('data-loc'); render(); return; }
      var act = e.target.getAttribute('data-act'); if (!act || busy) return;
      if (act === 'quay') { st.quay = (st.quay + 1) % 4; s = 0; render(); }
      if (act === 'lat') { st.lat = !st.lat; render(); } // tâm khung vẫn là cùng một điểm ảnh
      if (act === 'datlai') { st.quay = 0; st.xoay = 0; st.lat = false; s = 0; c = { x: 0, y: 0 }; render(); }
      if (act === 'mau0') { st.loc = 'goc'; ADJ.forEach(function (a) { st[a.k] = 0; }); render(); }
      if (act === 'huy') close(null);
      if (act === 'xong') done();
    }
    function onKey(e) { if (e.key === 'Escape' && !busy) close(null); }
    function onResize() { if (!W) return; var kw = fw / s / W; layout(); s = fw / (kw * W); render(); }

    function done() {
      busy = true;
      var btn = el.querySelector('[data-act="xong"]'); btn.textContent = 'Đang xử lý…'; btn.disabled = true;
      setTimeout(function () {
        try {
          clamp();
          // độ phân giải xuất = số điểm ảnh gốc nằm trong khung (không phóng to giả), tối đa MAX_SIDE
          var srcW = fw / s, srcH = fh / s, k = Math.min(1, MAX_SIDE / Math.max(srcW, srcH));
          var ow = Math.max(1, Math.round(srcW * k)), oh = Math.max(1, Math.round(srcH * k));
          var cv = document.createElement('canvas'); cv.width = ow; cv.height = oh;
          var ctx = cv.getContext('2d');
          ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, ow, oh);
          ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
          var f = filterOf(st);
          if (ctxFilterOK) ctx.filter = f;
          var sc = ow / fw * s;
          ctx.translate(ow / 2, oh / 2); ctx.rotate(theta()); ctx.scale(sc * (st.lat ? -1 : 1), sc);
          ctx.translate(-W / 2 - c.x, -H / 2 - c.y);
          ctx.drawImage(imgEl, 0, 0, W, H);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          if (!ctxFilterOK) applyFilterManually(ctx, ow, oh, f);
          var state = { cx: c.x / W, cy: c.y / H, kw: srcW / W, quay: st.quay, xoay: st.xoay, lat: st.lat, loc: st.loc,
            sang: st.sang, tuongPhan: st.tuongPhan, baoHoa: st.baoHoa, am: st.am };
          cv.toBlob(function (blob) {
            if (!blob) { fail(new Error('Trình duyệt không xuất được ảnh, hãy thử ảnh nhỏ hơn.')); return; }
            close({ blob: blob, state: state, width: ow, height: oh });
          }, 'image/jpeg', QUALITY);
        } catch (err) { fail(err); }
      }, 30);
    }
    function fail(err) {
      busy = false;
      var btn = el.querySelector('[data-act="xong"]'); btn.textContent = 'Xong'; btn.disabled = false;
      alert(err.message || 'Không xử lý được ảnh này.');
    }
    function close(result) {
      el.classList.remove('open');
      document.documentElement.style.overflow = '';
      stage.removeEventListener('pointerdown', onDown); stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerup', onUp); stage.removeEventListener('pointercancel', onUp);
      stage.removeEventListener('wheel', onWheel); el.removeEventListener('input', onInput); el.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize);
      var btn = el.querySelector('[data-act="xong"]'); btn.textContent = 'Xong'; btn.disabled = false;
      imgEl.removeAttribute('src');
      resolveFn(result);
    }

    return new Promise(function (resolve) {
      resolveFn = resolve;
      stage.addEventListener('pointerdown', onDown); stage.addEventListener('pointermove', onMove);
      stage.addEventListener('pointerup', onUp); stage.addEventListener('pointercancel', onUp);
      stage.addEventListener('wheel', onWheel, { passive: false });
      el.addEventListener('input', onInput); el.addEventListener('click', onClick);
      document.addEventListener('keydown', onKey); window.addEventListener('resize', onResize);
      imgEl.onload = function () {
        W = imgEl.naturalWidth; H = imgEl.naturalHeight;
        layout();
        if (st.kw > 0) { s = fw / (st.kw * W); c = { x: st.cx * W, y: st.cy * H }; } else { s = 0; }
        el.querySelector('.ie-loading').style.display = 'none';
        imgEl.style.visibility = '';
        render();
        // ô xem trước bộ lọc
        var t = document.createElement('canvas'), z = 96, sq = Math.min(W, H);
        t.width = t.height = z;
        t.getContext('2d').drawImage(imgEl, (W - sq) / 2, (H - sq) / 2, sq, sq, 0, 0, z, z);
        var url = t.toDataURL('image/jpeg', 0.8);
        el.querySelector('.ie-presets').innerHTML = PRESETS.map(function (p) {
          return '<button type="button" class="ie-preset" data-loc="' + p.id + '"><img src="' + url + '" style="filter:' + (p.f || 'none') + '" alt=""><span>' + p.ten + '</span></button>';
        }).join('');
        render();
      };
      imgEl.onerror = function () { close(null); alert('Không mở được ảnh này. Hãy chọn ảnh JPG, PNG hoặc WebP.'); };
      imgEl.src = opt.src;
    });
  }

  window.ImageEditor = { open: open, filterOf: filterOf };
})();
