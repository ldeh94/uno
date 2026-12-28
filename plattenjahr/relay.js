/* Ausweichweg, wenn sich Handys nicht direkt verbinden können (z. B. WLAN mit Geräte-Trennung).
   Nachrichten laufen über öffentliche MQTT-Vermittler, verschlüsselt mit einem Schlüssel aus dem Raumcode. */
(function (root) {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const BROKER = ['wss://mqtt.eclipseprojects.io:443/mqtt', 'wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  const str = (s) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const packet = (typ, body) => { let n = body.length; const l = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; l.push(b); } while (n); const o = new Uint8Array(1 + l.length + body.length); o[0] = typ; o.set(l, 1); o.set(body, 1 + l.length); return o; };
  /* Kleiner MQTT-3.1.1-Client: verbinden, ein Thema abonnieren, senden (QoS 0) */
  function mqtt(url, topic, on) {
    const ws = new WebSocket(url, 'mqtt'); ws.binaryType = 'arraybuffer';
    let buf = new Uint8Array(0), ping, zu = false, last = Date.now();
    const ende = () => { if (zu) return; zu = true; clearInterval(ping); try { ws.close(); } catch (e) { /* egal */ } on.close(); };
    ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 40, ...str('pj' + Math.random().toString(36).slice(2, 14))]));
    ws.onclose = ws.onerror = ende;
    ws.onmessage = (e) => {
      last = Date.now(); const a = new Uint8Array(e.data), b = new Uint8Array(buf.length + a.length); b.set(buf); b.set(a, buf.length); buf = b;
      for (;;) {
        if (buf.length < 2) return; let i = 1, n = 0, m = 1, c;
        do { if (i >= buf.length) return; c = buf[i++]; n += (c & 127) * m; m *= 128; } while (c & 128);
        if (buf.length < i + n) return; const t = buf[0] >> 4, p = buf.slice(i, i + n); buf = buf.slice(i + n);
        if (t === 2) { if (p[1]) return ende(); ws.send(packet(0x82, [0, 1, ...str(topic), 0])); ping = setInterval(() => { if (Date.now() - last > 50000) return ende(); if (ws.readyState === 1) ws.send(packet(0xC0, [])); }, 18000); }
        if (t === 9) { if (p[2] === 128) return ende(); on.open(); }
        if (t === 3) on.data(p.slice(2 + p[0] * 256 + p[1]));
      }
    };
    return { send(top, bytes) { if (!zu && ws.readyState === 1) ws.send(packet(0x30, [...str(top), ...bytes])); }, close: ende };
  }
  async function schluessel(code) {
    const k = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
    const b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('plattenjahr-v1'), iterations: 60000 }, k, 384));
    return { topic: 'plattenjahr/1/' + [...b.slice(32)].map((x) => x.toString(16).padStart(2, '0')).join(''), key: await crypto.subtle.importKey('raw', b.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']) };
  }
  async function zu(key, o) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(o)))), r = new Uint8Array(12 + c.length); r.set(iv); r.set(c, 12); return r; }
  async function auf(key, b) { try { return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)))); } catch (e) { return null; } }
  /* Reihenfolge erhalten, obwohl Verschlüsseln asynchron ist */
  const kette = () => { let p = Promise.resolve(); return (f) => (p = p.then(f).catch(() => {})); };
  const ereignis = () => { const h = {}; return { on(t, f) { (h[t] = h[t] || []).push(f); return this; }, ruf(t, x) { (h[t] || []).forEach((f) => f(x)); } }; };

  /* Host: nimmt auf allen Vermittlern an. cb.verbindung(conn) liefert ein Objekt wie bei PeerJS. */
  function host(code, cb, urls) {
    let aus = false; const links = [], offen = new Set();
    schluessel(code).then(({ topic, key }) => {
      const starte = (url) => {
        if (aus) return; const leute = {}, rein = kette(), raus = kette();
        const m = mqtt(url, topic + '/h', {
          open() { offen.add(url); cb.offen(true); },
          close() { offen.delete(url); cb.offen(offen.size > 0); Object.values(leute).forEach((c) => c.weg()); const i = links.indexOf(m); if (i >= 0) links.splice(i, 1); if (!aus) setTimeout(() => starte(url), 4000); },
          data(b) { rein(async () => {
            const o = await auf(key, b); if (!o || !/^[a-z0-9]{8,20}$/.test(o.von) || aus) return; let c = leute[o.von];
            if (!c) { if (o.m && o.m.t !== 'hallo') return; const ev = ereignis(); c = leute[o.von] = { open: true, relay: true, on: ev.on, ruf: ev.ruf,
              send(x) { raus(async () => m.send(topic + '/' + o.von, await zu(key, x))); }, close() { delete leute[o.von]; this.open = false; }, weg() { if (!this.open) return; this.open = false; delete leute[o.von]; ev.ruf('close'); } }; cb.verbindung(c); }
            c.ruf('data', o.m);
          }); }
        }); links.push(m);
      };
      (urls || BROKER).forEach(starte);
    });
    return { close() { aus = true; links.slice().forEach((m) => m.close()); } };
  }
  /* Gast: ein Vermittler pro Verbindung, nr wählt welcher */
  function gast(code, nr, urls) {
    const ev = ereignis(), ich = Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => (x % 36).toString(36)).join(''), rein = kette(), raus = kette(), l = urls || BROKER;
    const c = { open: false, relay: true, on: ev.on, send() {}, close() { this.aus = true; if (this.m) this.m.close(); } };
    schluessel(code).then(({ topic, key }) => {
      if (c.aus) return;
      c.m = mqtt(l[nr % l.length], topic + '/' + ich, { open() { c.open = true; c.send = (x) => raus(async () => c.m.send(topic + '/h', await zu(key, { von: ich, m: x }))); ev.ruf('open'); },
        close() { c.open = false; if (!c.aus) ev.ruf('close'); }, data(b) { rein(async () => { const o = await auf(key, b); if (o && !c.aus) ev.ruf('data', o); }); } });
    });
    return c;
  }
  root.Relay = { host, gast, anzahl: BROKER.length };
})(self);
