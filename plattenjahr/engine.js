/* Spielregeln von Plattenjahr. Läuft nur beim Host, ohne Oberfläche und Netz, daher in Node testbar. */
(function (root) {
  const MAX_JOKER = 5, START_JOKER = 2;
  const year = (S, i) => S.songs[i][0];
  const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const fits = (S, line, slot, y) => (slot === 0 || year(S, line[slot - 1]) <= y) && (slot === line.length || y <= year(S, line[slot]));
  const insert = (S, p, card) => { const y = year(S, card); let i = 0; while (i < p.line.length && year(S, p.line[i]) <= y) i++; p.line.splice(i, 0, card); };
  const gain = (p) => { if (p.jokers < MAX_JOKER) { p.jokers++; return true; } return false; };
  const ok = { ok: true }, no = (reason) => ({ ok: false, reason });

  function pool(songs, mix) {
    const f = { alles: () => true, deutsch: (s) => s[4], bis1999: (s) => s[0] < 2000, ab2000: (s) => s[0] >= 2000 }[mix] || (() => true);
    return songs.map((s, i) => i).filter((i) => f(songs[i]));
  }
  function newPlayer(S, name) { return { name, jokers: START_JOKER, line: [S.deck.pop()], on: true }; }
  function newGame(songs, names, opt, r) {
    const S = { songs, goal: opt.goal || 10, deck: shuffle(pool(songs, opt.mix), r), players: [], cur: 0, round: 0, phase: 'place' };
    names.forEach((n) => S.players.push(newPlayer(S, n)));
    S.cur = Math.floor(r() * names.length);
    draw(S);
    return S;
  }
  function draw(S) {
    S.slot = null; S.guess = null; S.objections = []; S.passed = []; S.result = null; S.claimed = false;
    if (!S.deck.length) { S.song = null; return finish(S); }
    S.song = S.deck.pop(); S.round++; S.phase = 'place';
  }
  function finish(S) {
    const m = Math.max(...S.players.map((p) => p.line.length));
    S.winners = S.players.map((p, i) => i).filter((i) => S.players[i].line.length === m);
    S.phase = 'over';
  }
  const freeSlots = (S) => S.players[S.cur].line.length + 1 - 1 - S.objections.length;
  const canObject = (S, i) => S.phase === 'object' && i !== S.cur && !!S.players[i] && S.players[i].on && S.players[i].jokers > 0 && !S.passed.includes(i) && !S.objections.some((o) => o.p === i);
  function checkDone(S) { if (S.phase === 'object' && (freeSlots(S) < 1 || !S.players.some((p, i) => canObject(S, i)))) reveal(S); }

  function place(S, i, slot, guess) {
    if (S.phase !== 'place' || i !== S.cur) return no('Du bist gerade nicht dran.');
    if (!Number.isInteger(slot) || slot < 0 || slot > S.players[i].line.length) return no('Diese Stelle gibt es nicht.');
    S.slot = slot; S.guess = Number.isInteger(guess) && guess > 1900 && guess < 2100 ? guess : null; S.phase = 'object';
    checkDone(S); return ok;
  }
  function object(S, i, slot) {
    if (!canObject(S, i)) return no('Einspruch ist gerade nicht möglich.');
    if (!Number.isInteger(slot) || slot < 0 || slot > S.players[S.cur].line.length) return no('Diese Stelle gibt es nicht.');
    if (slot === S.slot || S.objections.some((o) => o.slot === slot)) return no('Diese Stelle ist schon belegt.');
    S.players[i].jokers--; S.objections.push({ p: i, slot }); checkDone(S); return ok;
  }
  function pass(S, i) {
    if (!canObject(S, i)) return no('Gerade nichts zu entscheiden.');
    S.passed.push(i); checkDone(S); return ok;
  }
  function reveal(S) {
    if (S.phase !== 'object') return no('Noch nicht so weit.');
    const c = S.players[S.cur], y = year(S, S.song), right = fits(S, c.line, S.slot, y);
    const obj = right ? null : S.objections.find((o) => fits(S, c.line, o.slot, y));
    const exact = S.guess === y && gain(c);
    const to = right ? S.cur : obj ? obj.p : -1;
    S.before = c.line.slice();
    if (to >= 0) insert(S, S.players[to], S.song);
    S.result = { right, to, exact, hit: S.guess === y };
    S.phase = 'reveal'; return ok;
  }
  function claim(S, i) {
    if (S.phase !== 'reveal' || i !== S.cur || S.claimed) return no('Das geht nur einmal pro eigenem Zug.');
    S.claimed = true; gain(S.players[i]); return ok;
  }
  function next(S) {
    if (S.phase !== 'reveal') return no('Noch nicht aufgedeckt.');
    if (S.players.some((p) => p.line.length >= S.goal)) { finish(S); return ok; }
    advance(S); return ok;
  }
  function advance(S) {
    const n = S.players.length; let k = S.cur;
    for (let j = 0; j < n; j++) { k = (k + 1) % n; if (S.players[k].on) break; }
    S.cur = k; draw(S);
  }
  function skipSong(S, i) {
    if (S.phase !== 'place' || i !== S.cur) return no('Du bist gerade nicht dran.');
    if (S.players[i].jokers < 1) return no('Dafür brauchst du 1 Joker.');
    S.players[i].jokers--; draw(S); return ok;
  }
  function buy(S, i) {
    if (S.phase !== 'place' || i !== S.cur) return no('Du bist gerade nicht dran.');
    if (S.players[i].jokers < 3) return no('Dafür brauchst du 3 Joker.');
    if (!S.deck.length) return no('Es sind keine Karten mehr da.');
    S.players[i].jokers -= 3; insert(S, S.players[i], S.deck.pop());
    if (S.players[i].line.length >= S.goal) finish(S);
    return ok;
  }
  /* Song nicht abspielbar: kostenlos ersetzen, der Zug bleibt */
  function replace(S) { if (S.phase !== 'place') return no('Zu spät zum Tauschen.'); draw(S); return ok; }
  /* Abwesende Person überspringen */
  function skipTurn(S) { if (S.phase === 'over') return no('Vorbei.'); if (S.phase === 'reveal') return next(S); advance(S); return ok; }
  function join(S, name) { if (S.phase === 'over' || !S.deck.length) return -1; S.players.push(newPlayer(S, name)); return S.players.length - 1; }
  function setOn(S, i, on) { S.players[i].on = on; if (!on) checkDone(S); }

  const card = (S, i) => S.songs[i].slice(0, 3);
  /* Öffentliche Sicht: Der laufende Song ist bis zum Aufdecken nicht enthalten. */
  function view(S, me) {
    const open = S.phase === 'reveal' || S.phase === 'over';
    return {
      me, goal: S.goal, cur: S.cur, phase: S.phase, round: S.round, left: S.deck.length, slot: S.slot, claimed: S.claimed,
      players: S.players.map((p) => ({ name: p.name, jokers: p.jokers, on: p.on, line: p.line.map((i) => card(S, i)) })),
      objections: S.objections, waiting: S.players.map((p, i) => i).filter((i) => canObject(S, i)),
      result: S.result, song: open && S.song != null ? card(S, S.song) : null, guess: open ? S.guess : null,
      before: open && S.before ? S.before.map((i) => card(S, i)) : null, winners: S.winners || null
    };
  }
  const E = { newGame, place, object, pass, reveal, claim, next, skipSong, buy, replace, skipTurn, join, setOn, view, pool, fits, canObject, MAX_JOKER };
  if (typeof module !== 'undefined' && module.exports) module.exports = E; else root.Engine = E;
})(typeof self !== 'undefined' ? self : this);
