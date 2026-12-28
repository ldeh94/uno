const E = require('../engine.js'), SONGS = require('../songs.js'), assert = require('assert');
let seed = 7; const r = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const sorted = (S) => S.players.every((p) => p.line.every((c, i) => !i || S.songs[p.line[i - 1]][0] <= S.songs[c][0]));
// Songliste
assert.equal(new Set(SONGS.map((s) => s[3])).size, SONGS.length);
assert(SONGS.every((s) => /^[A-Za-z0-9]{22}$/.test(s[3]) && s[0] > 1950 && s[0] < 2027 && s[1] && s[2]));
const de = SONGS.filter((s) => s[4]).length / SONGS.length; assert(de >= 0.29 && de <= 0.33, 'Anteil deutsch ' + de);
// Gezielt: Regeln
const T = [[1980, 'a', 'a'], [1990, 'b', 'b'], [1985, 'c', 'c'], [2000, 'd', 'd'], [1990, 'e', 'e'], [1970, 'f', 'f']];
const mk = (song, line = [0, 1]) => ({ songs: T, goal: 10, deck: [3, 5], cur: 0, round: 1, phase: 'place', song, slot: null, guess: null, objections: [], passed: [], result: null,
  players: [{ name: 'A', jokers: 2, line, on: true }, { name: 'B', jokers: 2, line: [3], on: true }, { name: 'C', jokers: 0, line: [5], on: true }] });
let S = mk(2); E.place(S, 0, 1, 1985); assert.equal(S.phase, 'object'); assert(!JSON.stringify(E.view(S, 1)).includes('"c"'), 'Song darf nicht verraten werden');
E.pass(S, 1); assert.equal(S.phase, 'reveal'); assert(S.result.right && S.result.exact); assert.equal(S.players[0].jokers, 3); assert.deepEqual(S.players[0].line, [0, 2, 1]);
assert(E.claim(S, 0).ok && !E.claim(S, 0).ok && !E.claim(S, 1).ok); assert.equal(S.players[0].jokers, 4);
S = mk(2); E.place(S, 0, 0); assert(!E.object(S, 1, 0).ok, 'belegt'); assert(!E.object(S, 2, 1).ok, 'ohne Joker'); E.object(S, 1, 1); assert.equal(S.result.to, 1); assert.equal(S.players[1].jokers, 1); assert.equal(S.players[0].line.length, 2);
S = mk(2); E.place(S, 0, 0); E.object(S, 1, 2); assert.equal(S.result.to, -1);
S = mk(4); E.place(S, 0, 2); E.pass(S, 1); assert(S.result.right); S = mk(4); E.place(S, 0, 1); E.pass(S, 1); assert(S.result.right, 'gleiches Jahr: beide Seiten');
S = mk(2); assert(!E.buy(S, 0).ok); S.players[0].jokers = 3; assert(E.buy(S, 0).ok); assert(S.players[0].jokers === 0 && S.players[0].line.length === 3 && S.phase === 'place' && sorted(S));
S = mk(2); E.skipSong(S, 0); assert(S.players[0].jokers === 1 && S.song === 5 && S.cur === 0);
S = mk(2); E.place(S, 0, 0); E.setOn(S, 1, false); assert.equal(S.phase, 'reveal', 'Abwesende blockieren nicht'); E.next(S); assert.equal(S.cur, 2);
// Zufallspartien
let games = 0;
for (let g = 0; g < 1500; g++) {
  const n = 1 + Math.floor(r() * 8), mix = ['alles', 'deutsch', 'bis1999', 'ab2000'][g % 4];
  const S = E.newGame(SONGS, Array.from({ length: n }, (_, i) => 'P' + i), { goal: [5, 7, 10, 15][g % 4], mix }, r);
  const total = E.pool(SONGS, mix).length; let steps = 0, gone = 0;
  while (S.phase !== 'over') {
    assert(++steps < 20000); const i = S.cur, q = r();
    if (q < 0.02 && S.players.length < 10) E.join(S, 'neu');
    if (q > 0.98) { const k = Math.floor(r() * S.players.length); E.setOn(S, k, !S.players[k].on); }
    if (S.phase === 'place') { if (!S.players[i].on) { gone++; E.skipTurn(S); continue; } if (r() < .1) E.skipSong(S, i); if (r() < .3) E.buy(S, i); if (S.phase === 'place') assert(E.place(S, i, Math.floor(r() * (S.players[i].line.length + 1)), 1954 + Math.floor(r() * 68)).ok); }
    else if (S.phase === 'object') { const w = E.view(S, 0).waiting; assert(w.length, 'hängt'); const p = w[Math.floor(r() * w.length)]; if (r() < .4) E.object(S, p, Math.floor(r() * (S.players[i].line.length + 1))); else E.pass(S, p); }
    else { if (r() < .3) E.claim(S, i); E.next(S); }
    assert(sorted(S)); assert(S.players.every((p) => p.jokers >= 0 && p.jokers <= 5));
    const held = S.players.flatMap((p) => p.line); assert.equal(new Set(held).size, held.length); assert(held.length + S.deck.length <= total);
  }
  assert(S.winners.length >= 1); games++;
}
console.log('OK:', games, 'Partien, deutscher Anteil', (de * 100).toFixed(1) + ' %');
