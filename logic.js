/* logic.js - pure seat logic (no DOM). Works in browser and in Node tests. */
(function (root) {
  'use strict';

  var CONFIG = {
    rows: 10,
    cols: 14,
    aisleAfter: 7, // an aisle gap after seat 7 (between 7 and 8)
    maxSeats: 10
  };

  function rowLetter(r) { return String.fromCharCode(65 + r); }
  function seatId(r, c) { return rowLetter(r) + (c + 1); }

  // Is there an aisle between column c and c+1 ?
  function aisleBetween(c, cfg) { return c + 1 === (cfg || CONFIG).aisleAfter; }

  // Validate requested seat count. Returns {ok, value, error}
  function validateCount(raw, cfg) {
    cfg = cfg || CONFIG;
    if (raw === '' || raw === null || raw === undefined) {
      return { ok: false, error: 'Please enter how many seats you need.' };
    }
    var s = String(raw).trim();
    if (!/^-?\d+$/.test(s)) {
      return { ok: false, error: 'Please enter a whole number (for example 4).' };
    }
    var n = parseInt(s, 10);
    if (n < 1) return { ok: false, error: 'Please ask for at least 1 seat.' };
    if (n > cfg.maxSeats) {
      return { ok: false, error: 'You can book at most ' + cfg.maxSeats + ' seats at once.' };
    }
    return { ok: true, value: n };
  }

  // booked: a Set (or array) of seat ids
  function toSet(booked) { return booked instanceof Set ? booked : new Set(booked || []); }

  function freeCount(booked, cfg) {
    cfg = cfg || CONFIG;
    return cfg.rows * cfg.cols - toSet(booked).size;
  }

  /*
   * Find the best block of n adjacent seats in ONE row (no aisle crossing).
   * Score = lower is better:
   *   distance of block centre from hall centre (columns)
   *   + distance of row from ideal row (about 2/3 of the way back) * weight
   *   + orphan penalty if the block leaves exactly 1 isolated free seat beside it
   * Returns {seats:[ids], row, startCol, score, reasons:[...]} or null
   */
  function findBestBlock(n, booked, cfg) {
    cfg = cfg || CONFIG;
    var b = toSet(booked);
    var idealRow = Math.round((cfg.rows - 1) * 0.6);
    var hallCentre = (cfg.cols - 1) / 2;
    var best = null;

    for (var r = 0; r < cfg.rows; r++) {
      for (var s = 0; s + n <= cfg.cols; s++) {
        var ok = true;
        for (var k = 0; k < n; k++) {
          if (b.has(seatId(r, s + k))) { ok = false; break; }
          if (k < n - 1 && aisleBetween(s + k, cfg)) { ok = false; break; }
        }
        if (!ok) continue;

        var centre = s + (n - 1) / 2;
        var colDist = Math.abs(centre - hallCentre);
        var rowDist = Math.abs(r - idealRow);
        var orphans = countOrphans(r, s, n, b, cfg);
        var score = colDist + rowDist * 1.5 + orphans * 4;

        if (!best || score < best.score) {
          best = { row: r, startCol: s, n: n, score: score, orphans: orphans,
                   colDist: colDist, rowDist: rowDist, seats: [] };
          for (var q = 0; q < n; q++) best.seats.push(seatId(r, s + q));
        }
      }
    }
    if (best) best.reasons = explain(best, cfg);
    return best;
  }

  // Count single free seats that would be trapped between the block and a booked seat / wall.
  function countOrphans(r, s, n, b, cfg) {
    var orphans = 0;
    // left side: seat s-1 free, seat s-2 booked or wall/aisle
    if (s - 1 >= 0 && !aisleBetween(s - 1, cfg) && !b.has(seatId(r, s - 1))) {
      var leftBlocked = (s - 2 < 0) || aisleBetween(s - 2, cfg) || b.has(seatId(r, s - 2));
      if (leftBlocked) orphans++;
    }
    var e = s + n - 1;
    if (e + 1 < cfg.cols && !aisleBetween(e, cfg) && !b.has(seatId(r, e + 1))) {
      var rightBlocked = (e + 2 >= cfg.cols) || aisleBetween(e + 1, cfg) || b.has(seatId(r, e + 2));
      if (rightBlocked) orphans++;
    }
    return orphans;
  }

  function explain(best, cfg) {
    var lines = [];
    var first = seatId(best.row, best.startCol);
    var last = seatId(best.row, best.startCol + best.n - 1);
    lines.push('Row ' + rowLetter(best.row) + ', seats ' + (best.startCol + 1) + '-' + (best.startCol + best.n) +
      (best.n === 1 ? ' (' + first + ')' : ' (' + first + ' to ' + last + ')') + '.');
    lines.push(best.colDist <= 1.5 ? 'Close to the centre of the hall.' : 'Nearest to the centre that is free.');
    lines.push(best.rowDist <= 1 ? 'Ideal viewing distance from the screen.' : 'Closest row to the ideal viewing distance.');
    lines.push(best.orphans === 0 ? 'Leaves no lonely single seat.' : 'Note: leaves ' + best.orphans + ' single seat(s) next to it.');
    return lines;
  }

  /*
   * Fallback when no single row has n seats together.
   * Greedily take the best block of size k (k from n down to 1), mark as taken, repeat.
   * Returns {parts:[block,...], seats:[...]} or null if not enough free seats.
   */
  function findSplit(n, booked, cfg) {
    cfg = cfg || CONFIG;
    if (freeCount(booked, cfg) < n) return null;
    var taken = new Set(toSet(booked));
    var remaining = n;
    var parts = [];
    var guard = 0;
    while (remaining > 0 && guard++ < 50) {
      var size = Math.min(remaining, cfg.cols);
      var blk = null;
      while (size >= 1 && !blk) {
        blk = findBestBlock(size, taken, cfg);
        if (!blk) size--;
      }
      if (!blk) return null;
      parts.push(blk);
      blk.seats.forEach(function (s) { taken.add(s); });
      remaining -= blk.n;
    }
    if (remaining > 0) return null;
    var all = [];
    parts.forEach(function (p) { all = all.concat(p.seats); });
    return { parts: parts, seats: all };
  }

  /*
   * Suggest seats: one call used by the UI.
   * Returns {type:'block'|'split'|'none', seats, reasons|message}
   */
  function suggest(n, booked, cfg) {
    cfg = cfg || CONFIG;
    var free = freeCount(booked, cfg);
    if (free === 0) return { type: 'none', seats: [], message: 'Sorry, the hall is full.' };
    if (n > free) {
      return { type: 'none', seats: [],
               message: 'Only ' + free + ' seat(s) are left, but you asked for ' + n + '.' };
    }
    var blk = findBestBlock(n, booked, cfg);
    if (blk) return { type: 'block', seats: blk.seats, reasons: blk.reasons };
    var sp = findSplit(n, booked, cfg);
    if (sp) {
      var desc = sp.parts.map(function (p) {
        return p.n + ' together in row ' + rowLetter(p.row);
      }).join(' + ');
      return { type: 'split', seats: sp.seats,
               reasons: ['No ' + n + ' seats are free side by side.',
                         'Best alternative: ' + desc + '.'] };
    }
    return { type: 'none', seats: [], message: 'Could not find seats for that request.' };
  }

  // Safe parse of saved data. Returns array of booking objects.
  function parseBookings(text) {
    if (!text) return [];
    try {
      var data = JSON.parse(text);
      if (!Array.isArray(data)) return [];
      return data.filter(function (b) {
        return b && typeof b.id === 'string' && Array.isArray(b.seats) &&
               b.seats.every(function (s) { return typeof s === 'string'; });
      });
    } catch (e) {
      return [];
    }
  }

  function bookedSetFrom(bookings) {
    var s = new Set();
    bookings.forEach(function (b) { b.seats.forEach(function (x) { s.add(x); }); });
    return s;
  }

  // Is this a valid seat id for the hall?
  function isValidSeat(id, cfg) {
    cfg = cfg || CONFIG;
    var m = /^([A-Z])(\d+)$/.exec(id);
    if (!m) return false;
    var r = m[1].charCodeAt(0) - 65;
    var c = parseInt(m[2], 10);
    return r >= 0 && r < cfg.rows && c >= 1 && c <= cfg.cols;
  }

  var api = {
    CONFIG: CONFIG, rowLetter: rowLetter, seatId: seatId, aisleBetween: aisleBetween,
    validateCount: validateCount, findBestBlock: findBestBlock, findSplit: findSplit,
    suggest: suggest, parseBookings: parseBookings, bookedSetFrom: bookedSetFrom,
    freeCount: freeCount, isValidSeat: isValidSeat
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SeatLogic = api;
})(typeof window !== 'undefined' ? window : this);