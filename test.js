// Run with:  node test.js
const L = require('./logic.js');
let pass = 0, fail = 0;
function t(name, cond) { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name); } }

// validation
t('empty input rejected', !L.validateCount('').ok);
t('text rejected', !L.validateCount('abc').ok);
t('decimal rejected', !L.validateCount('2.5').ok);
t('zero rejected', !L.validateCount('0').ok);
t('negative rejected', !L.validateCount('-3').ok);
t('over max rejected', !L.validateCount('11').ok);
t('4 accepted', L.validateCount('4').ok && L.validateCount('4').value === 4);

// empty hall
let r = L.suggest(4, new Set());
t('empty hall gives a block of 4', r.type === 'block' && r.seats.length === 4);
const rows = new Set(r.seats.map(s => s[0]));
t('block is all in one row', rows.size === 1);
const cols = r.seats.map(s => parseInt(s.slice(1)));
t('block is consecutive', cols.every((c, i) => i === 0 || c === cols[i - 1] + 1));
t('block does not cross aisle (7|8)', !(cols.includes(7) && cols.includes(8)));
t('block is near centre of hall', Math.abs((Math.min(...cols) + Math.max(...cols)) / 2 - 7.5) <= 2.5);

// single seat
r = L.suggest(1, new Set());
t('1 seat works', r.type === 'block' && r.seats.length === 1);

// block never uses a booked seat
const booked = new Set(['G7', 'G8', 'G6', 'G9']);
r = L.suggest(4, booked);
t('avoids booked seats', r.seats.every(s => !booked.has(s)));

// aisle: n=8 cannot fit in a 7-seat side -> must be split
r = L.suggest(8, new Set());
t('8 seats cannot sit in one block (aisle at 7) -> split', r.type === 'split' && r.seats.length === 8);
t('split seats are unique', new Set(r.seats).size === 8);

// more than free
const almostFull = new Set();
for (let i = 0; i < 10; i++) for (let j = 1; j <= 14; j++) almostFull.add(L.rowLetter(i) + j);
almostFull.delete('A1'); almostFull.delete('A2');
r = L.suggest(3, almostFull);
t('asking more than free -> none with message', r.type === 'none' && /2 seat/.test(r.message));
r = L.suggest(2, almostFull);
t('2 free adjacent seats found', r.type === 'block' && r.seats.join() === 'A1,A2');

// full hall
const full = new Set(almostFull); full.add('A1'); full.add('A2');
r = L.suggest(1, full);
t('full hall -> none', r.type === 'none' && /full/i.test(r.message));

// split when no block fits but seats are free
const scattered = new Set();
for (let i = 0; i < 10; i++) for (let j = 1; j <= 14; j++) scattered.add(L.rowLetter(i) + j);
['A1', 'A3', 'A5', 'A7'].forEach(s => scattered.delete(s));
r = L.suggest(3, scattered);
t('scattered free seats -> split of 3', r.type === 'split' && r.seats.length === 3 && new Set(r.seats).size === 3);

// orphan avoidance
const orph = new Set();
for (let i = 0; i < 10; i++) for (let j = 1; j <= 14; j++) orph.add(L.rowLetter(i) + j);
['G1', 'G2', 'G3', 'G4', 'G5', 'H1', 'H2', 'H3', 'H4'].forEach(s => orph.delete(s));
r = L.suggest(4, orph);
t('prefers block that leaves no orphan (row H)', r.type === 'block' && r.seats[0][0] === 'H');

// corrupted storage
t('parse null', L.parseBookings(null).length === 0);
t('parse garbage', L.parseBookings('{{{').length === 0);
t('parse wrong type', L.parseBookings('{"a":1}').length === 0);
t('parse good', L.parseBookings('[{"id":"BK001","seats":["A1","A2"]}]').length === 1);
t('parse drops bad entries', L.parseBookings('[{"id":1,"seats":"x"},{"id":"BK002","seats":["B1"]}]').length === 1);

// seat id validation
t('valid seat A1', L.isValidSeat('A1'));
t('invalid seat Z99', !L.isValidSeat('Z99'));
t('invalid seat A15', !L.isValidSeat('A15'));

// performance sanity
const t0 = Date.now(); for (let i = 0; i < 200; i++) L.suggest(5, new Set());
t('fast enough (200 searches < 1s)', Date.now() - t0 < 1000);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);