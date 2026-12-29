/* Spielregeln von Plattenjahr. Läuft nur beim Host, ohne Oberfläche und Netz, daher in Node testbar. */
(function (root) {
  const MAX_JOKER = 5, START_JOKER = 2;
  const year = (S, i) => S.songs[i][0];
  const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const fits = (S, line, slot, y) => (slot === 0 || year(S, line[slot - 1]) <= y) && (slot === line.length || y <= year(S, line[slot]));
  const insert = (S, p, card) => { const y = year(S, card); let i = 0; while (i < p.line.length && year(S, p.line[i]) <= y) i++; p.line.splice(i, 0, card); };
  const gain = (p, n = 1) => { if (p.jokers >= MAX_JOKER) return false; p.jokers = Math.min(MAX_JOKER, p.jokers + n); return true; };
  const ok = { ok: true }, no = (reason) => ({ ok: false, reason });

  const FILTER = { alles: () => true, deutsch: (s) => s[4], international: (s) => !s[4], bis1999: (s) => s[0] < 2000, ab2000: (s) => s[0] >= 2000 };
  function pool(songs, mix) { const f = FILTER[mix] || FILTER.alles; return songs.map((s, i) => i).filter((i) => f(songs[i])); }

  /* Stapel bauen. Gemischt wird fair (Fisher-Yates), danach wird nur die Reihenfolge entzerrt:
     - gesperrte (kürzlich gespielte) Songs kommen ganz ans Ende, die ältesten zuerst
     - derselbe Interpret frühestens nach 12 Karten, nicht dreimal dasselbe Jahrzehnt am Stück
     - "alles" hält rund 30 % deutsche Songs, unabhängig davon, wie groß die Liste ist */
  function buildDeck(songs, mix, played, r) {
    const p = played || {}, all = pool(songs, mix), id = (i) => songs[i][3];
    const order = spread(songs, shuffle(all.filter((i) => !p[id(i)]), r), mix || 'alles', r);
    const old = all.filter((i) => p[id(i)]).sort((a, b) => p[id(a)] - p[id(b)]);
    return order.concat(old).reverse(); // gezogen wird vom Ende
  }
  function spread(songs, cards, mix, r) {
    const out = [], dec = (i) => Math.floor(songs[i][0] / 10), solo = (i) => songs[i][1].split(/ & |, /)[0];
    while (cards.length) {
      const wantDe = mix === 'alles' ? r() < 0.3 : null, last = out.slice(-12).map(solo), d = out.slice(-2).map(dec);
      const good = (i, lvl) => (lvl > 2 || !last.includes(solo(i))) && (lvl > 1 || d.length < 2 || d[0] !== d[1] || dec(i) !== d[0]) && (lvl > 0 || wantDe === null || !!songs[i][4] === wantDe);
      let k = -1; for (let lvl = 0; k < 0; lvl++) k = cards.findIndex((i) => good(i, lvl));
      out.push(cards.splice(k, 1)[0]);
    }
    return out;
  }
  function newPlayer(S, name) { return { name, jokers: START_JOKER, line: [S.deck.pop()], on: true }; }
  function newGame(songs, names, opt, r) {
    const S = { songs, goal: opt.goal || 10, deck: buildDeck(songs, opt.mix, opt.played, r), players: [], cur: 0, round: 0, phase: 'ready' };
    names.forEach((n) => S.players.push(newPlayer(S, n)));
    S.cur = Math.floor(r() * names.length);
    draw(S, 'ready');
    return S;
  }
  /* Phasen: ready (warten auf Start) -> place -> object -> reveal (mit Abstimmung) -> ready ... -> over */
  function draw(S, phase) {
    S.slot = null; S.guess = null; S.objections = []; S.passed = []; S.result = null; S.vote = null; S.know = null;
    if (!S.deck.length) { S.song = null; return finish(S); }
    S.song = S.deck.pop(); S.round++; S.phase = phase;
  }
  function begin(S) { if (S.phase !== 'ready') return no('Die Runde läuft schon.'); S.phase = 'place'; return ok; }
  function finish(S) {
    const m = Math.max(...S.players.map((p) => p.line.length));
    S.winners = S.players.map((p, i) => i).filter((i) => S.players[i].line.length === m);
    S.phase = 'over';
  }
  const freeSlots = (S) => S.players[S.cur].line.length + 1 - 1 - S.objections.length;
  const canObject = (S, i) => S.phase === 'object' && i !== S.cur && !!S.players[i] && S.players[i].on && S.players[i].jokers >= 1 && !S.passed.includes(i) && !S.objections.some((o) => o.p === i);
  function checkDone(S) { if (S.phase === 'object' && (freeSlots(S) < 1 || !S.players.some((p, i) => canObject(S, i)))) reveal(S); }

  /* Das Jahr des Pins muss zur Lücke passen */
  const yearOk = (S, slot, y) => Number.isInteger(y) && y > 1900 && y < 2100 && fits(S, S.players[S.cur].line, slot, y);
  const slotOk = (S, slot) => Number.isInteger(slot) && slot >= 0 && slot <= S.players[S.cur].line.length;
  function place(S, i, slot, guess, know) {
    if (S.phase !== 'place' || i !== S.cur) return no('Du bist gerade nicht dran.');
    if (!slotOk(S, slot) || !yearOk(S, slot, guess)) return no('Diese Stelle gibt es nicht.');
    S.slot = slot; S.guess = guess; S.know = { t: !!(know && know.t), a: !!(know && know.a) }; S.phase = 'object';
    checkDone(S); return ok;
  }
  function object(S, i, slot, guess) {
    if (!canObject(S, i)) return no('Einspruch ist gerade nicht möglich.');
    if (!slotOk(S, slot) || !yearOk(S, slot, guess)) return no('Diese Stelle gibt es nicht.');
    if (slot === S.slot || S.objections.some((o) => o.slot === slot)) return no('Diese Stelle ist schon belegt.');
    S.players[i].jokers--; S.objections.push({ p: i, slot, y: guess }); checkDone(S); return ok;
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
    S.phase = 'reveal';
    if (S.know && (S.know.t || S.know.a)) { S.vote = { t: S.know.t, a: S.know.a, by: {}, done: false, okT: false, okA: false, got: 0 }; countVote(S); }
    return ok;
  }
  /* Abstimmung über Titel und Interpret: Alle anderen stimmen ab, höchstens eine Person darf dagegen sein. */
  const voters = (S) => S.players.map((p, i) => i).filter((i) => i !== S.cur && (S.players[i].on || S.vote.by[i]));
  const need = (n) => (n <= 0 ? 0 : Math.max(1, n - 1));
  const canVote = (S, i) => S.phase === 'reveal' && !!S.vote && !S.vote.done && i !== S.cur && !!S.players[i] && !S.vote.by[i];
  function vote(S, i, t, a) {
    if (!canVote(S, i)) return no('Gerade gibt es nichts abzustimmen.');
    S.vote.by[i] = { t: S.vote.t && !!t, a: S.vote.a && !!a }; countVote(S); return ok;
  }
  function countVote(S, force) {
    const v = S.vote; if (!v || v.done) return; const w = voters(S);
    if (!force && w.some((i) => !v.by[i])) return;
    const n = need(w.length), yes = (k) => w.filter((i) => v.by[i] && v.by[i][k]).length;
    v.okT = v.t && yes('t') >= n; v.okA = v.a && yes('a') >= n; v.done = true;
    v.got = (v.okT ? 0.5 : 0) + (v.okA ? 0.5 : 0); if (v.got) gain(S.players[S.cur], v.got);
  }
  function next(S) {
    if (S.phase !== 'reveal') return no('Noch nicht aufgedeckt.');
    countVote(S, true); // wer nicht abgestimmt hat, zählt als Nein
    if (S.players.some((p) => p.line.length >= S.goal)) { finish(S); return ok; }
    advance(S); return ok;
  }
  function advance(S) {
    const n = S.players.length; let k = S.cur;
    for (let j = 0; j < n; j++) { k = (k + 1) % n; if (S.players[k].on) break; }
    S.cur = k; draw(S, 'ready');
  }
  function skipSong(S, i) {
    if (S.phase !== 'place' || i !== S.cur) return no('Du bist gerade nicht dran.');
    if (S.players[i].jokers < 1) return no('Dafür brauchst du 1 Joker.');
    S.players[i].jokers--; draw(S, 'place'); return ok;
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
  function replace(S) { if (S.phase !== 'place') return no('Zu spät zum Tauschen.'); draw(S, 'place'); return ok; }
  /* Abwesende Person überspringen */
  function skipTurn(S) { if (S.phase === 'over') return no('Vorbei.'); if (S.phase === 'reveal') return next(S); advance(S); return ok; }
  function join(S, name) { if (S.phase === 'over' || !S.deck.length) return -1; S.players.push(newPlayer(S, name)); return S.players.length - 1; }
  function setOn(S, i, on) { S.players[i].on = on; if (!on) { checkDone(S); if (S.phase === 'reveal') countVote(S); } }

  const card = (S, i) => S.songs[i].slice(0, 3);
  /* Öffentliche Sicht: Der laufende Song ist bis zum Aufdecken nicht enthalten. */
  function view(S, me) {
    const open = S.phase === 'reveal' || S.phase === 'over';
    return {
      me, goal: S.goal, cur: S.cur, phase: S.phase, round: S.round, left: S.deck.length, slot: S.slot, know: S.know,
      players: S.players.map((p) => ({ name: p.name, jokers: p.jokers, on: p.on, line: p.line.map((i) => card(S, i)) })),
      objections: S.objections, waiting: S.players.map((p, i) => i).filter((i) => canObject(S, i)),
      result: S.result, song: open && S.song != null ? card(S, S.song) : null, guess: S.guess,
      vote: S.vote ? { ...S.vote, need: need(voters(S).length), of: voters(S).length } : null, voting: S.players.map((p, i) => i).filter((i) => canVote(S, i) && S.players[i].on),
      before: open && S.before ? S.before.map((i) => card(S, i)) : null, winners: S.winners || null
    };
  }
  const E = { newGame, begin, place, object, pass, reveal, vote, buildDeck, next, skipSong, buy, replace, skipTurn, join, setOn, view, pool, fits, canObject, MAX_JOKER };
  if (typeof module !== 'undefined' && module.exports) module.exports = E; else root.Engine = E;
})(typeof self !== 'undefined' ? self : this);
