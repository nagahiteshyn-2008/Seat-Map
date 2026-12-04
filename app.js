/* app.js - UI, saving, keyboard. Uses SeatLogic from logic.js */
(function () {
  'use strict';
  var L = window.SeatLogic;
  var CFG = L.CONFIG;
  var KEY = 'seatmap.bookings.v1';

  var state = {
    bookings: [],
    selected: new Set(),
    focusR: 0,
    focusC: 0
  };

  var el = {
    grid: document.getElementById('grid'),
    count: document.getElementById('count'),
    findBtn: document.getElementById('findBtn'),
    clearBtn: document.getElementById('clearBtn'),
    confirmBtn: document.getElementById('confirmBtn'),
    resetBtn: document.getElementById('resetBtn'),
    msg: document.getElementById('msg'),
    why: document.getElementById('why'),
    summary: document.getElementById('summary'),
    live: document.getElementById('live'),
    list: document.getElementById('bookingList'),
    stats: document.getElementById('stats'),
    receipt: document.getElementById('receipt')
  };

  /* ---------- storage ---------- */
  function load() {
    var text = null;
    try { text = localStorage.getItem(KEY); } catch (e) { text = null; }
    state.bookings = L.parseBookings(text);
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state.bookings)); return true; }
    catch (e) { say('Could not save (browser storage is blocked).', true); return false; }
  }
  function booked() { return L.bookedSetFrom(state.bookings); }

  /* ---------- messages ---------- */
  function say(text, isError) {
    el.msg.textContent = text || '';
    el.msg.className = 'msg' + (isError ? ' error' : '');
    el.live.textContent = text || '';
  }
  function showWhy(lines) {
    el.why.innerHTML = '';
    if (!lines || !lines.length) { el.why.hidden = true; return; }
    var h = document.createElement('strong'); h.textContent = 'Why these seats:';
    el.why.appendChild(h);
    var ul = document.createElement('ul');
    lines.forEach(function (t) { var li = document.createElement('li'); li.textContent = t; ul.appendChild(li); });
    el.why.appendChild(ul);
    el.why.hidden = false;
  }

  /* ---------- render ---------- */
  function build() {
    el.grid.innerHTML = '';
    for (var r = 0; r < CFG.rows; r++) {
      var row = document.createElement('div');
      row.className = 'row';
      row.setAttribute('role', 'row');
      var lab = document.createElement('span');
      lab.className = 'rowlabel'; lab.textContent = L.rowLetter(r); lab.setAttribute('aria-hidden', 'true');
      row.appendChild(lab);
      for (var c = 0; c < CFG.cols; c++) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'seat';
        b.setAttribute('role', 'gridcell');
        b.dataset.r = r; b.dataset.c = c; b.dataset.id = L.seatId(r, c);
        b.tabIndex = (r === state.focusR && c === state.focusC) ? 0 : -1;
        row.appendChild(b);
        if (L.aisleBetween(c, CFG)) {
          var gap = document.createElement('span'); gap.className = 'aisle'; gap.setAttribute('aria-hidden', 'true');
          row.appendChild(gap);
        }
      }
      el.grid.appendChild(row);
    }
    paint();
  }

  function paint() {
    var bk = booked();
    var seats = el.grid.querySelectorAll('.seat');
    for (var i = 0; i < seats.length; i++) {
      var s = seats[i], id = s.dataset.id;
      var status = bk.has(id) ? 'booked' : (state.selected.has(id) ? 'selected' : 'available');
      s.className = 'seat ' + status;
      s.textContent = status === 'booked' ? '\u2715' : (status === 'selected' ? '\u2713' : '');
      s.setAttribute('aria-label', 'Row ' + id[0] + ', seat ' + id.slice(1) + ', ' + status);
      s.setAttribute('aria-pressed', status === 'selected' ? 'true' : 'false');
      s.setAttribute('aria-disabled', status === 'booked' ? 'true' : 'false');
    }
    var free = L.freeCount(bk, CFG);
    el.stats.textContent = free + ' of ' + (CFG.rows * CFG.cols) + ' seats free';
    el.confirmBtn.disabled = state.selected.size === 0;
    el.clearBtn.disabled = state.selected.size === 0;
    var list = Array.from(state.selected).sort(byId);
    el.summary.textContent = list.length ? (list.length + ' selected: ' + list.join(', ')) : 'No seats selected.';
    renderBookings();
  }

  function byId(a, b) {
    var ra = a.charCodeAt(0), rb = b.charCodeAt(0);
    return ra !== rb ? ra - rb : parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10);
  }

  function renderBookings() {
    el.list.innerHTML = '';
    if (!state.bookings.length) {
      var p = document.createElement('li'); p.className = 'empty'; p.textContent = 'No bookings yet.';
      el.list.appendChild(p); return;
    }
    state.bookings.slice().reverse().forEach(function (bk) {
      var li = document.createElement('li');
      var t = document.createElement('span');
      t.textContent = bk.id + ': ' + bk.seats.slice().sort(byId).join(', ');
      var x = document.createElement('button');
      x.type = 'button'; x.className = 'link'; x.textContent = 'Cancel';
      x.setAttribute('aria-label', 'Cancel booking ' + bk.id);
      x.addEventListener('click', function () { cancel(bk.id); });
      li.appendChild(t); li.appendChild(x); el.list.appendChild(li);
    });
  }

  /* ---------- actions ---------- */
  function toggle(id) {
    if (booked().has(id)) { say('Seat ' + id + ' is already booked. Please choose another.', true); return; }
    if (state.selected.has(id)) state.selected.delete(id);
    else {
      if (state.selected.size >= CFG.maxSeats) { say('You can select at most ' + CFG.maxSeats + ' seats.', true); return; }
      state.selected.add(id);
    }
    showWhy(null);
    el.receipt.hidden = true;
    say(state.selected.size + ' seat(s) selected.');
    paint();
  }

  function find() {
    el.receipt.hidden = true;
    var v = L.validateCount(el.count.value, CFG);
    if (!v.ok) { state.selected.clear(); showWhy(null); say(v.error, true); paint(); el.count.focus(); return; }
    var res = L.suggest(v.value, booked(), CFG);
    state.selected.clear();
    if (res.type === 'none') { showWhy(null); say(res.message, true); paint(); return; }
    res.seats.forEach(function (s) { state.selected.add(s); });
    showWhy(res.reasons);
    say((res.type === 'block' ? 'Best seats found: ' : 'Closest option: ') + res.seats.join(', ') + '. Press Confirm to book, or adjust them.');
    // move keyboard focus position to the first suggested seat
    var first = res.seats.slice().sort(byId)[0];
    state.focusR = first.charCodeAt(0) - 65; state.focusC = parseInt(first.slice(1), 10) - 1;
    refreshTabindex();
    paint();
    var target = el.grid.querySelector('.seat[data-id="' + first + '"]');
    if (target && target.scrollIntoView) target.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  function clearSel() { state.selected.clear(); showWhy(null); say('Selection cleared.'); paint(); }

  function confirm() {
    // 1) re-read the LATEST saved data (another tab may have booked meanwhile)
    load();
    var bk = booked();
    var want = Array.from(state.selected);
    if (!want.length) { say('Select some seats first.', true); return; }
    var bad = want.filter(function (s) { return !L.isValidSeat(s, CFG); });
    if (bad.length) { say('Invalid seat in selection.', true); state.selected.clear(); paint(); return; }
    var taken = want.filter(function (s) { return bk.has(s); });
    if (taken.length) {
      // all-or-nothing: book none, tell the user, and suggest a fresh group
      state.selected.clear();
      var n = want.length;
      var again = L.suggest(n, bk, CFG);
      paint();
      if (again.type !== 'none') {
        again.seats.forEach(function (s) { state.selected.add(s); });
        showWhy(again.reasons); paint();
        say('Sorry, ' + taken.join(', ') + ' was just taken by someone else. We picked new seats for you. Press Confirm again.', true);
      } else {
        showWhy(null);
        say('Sorry, ' + taken.join(', ') + ' was just taken and no other seats fit.', true);
      }
      return;
    }
    // 2) commit all seats together
    var booking = { id: newId(), seats: want.sort(byId), time: new Date().toISOString() };
    state.bookings.push(booking);
    if (!save()) { state.bookings.pop(); return; }
    state.selected.clear(); showWhy(null);
    el.receipt.hidden = false;
    el.receipt.textContent = 'Booking confirmed! ID ' + booking.id + ': ' + booking.seats.join(', ') + '.';
    say('Booking ' + booking.id + ' confirmed.');
    paint();
  }

  function newId() {
    var max = 0;
    state.bookings.forEach(function (b) {
      var m = /^BK(\d+)$/.exec(b.id); if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    return 'BK' + String(max + 1).padStart(3, '0');
  }

  function cancel(id) {
    load();
    state.bookings = state.bookings.filter(function (b) { return b.id !== id; });
    save(); el.receipt.hidden = true; say('Booking ' + id + ' cancelled.'); paint();
  }

  function resetAll() {
    if (!window.confirm('Delete ALL bookings (demo reset)?')) return;
    state.bookings = []; state.selected.clear(); save(); showWhy(null); el.receipt.hidden = true;
    say('All bookings cleared.'); paint();
  }

  /* ---------- keyboard + mouse on the grid ---------- */
  function refreshTabindex() {
    var seats = el.grid.querySelectorAll('.seat');
    for (var i = 0; i < seats.length; i++) {
      var s = seats[i];
      s.tabIndex = (+s.dataset.r === state.focusR && +s.dataset.c === state.focusC) ? 0 : -1;
    }
  }
  function focusSeat(r, c) {
    r = Math.max(0, Math.min(CFG.rows - 1, r));
    c = Math.max(0, Math.min(CFG.cols - 1, c));
    state.focusR = r; state.focusC = c; refreshTabindex();
    var t = el.grid.querySelector('.seat[data-r="' + r + '"][data-c="' + c + '"]');
    if (t) t.focus();
  }

  el.grid.addEventListener('click', function (e) {
    var t = e.target.closest('.seat'); if (!t) return;
    state.focusR = +t.dataset.r; state.focusC = +t.dataset.c; refreshTabindex();
    toggle(t.dataset.id);
  });

  el.grid.addEventListener('keydown', function (e) {
    var t = e.target.closest('.seat'); if (!t) return;
    var r = +t.dataset.r, c = +t.dataset.c;
    switch (e.key) {
      case 'ArrowRight': focusSeat(r, c + 1); break;
      case 'ArrowLeft': focusSeat(r, c - 1); break;
      case 'ArrowDown': focusSeat(r + 1, c); break;
      case 'ArrowUp': focusSeat(r - 1, c); break;
      case 'Home': focusSeat(r, 0); break;
      case 'End': focusSeat(r, CFG.cols - 1); break;
      case ' ':
      case 'Enter': toggle(t.dataset.id); break;
      case 'Escape': clearSel(); break;
      default: return;
    }
    e.preventDefault();
  });

  /* ---------- wiring ---------- */
  el.findBtn.addEventListener('click', find);
  el.count.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); find(); } });
  el.clearBtn.addEventListener('click', clearSel);
  el.confirmBtn.addEventListener('click', confirm);
  el.resetBtn.addEventListener('click', resetAll);

  // live sync: another tab changed bookings
  window.addEventListener('storage', function (e) {
    if (e.key !== KEY) return;
    load();
    // drop any selected seat that just became booked
    var bk = booked();
    var lost = Array.from(state.selected).filter(function (s) { return bk.has(s); });
    lost.forEach(function (s) { state.selected.delete(s); });
    if (lost.length) say('Seat(s) ' + lost.join(', ') + ' were just booked in another tab and were removed from your selection.', true);
    else say('Bookings updated from another tab.');
    paint();
  });

  load();
  build();
})();