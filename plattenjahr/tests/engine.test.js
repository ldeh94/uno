const E = require('../engine.js'), SONGS = require('../songs.js'), assert = require('assert');
let seed = 7; const r = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const sorted = (S) => S.players.every((p) => p.line.every((c, i) => !i || S.songs[p.line[i - 1]][0] <= S.songs[c][0]));
assert.equal(new Set(SONGS.map((s) => s[3])).size, SONGS.length);
assert(SONGS.every((s) => /^[A-Za-z0-9]{22}$/.test(s[3]) && s[0] > 1950 && s[0] < 2027 && s[1] && s[2]));
// Regeln
const T = [[1980, 'a', 'a'], [1990, 'b', 'b'], [1985, 'c', 'c'], [2000, 'd', 'd'], [1990, 'e', 'e'], [1970, 'f', 'f']].map((s, i) => [...s, 'id' + i, 0]);
const mk = (song, n = 3) => ({ songs: T, goal: 10, deck: [3, 5], cur: 0, round: 1, phase: 'place', song, slot: null, guess: null, objections: [], passed: [], result: null, vote: null,
  players: [{ name: 'A', jokers: 2, line: [0, 1], on: true }, { name: 'B', jokers: 2, line: [3], on: true }, { name: 'C', jokers: 0.5, line: [5], on: true }, { name: 'D', jokers: 0, line: [5], on: true }].slice(0, n) });
let S = mk(2); assert(!E.place(S, 0, 1, 1995).ok, 'Jahr passt nicht zur Lücke'); E.place(S, 0, 1, 1985);
assert.equal(S.phase, 'object'); assert(!JSON.stringify(E.view(S, 1)).includes('"c"'), 'Song darf nicht verraten werden');
E.pass(S, 1); assert(S.phase === 'reveal' && S.result.right && S.result.exact && S.players[0].jokers === 3 && !S.vote);
S = mk(2); E.place(S, 0, 0, 1975); assert(!E.object(S, 1, 0, 1975).ok); assert(!E.object(S, 2, 1, 1985).ok, 'halber Joker reicht nicht'); E.object(S, 1, 1, 1986); assert(S.result.to === 1 && S.players[1].jokers === 1);
S = mk(4); E.place(S, 0, 2, 1990); E.pass(S, 1); assert(S.result.right); S = mk(4); E.place(S, 0, 1, 1990); E.pass(S, 1); assert(S.result.right, 'gleiches Jahr: beide Seiten');
// Abstimmung: 3 andere, eine Gegenstimme erlaubt, je 0,5
const voteGame = (n, k) => { const S = mk(2, n); E.place(S, 0, 1, 1983, k); while (S.phase === 'object') E.reveal(S); return S; };
S = voteGame(4, { t: 1, a: 1 }); assert.deepEqual(E.view(S, 0).voting, [1, 2, 3]); assert.equal(E.view(S, 0).vote.need, 2); assert(!E.vote(S, 0, 1, 1).ok, 'nicht über sich selbst');
E.vote(S, 1, 1, 1); assert(!E.vote(S, 1, 0, 0).ok, 'nur einmal'); E.vote(S, 2, 1, 0); assert(!S.vote.done); E.vote(S, 3, 0, 0); assert(S.vote.done && S.vote.okT && !S.vote.okA && S.players[0].jokers === 2.5);
S = voteGame(2, { t: 1 }); E.vote(S, 1, 0, 1); assert(S.vote.done && !S.vote.okT && S.players[0].jokers === 2, 'zu zweit muss die andere Person zustimmen');
S = voteGame(4, { a: 1 }); E.vote(S, 1, 0, 1); E.setOn(S, 2, false); E.setOn(S, 3, false); assert(S.vote.done && S.vote.okA, 'Abwesende blockieren nicht');
S = voteGame(4, { a: 1 }); E.vote(S, 1, 0, 1); E.next(S); assert(S.phase === 'ready' && S.players[0].jokers === 2, 'fehlende Stimmen zählen als Nein');
assert(!E.place(S, S.cur, 0, 1990).ok && E.begin(S).ok && S.phase === 'place' && !E.begin(S).ok, 'erst nach Start');
S = mk(2); S.players[0].jokers = 3.5; assert(E.buy(S, 0).ok && S.players[0].jokers === .5 && S.phase === 'place' && sorted(S));
S = mk(2); E.skipSong(S, 0); assert(S.players[0].jokers === 1 && S.song === 5 && S.phase === 'place');
S = mk(2); E.place(S, 0, 0, 1970); E.setOn(S, 1, false); assert.equal(S.phase, 'reveal');
// Stapel: Sperre, Mischung, Abstände
{ const played = {}; SONGS.slice(0, 150).forEach((s, i) => (played[s[3]] = 1000 + i)); let de = 0, n = 0, dec3 = 0, art = 0;
  for (let k = 0; k < 200; k++) { const d = E.buildDeck(SONGS, 'alles', played, r).reverse(); assert.equal(new Set(d).size, SONGS.length);
    assert(d.slice(0, SONGS.length - 150).every((i) => !played[SONGS[i][3]])); assert.equal(SONGS[d[SONGS.length - 150]][3], SONGS[0][3], 'älteste Sperre zuerst zurück');
    const e = E.buildDeck(SONGS, 'alles', {}, r).reverse().slice(0, 60); de += e.filter((i) => SONGS[i][4]).length; n += 60;
    for (let i = 2; i < 60; i++) { const q = (x) => Math.floor(SONGS[e[x]][0] / 10); if (q(i) === q(i - 1) && q(i) === q(i - 2)) dec3++; if (e.slice(Math.max(0, i - 12), i).some((x) => SONGS[x][1] === SONGS[e[i]][1])) art++; } }
  assert(Math.abs(de / n - .3) < .03, 'deutsch ' + de / n); assert(dec3 === 0 && art === 0, dec3 + ' ' + art);
  const c = {}; for (let k = 0; k < 6000; k++) E.buildDeck(SONGS.slice(0, 60), 'ab', {}, r).slice(-10).forEach((i) => (c[i] = (c[i] || 0) + 1)); const v = Object.values(c); console.log('Häufigkeit je Song (soll 1000):', Math.min(...v), '-', Math.max(...v)); }
let games = 0;
for (let g = 0; g < 1000; g++) {
  const n = 1 + Math.floor(r() * 8), mix = ['alles', 'deutsch', 'bis1999', 'ab2000', 'international'][g % 5];
  const S = E.newGame(SONGS, Array.from({ length: n }, (_, i) => 'P' + i), { goal: [5, 7, 10, 15][g % 4], mix }, r); const total = E.pool(SONGS, mix).length; let steps = 0;
  const pin = (line) => { const y = 1954 + Math.floor(r() * 70), Y = line.map((c) => SONGS[c][0]); let s = Y.filter((q) => q < y).length; if (Y.includes(y) && r() < .5) s = Y.filter((q) => q <= y).length; return [s, y]; };
  while (S.phase !== 'over') {
    assert(++steps < 20000); const i = S.cur, q = r();
    if (q < 0.02 && S.players.length < 10) E.join(S, 'neu'); if (q > 0.98) { const k = Math.floor(r() * S.players.length); E.setOn(S, k, !S.players[k].on); }
    if (S.phase === 'ready') { if (!S.players[i].on) E.skipTurn(S); else assert(E.begin(S).ok); }
    else if (S.phase === 'place') { if (!S.players[i].on) { E.skipTurn(S); continue; } if (r() < .1) E.skipSong(S, i); if (r() < .3) E.buy(S, i); if (S.phase === 'place') assert(E.place(S, i, ...pin(S.players[i].line), { t: r() < .4, a: r() < .4 }).ok); }
    else if (S.phase === 'object') { const w = E.view(S, 0).waiting; assert(w.length, 'hängt'); const p = w[Math.floor(r() * w.length)]; if (r() < .4) E.object(S, p, ...pin(S.players[i].line)); else E.pass(S, p); }
    else { E.view(S, 0).voting.forEach((p) => { if (r() < .9) E.vote(S, p, r() < .8, r() < .8); }); E.next(S); }
    assert(sorted(S)); assert(S.players.every((p) => p.jokers >= 0 && p.jokers <= 5 && Number.isInteger(p.jokers * 2)));
    const held = S.players.flatMap((p) => p.line); assert.equal(new Set(held).size, held.length); assert(held.length + S.deck.length <= total);
  } games++;
}
console.log('OK:', games, 'Partien |', SONGS.length, 'Songs,', SONGS.filter((s) => s[4]).length, 'deutsch,', SONGS.filter((s) => !s[4]).length, 'international');
