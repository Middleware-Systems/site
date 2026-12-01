/* Active Athlete — the store's one script. Everything works without it (forms post, links go); it adds the light that
   follows the sun, the bag drawer, the leap into the bag, instant search, filters and live checkout totals. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var root = document.documentElement;
  var BASE = root.dataset.base || "/";          /* "/" in the store; the preview copy at middlewaresy.com sets its own */
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  function setCookie(k, v) { try { document.cookie = k + "=" + encodeURIComponent(v) + "; Path=" + BASE + "; Max-Age=31536000; SameSite=Lax"; } catch (e) {} }
  function post(url, data, json) {
    var body = new URLSearchParams();
    Object.keys(data || {}).forEach(function (k) { body.append(k, data[k]); });
    return fetch(url, { method: "POST", body: body, credentials: "same-origin",
      headers: { "Accept": "application/json", "Content-Type": "application/x-www-form-urlencoded" } })
      .then(function (r) { return r.json().then(function (j) { j._status = r.status; return j; }); });
  }
  var toastT;
  function toast(msg) {
    var t = $("#toast"); if (!t) return;
    t.textContent = msg; t.classList.add("on"); clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove("on"); }, 2600);
  }

  /* ------------------------------------------------------------ the logo settles once the page scrolls (30 Nov 2026) */
  var scrolledQ = false;
  function scrolled() { scrolledQ = false; if ((window.scrollY > 24) !== root.hasAttribute("data-scrolled")) root.toggleAttribute("data-scrolled", window.scrollY > 24); }
  scrolled();
  window.addEventListener("scroll", function () { if (!scrolledQ) { scrolledQ = true; requestAnimationFrame(scrolled); } }, { passive: true });

  /* the logo docks (30 Nov 2026): on the home page the header's logo starts over the hero's own slot, large, and travels
     into the header as the page scrolls; its colour goes from the hero's light to the header's ink on the way */
  var heroLogo = $("#hero-logo"), headLogo = $(".head .logo"), D = null, dockQ = false;
  var canMix = window.CSS && CSS.supports && CSS.supports("color", "color-mix(in srgb, red 50%, blue)");
  function dockMeasure() {
    headLogo.style.transform = "none";
    var s = window.scrollY, h = headLogo.getBoundingClientRect(), head = $(".head").getBoundingClientRect(), slot = heroLogo.getBoundingClientRect();
    var bar = $(".topbar");
    D = { left: h.left, w: h.width, off: h.top - head.top, bar: bar ? bar.getBoundingClientRect().height : 0,
          slotTop: slot.top + s, slotLeft: slot.left, slotW: slot.width };
    dock();
  }
  function dock() {
    dockQ = false;
    if (!D) return;
    var s = window.scrollY, nat = Math.max(0, D.bar - s) + D.off;      // where the header's logo sits on screen now
    var p = Math.min(1, Math.max(0, s / Math.max(1, D.slotTop - D.off))), e = p * p * (3 - 2 * p);
    var top = (D.slotTop - s) * (1 - p) + nat * p, left = D.slotLeft * (1 - e) + D.left * e, sc = D.slotW / D.w * (1 - e) + e;
    headLogo.style.transform = p >= 1 ? "none" : "translate(" + (left - D.left).toFixed(1) + "px," + (top - nat).toFixed(1) + "px) scale(" + sc.toFixed(4) + ")";
    root.style.setProperty("--dock", (1 - e).toFixed(3));
    root.toggleAttribute("data-docked", p >= 1);
  }
  if (heroLogo && headLogo && !reduce && canMix) {
    root.classList.add("docking");
    dockMeasure();
    window.addEventListener("resize", dockMeasure);
    window.addEventListener("load", dockMeasure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(dockMeasure);
    window.addEventListener("scroll", function () { if (!dockQ) { dockQ = true; requestAnimationFrame(dock); } }, { passive: true });
  }

  /* ------------------------------------------------------------ the light */
  var L = {};
  try { L = JSON.parse($("#light-data").textContent); } catch (e) {}
  /* every city the page may switch to, [lat, lon, time zone, country] (app/light.py geo). Since 30 Nov 2026 the city may be
     in another of the brand's markets: every time the page says is that city's local time, and the hero shows its country. */
  var GEO = L.geo || { "London": [51.5074, -0.1278, "Europe/London", "uk"] };
  var city = GEO[L.city] ? L.city : "London", override = L.override || "auto", preview = null;
  var WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  /* until the shopper chooses, the country follows the browser's own time zone — nothing is stored for it */
  function cityForZone() {
    var z = ""; try { z = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {}
    for (var c in GEO) if (GEO[c][2] === z && GEO[c][4]) return c;   // the city its country opens on
    return null;
  }
  if (!/(?:^|; )aa_city=/.test(document.cookie)) { var zc = cityForZone(); if (zc) city = zc; }
  var FMT = {};
  function fmt(tz) {
    if (!FMT[tz]) FMT[tz] = {
      hm: new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }),
      parts: new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false }),
      zone: new Intl.DateTimeFormat("en-GB", { timeZone: tz, timeZoneName: "short" }) };
    return FMT[tz];
  }
  function tzOf(c) { return (GEO[c || city] || GEO.London)[2]; }
  function countryOf(c) { return (GEO[c || city] || GEO.London)[3]; }
  function localNow(ms, c) {
    var p = {}; fmt(tzOf(c)).parts.formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
    return { y: +p.year, m: +p.month - 1, d: +p.day, mins: (+p.hour % 24) * 60 + (+p.minute), wd: WD.indexOf(p.weekday) };
  }
  // each market's zone by its offset at that moment, named as Python names it (1 Dec 2026): a browser's own short name
  // differs by browser — Safari on an iPhone said "GMT+0" in London and "GMT+3" in Dar es Salaam
  var ZONES = { "Europe/London": { 0: "GMT", 60: "BST" }, "Europe/Paris": { 60: "CET", 120: "CEST" },
                "Europe/Athens": { 120: "EET", 180: "EEST" }, "Africa/Dar_es_Salaam": { 180: "EAT" } };
  function zoneName(ms) {
    var u = localNow(ms), m = Math.floor(ms / 60000) * 60000;
    var off = Math.round((Date.UTC(u.y, u.m, u.d, 0, u.mins) - m) / 60000), n = (ZONES[tzOf()] || {})[off];
    if (n) return n;
    var z = ""; fmt(tzOf()).zone.formatToParts(new Date(ms)).forEach(function (x) { if (x.type === "timeZoneName") z = x.value; });
    return z;
  }
  function hm(ms) { return ms ? fmt(tzOf()).hm.format(new Date(ms)) : "—"; }
  function dur(s) { var m = Math.floor(s / 60), h = Math.floor(m / 60); m = m % 60; return h ? h + " h " + (m < 10 ? "0" : "") + m + " min" : m + " min"; }
  function sunState(ms) {
    var c = GEO[city] || GEO.London, u = localNow(ms);
    var ev = AASun.day(u.y, u.m, u.d, c[0], c[1]);
    var tm = AASun.day(u.y, u.m, u.d + 1, c[0], c[1]);
    var ph = AASun.phase(ms, c[0], c[1]), line;
    if (ph === "night") {
      var fl = ms < ev.first_light ? ev.first_light : tm.first_light, sr = ms < ev.sunrise ? ev.sunrise : tm.sunrise;
      line = "Dark in " + city + ". " + (ms < ev.first_light ? "First light" : "Tomorrow: first light") + " <b>" + hm(fl) + "</b>, sunrise " + hm(sr) + ".";
    } else if (ph === "dawn") {
      line = ms < ev.sunrise ? "First light in " + city + ". Sunrise <b>" + hm(ev.sunrise) + "</b>."
        : "Sun up in " + city + " since " + hm(ev.sunrise) + ". <b>" + dur((ev.sunset - ev.sunrise) / 1000) + "</b> of daylight today.";
    } else if (ph === "day") {
      line = "Sunset in " + city + " " + hm(ev.sunset) + ". <b>" + dur((ev.sunset - ms) / 1000) + "</b> of light left.";
    } else {
      line = ms < ev.sunset ? "Last light in " + city + ". Sunset <b>" + hm(ev.sunset) + "</b>, dark by " + hm(ev.last_light) + "."
        : "The sun set at " + hm(ev.sunset) + ". Last light until <b>" + hm(ev.last_light) + "</b>.";
    }
    return { phase: ph, line: line, ev: ev, mins: u.mins, ms: ms };
  }
  function minsOf(ms) { return ms ? localNow(ms).mins : 0; }
  /* what the line says at a time the shopper has dragged the sun to */
  function previewLine(st) {
    var t = "<b>" + hm(st.ms) + "</b> in " + city + ". ", ev = st.ev, ms = st.ms;
    if (st.phase === "day") return t + dur((ev.sunset - ms) / 1000) + " of light left, sunset " + hm(ev.sunset) + ".";
    if (st.phase === "dawn") return t + (ms < ev.sunrise ? "First light. Sunrise " + hm(ev.sunrise) + "." : "The sun is up; the day has " + dur((ev.sunset - ev.sunrise) / 1000) + ".");
    if (st.phase === "dusk") return t + (ms < ev.sunset ? "Low sun. Sunset " + hm(ev.sunset) + "." : "Last light, dark by " + hm(ev.last_light) + ".");
    return t + "Dark. " + (ms < ev.first_light ? "First light " + hm(ev.first_light) + "." : "The sun set at " + hm(ev.sunset) + ".");
  }
  function arcY(e) { return AASun.arcY(e); }

  var heroLoaded = {};
  function showScene(ph) {
    var cc = countryOf();
    $$("#scene picture").forEach(function (pic) {
      var on = pic.dataset.phase === ph && (pic.dataset.country || "uk") === cc, k = cc + "-" + ph;
      if (on && !heroLoaded[k]) {
        heroLoaded[k] = 1;
        $$("[data-srcset]", pic).forEach(function (el) { el.srcset = el.dataset.srcset; });
        $$("[data-src]", pic).forEach(function (el) { el.src = el.dataset.src; });
      }
      var im = $("img", pic); if (im && im.dataset.alt) im.alt = on ? im.dataset.alt : "";
      pic.classList.toggle("on", on);
    });
  }
  function apply(st, isPreview) {
    var theme = override === "day" || override === "night" ? override : (st.phase === "day" ? "day" : "night");
    if (isPreview) theme = st.phase === "day" ? "day" : "night";
    root.dataset.phase = st.phase; root.dataset.theme = theme;
    var meta = $('meta[name="theme-color"]'); if (meta) meta.content = theme === "night" ? "#0B0B0A" : "#E8E6E2";
    showScene(st.phase);
    var line = $("#light-line");
    if (line) line.innerHTML = isPreview ? previewLine(st) : st.line;
    var sun = $("#sun"), scrub = $("#scrub"), c = GEO[city] || GEO.London;
    if (sun) {
      var elev = AASun.elevation(st.ms, c[0], c[1]);
      sun.style.setProperty("--x", (st.mins / 14.4).toFixed(2));
      sun.style.setProperty("--y", (arcY(elev) / 1.6).toFixed(2));
      sun.classList.toggle("edge", elev < -0.833 && elev >= -6);
      sun.classList.toggle("down", elev < -6);
    }
    var dl = $("#dayline");
    if (dl) {
      dl.style.setProperty("--now", (st.mins / 14.4).toFixed(2));
      ["first_light:fl", "sunrise:sr", "sunset:ss", "last_light:ll"].forEach(function (kv) {
        var k = kv.split(":"); if (st.ev[k[0]]) dl.style.setProperty("--" + k[1], (minsOf(st.ev[k[0]]) / 14.4).toFixed(2));
      });
    }
    var nt = $("#now-tick");
    if (nt) { nt.hidden = !isPreview; if (isPreview) nt.style.setProperty("--x", (localNow(Date.now()).mins / 14.4).toFixed(2)); }
    if (scrub && !isPreview) { scrub.value = st.mins; scrub.setAttribute("aria-valuetext", hm(st.ms) + ", " + st.phase); }
    if (!isPreview) selectEdit(st.phase, true);
    var when = $("#edit-when"); if (when) when.textContent = city + (isPreview ? " · at " + hm(st.ms) : " · now");
    var clock = $("#local-clock");
    if (clock) { $("b", clock).textContent = hm(Date.now()); $(".z", clock).textContent = zoneName(Date.now()); }
    /* every country's own time and light, on its button (a world clock, 30 Nov 2026) */
    $$("button[data-country]").forEach(function (b) {
      var c0 = null;
      for (var c in GEO) if (GEO[c][3] === b.dataset.country && GEO[c][4]) { c0 = c; break; }
      if (!c0) return;
      var now = Date.now(), t = fmt(GEO[c0][2]).hm.format(new Date(now)), ph = window.AASun ? AASun.phase(now, GEO[c0][0], GEO[c0][1]) : null;
      var tb = $("[data-ctime]", b), pb = $("[data-cphase]", b);
      if (tb) tb.textContent = t;
      if (pb && ph) pb.className = "ph-" + ph;
      b.setAttribute("aria-label", b.getAttribute("aria-label").split(", ")[0] + ", " + t + " there now");
    });
    if (!isPreview) onTime.forEach(function (f) { f(); });
  }
  var onTime = [];                               // what else keeps the chosen city's time (the week)
  function tick() { if (preview === null && window.AASun) apply(sunState(Date.now()), false); }
  if (window.AASun) { tick(); setInterval(tick, 60000); }

  var nowBtn = $("#now-btn");
  document.addEventListener("input", function (e) {
    var scrub = e.target; if (scrub.id !== "scrub") return;
    var now = Date.now(), u = localNow(now);
    var ms = now + (+scrub.value - u.mins) * 60000;
    preview = ms;
    var st = sunState(ms); st.mins = +scrub.value;
    apply(st, true);
    scrub.setAttribute("aria-valuetext", hm(ms) + ", " + st.phase);
    selectEdit(st.phase, false); editManual = false;
    if (nowBtn) nowBtn.hidden = false;
  });
  document.addEventListener("pointerdown", function (e) { var a = e.target.closest && e.target.closest(".sky-arc"); if (a) a.classList.add("dragging"); });
  document.addEventListener("pointerup", function () { $$(".sky-arc.dragging").forEach(function (a) { a.classList.remove("dragging"); }); });
  if (nowBtn) nowBtn.addEventListener("click", function () { preview = null; nowBtn.hidden = true; tick(); });
  var citySel = $("#light-city"), lastCity = {};
  function refreshSky() {
    fetch("/api/sky?city=" + encodeURIComponent(city), { headers: { Accept: "application/json" }, credentials: "same-origin" })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var a = $("#arc-slot");
        if (a && j.arc) a.innerHTML = j.arc;
        Object.keys(j.times || {}).forEach(function (ph) { var t = $('[data-t="' + ph + '"]'); if (t) t.textContent = j.times[ph]; });
        tick();
      }).catch(function () { tick(); });
  }
  function setCity(c, chosen) {
    if (!GEO[c]) return;
    city = c; lastCity[countryOf(c)] = c;
    if (chosen) setCookie("aa_city", city);
    preview = null; if (nowBtn) nowBtn.hidden = true;
    if (citySel) citySel.value = city;
    $$("button[data-country]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.country === countryOf())); });
    tick();
    if ($("#arc-slot")) refreshSky();
  }
  if (citySel) citySel.addEventListener("change", function () { setCity(citySel.value, true); });
  $$("button[data-country]").forEach(function (b) {
    b.addEventListener("click", function () {
      var cc = b.dataset.country, first = null;
      for (var c in GEO) if (GEO[c][3] === cc && GEO[c][4]) { first = c; break; }
      setCity(lastCity[cc] || first, true);
    });
  });
  if (city !== L.city) setCity(city, false);     // the browser's zone chose another country than the page was drawn for
  $$("[data-light]").forEach(function (b) {
    b.addEventListener("click", function () {
      override = b.dataset.light; setCookie("aa_light", override); root.dataset.override = override;
      $$("[data-light]").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      if (window.AASun) { preview = null; tick(); } else root.dataset.theme = override === "auto" ? root.dataset.theme : override;
    });
  });

  var editManual = false;
  function selectEdit(ph, auto) {
    if (auto && editManual) return;
    var tabs = $$("[data-edit]"); if (!tabs.length) return;
    tabs.forEach(function (t) { var on = t.dataset.edit === ph; t.setAttribute("aria-selected", on ? "true" : "false"); var p = $("#edit-" + t.dataset.edit); if (p) p.hidden = !on; });
    var title = $("#edit-title"), tab = $("#tab-" + ph); if (title && tab) title.textContent = tab.dataset.name || tab.textContent;
    var note = $("#edit-note"); if (note && tab) note.textContent = tab.dataset.note || "";
  }
  $$("[data-edit]").forEach(function (t) { t.addEventListener("click", function () { selectEdit(t.dataset.edit, false); editManual = true; }); });
  /* ------------------------------------------------------------ the kit list */
  function pickKit(i, focus) {
    $$("[data-kit-tab]").forEach(function (t) {
      var on = t.dataset.kitTab === String(i);
      t.setAttribute("aria-selected", on ? "true" : "false"); t.tabIndex = on ? 0 : -1;
      var panel = $("#kit-" + t.dataset.kitTab); if (panel) panel.hidden = !on;
      if (on && focus) t.focus();
    });
  }
  $$("[data-kit-tab]").forEach(function (t, n, all) {
    t.addEventListener("click", function () { pickKit(t.dataset.kitTab); });
    t.addEventListener("keydown", function (e) {
      var d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!d) return;
      e.preventDefault(); var to = all[(n + d + all.length) % all.length]; pickKit(to.dataset.kitTab, true);
    });
  });
  /* ------------------------------------------------------------ find your size (30 Nov 2026)
     The client: shoppers enter their measurements and get a recommended size, shown where and how to measure for that
     item. The first measurement decides; the others are read against the answer and said plainly. A number outside the
     chart is never guessed into a size: the page says the piece does not come in it. Kept on this device only if the
     shopper ticks the box. */
  var FIT = null;
  try { FIT = JSON.parse($("#fit-data").textContent); } catch (e) {}
  if (FIT && $("#fit-form")) (function () {
    var form = $("#fit-form"), out = $("#fit-out"), mine = $("#fit-mine"), remember = $("#fit-remember"), unit = "cm", KEY = "aa_fit";
    var M = FIT.measures, S = FIT.sizes, first = M[0], shown = null;
    var G = FIT.garment, way = "body", fgrid = $(".fit-grid");          // a garment you own, laid flat (30 Nov 2026)
    /* the answer is rewritten only when it changes: a field's blur must never replace the button being pressed */
    function put(html) { if (html !== shown) { out.innerHTML = html; shown = html; } clear(); }
    /* on a phone the answer is pinned to the foot of the finder: the field being typed in is moved clear of it */
    function clear() {
      var f = document.activeElement, d = $("#guide");
      if (!f || !form.contains(f) || !/INPUT|SELECT/.test(f.tagName) || !d || getComputedStyle(out).position !== "sticky") return;
      var o = out.getBoundingClientRect(), r = f.getBoundingClientRect();
      if (r.bottom > o.top - 8) d.scrollTop += r.bottom - o.top + 20;
    }
    form.addEventListener("focusin", function () { setTimeout(clear, 60); });
    function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
    function r1(x) { return Math.round(x * 10) / 10; }
    function inch(x) { return Math.round(x / 2.54 * 2) / 2; }
    function show(x, key) { return key === "shoe" ? "UK " + x : unit === "in" ? inch(x) + " in" : r1(x) + " cm"; }
    function span(sp, key) {
      if (key === "shoe") return "UK " + sp[0] + (sp[1] !== sp[0] ? "–" + sp[1] : "");
      if (sp[0] === sp[1]) return show(sp[0], key);
      return unit === "in" ? inch(sp[0]) + "–" + inch(sp[1]) + " in" : sp[0] + "–" + sp[1] + " cm";
    }
    function labelOf(key) { return M.filter(function (m) { return m.key === key; })[0].label; }
    function sizeFor(key, v) {
      if (FIT.point) {                           // a shoe: the smallest whose foot length takes yours — between sizes, the larger
        var fits = S.filter(function (s) { return s.spans[key][0] >= v - 0.05; });
        if (v < S[0].spans[key][0] - 1.0) return { below: S[0] };
        if (!fits.length) return { above: S[S.length - 1] };
        var hit = fits[0], prev = S[S.indexOf(hit) - 1];
        return { s: hit, gap: !!(prev && v > prev.spans[key][0] + 0.05 && v < hit.spans[key][0] - 0.05) ? prev : null };
      }
      var hits = S.filter(function (s) { var sp = s.spans[key]; return sp && v >= sp[0] && v <= sp[1]; });
      if (hits.length) return { s: hits[hits.length - 1], both: hits.length > 1 ? hits[0] : null };
      if (v < S[0].spans[key][0]) return { below: S[0] };
      if (v > S[S.length - 1].spans[key][1]) return { above: S[S.length - 1] };
      var next = S.filter(function (s) { return s.spans[key][0] > v; })[0];
      return { s: next, gap: S[S.indexOf(next) - 1] || null };
    }
    function read() {
      var vals = {}, bad = [];
      M.forEach(function (m) {
        var el = $("#fit-" + m.key); if (!el) return;
        var raw = String(el.value || "").trim().replace(",", ".");
        el.removeAttribute("aria-invalid");
        if (raw === "") return;
        var n = Number(raw), c = m.key === "shoe" ? n : (unit === "in" ? n * 2.54 : n);
        if (!isFinite(n) || c < m.sane[0] || c > m.sane[1]) { bad.push([m, raw]); el.setAttribute("aria-invalid", "true"); }
        else vals[m.key] = c;
      });
      return { vals: vals, bad: bad };
    }
    function readOwn() {
      var vals = {}, bad = [];
      (G ? G.measures : []).forEach(function (m) {
        var el = $("#fit-" + m.key); if (!el) return;
        var raw = String(el.value || "").trim().replace(",", ".");
        el.removeAttribute("aria-invalid");
        if (raw === "") return;
        var n = Number(raw), c = unit === "in" ? n * 2.54 : n;
        if (!isFinite(n) || c < 10 || c > 130) { bad.push([m, raw]); el.setAttribute("aria-invalid", "true"); }
        else vals[m.key] = c;
      });
      return { vals: vals, bad: bad };
    }
    function save(vals, own) {
      try {
        if (remember && remember.checked) {
          var prev = JSON.parse(localStorage.getItem(KEY) || "null") || {}, owns = prev.own || {};
          if (G) owns[G.word] = own || {};
          localStorage.setItem(KEY, JSON.stringify({ unit: unit, v: vals, own: owns }));
        } else localStorage.removeItem(KEY);
      } catch (e) {}
    }
    function diff(x, more, less) { return Math.abs(x) < 0.25 ? "the same" : show(Math.abs(x)) + " " + (x > 0 ? more : less); }
    function answerOwn(ro) {
      if (mine) mine.hidden = true;
      var Lm = G.measures, w = ro.vals.g_width, l = ro.vals.g_length;
      if (ro.bad.length) {
        put('<p class="fit-warn">Check the ' + esc(ro.bad[0][0].label.toLowerCase()) + ": " + esc(ro.bad[0][1]) + " is not a garment measurement in " +
            (unit === "in" ? "inches" : "centimetres") + ".</p>");
        return;
      }
      if (w == null) { put('<p class="fit-idle">Measure the ' + esc(Lm[0].label.toLowerCase()) + " of a " + esc(G.word) + " you own — the nearest size appears here.</p>"); return; }
      var rows = G.sizes.map(function (g) {
        var dw = g.width - w, dl = l == null ? null : g.length - l;
        return { g: g, dw: dw, dl: dl, score: Math.abs(dw) * 2 + (dl == null ? 0 : Math.abs(dl)) };
      });
      var ranked = rows.slice().sort(function (a, b) { return a.score - b.score; }), best = ranked[0], next = ranked[1];
      var table = '<table class="fit-cmp"><thead><tr><th>Size</th><th>' + esc(Lm[0].label) + "</th><th>" + esc(Lm[1].label) + "</th></tr></thead><tbody>" +
        rows.map(function (r) {
          return "<tr" + (r === best ? ' class="best"' : "") + "><th>" + esc(r.g.size) + "</th><td>" + show(r.g.width) + " · " + diff(r.dw, "wider", "narrower") +
            "</td><td>" + show(r.g.length) + (r.dl == null ? "" : " · " + diff(r.dl, "longer", "shorter")) + "</td></tr>";
        }).join("") + "</tbody></table>";
      if (Math.abs(best.dw) > 4) {
        put('<p class="fit-warn">Nothing in this range is within 4 cm of your ' + esc(G.word) + "’s " + esc(Lm[0].label.toLowerCase().replace(", laid flat", "")) +
            ": the nearest, " + esc(best.g.size) + ", is " + diff(best.dw, "wider", "narrower") + ".</p>" + table);
        return;
      }
      var notes = [];
      if (best.dl != null && Math.abs(best.dl) > 3) notes.push(esc(best.g.size) + " is " + diff(best.dl, "longer", "shorter") + " than yours.");
      if (next && next.score - best.score < 1) notes.push(esc(next.g.size) + " is almost as close — " + diff(next.dw, "wider", "narrower") + (next.dl == null ? "" : ", " + diff(next.dl, "longer", "shorter")) + ".");
      var btn = $('.sizes [data-size="' + best.g.size.replace(/"/g, "") + '"]');
      if (btn && btn.classList.contains("out")) notes.push(esc(best.g.size) + " is sold out in this colour — choose it to be emailed when it is back.");
      if (FIT.fit_note) notes.push("Fit: " + esc(FIT.fit_note));
      put('<div class="fit-ans"><div><p class="fit-k">Nearest to yours</p><p class="fit-size">' + esc(best.g.size) + '</p></div><div class="fit-why"><p>Yours: ' +
          show(w) + (l == null ? "" : " × " + show(l)) + ". Our " + esc(best.g.size) + ": " + show(best.g.width) + " × " + show(best.g.length) + " — " +
          diff(best.dw, "wider", "narrower") + (best.dl == null ? "" : ", " + diff(best.dl, "longer", "shorter")) + ".</p>" + table +
          (notes.length ? "<ul>" + notes.map(function (n) { return "<li>" + n + "</li>"; }).join("") + "</ul>" : "") +
          '<button type="button" class="btn" data-fit-choose="' + esc(best.g.size) + '">Choose ' + esc(best.g.size) + "</button></div></div>");
      if (mine) { mine.innerHTML = "From a " + esc(G.word) + " you own: <b>" + esc(best.g.size) + "</b>"; mine.hidden = false; }
    }
    function answer() {
      if (way === "own" && G) { var ro = readOwn(); save(read().vals, ro.vals); answerOwn(ro); return; }
      var rd = read(), vals = rd.vals;
      save(vals, readOwn().vals);
      if (mine) mine.hidden = true;
      if (rd.bad.length) {
        var b = rd.bad[0][0], lo = b.key === "shoe" ? b.sane[0] : (unit === "in" ? inch(b.sane[0]) : b.sane[0]), hi = b.key === "shoe" ? b.sane[1] : (unit === "in" ? inch(b.sane[1]) : b.sane[1]);
        put('<p class="fit-warn">Check your ' + esc(b.label.toLowerCase()) + ": " + esc(rd.bad[0][1]) + " is not a " + esc(b.label.toLowerCase()) +
          " measurement" + (b.key === "shoe" ? "" : " in " + (unit === "in" ? "inches" : "centimetres")) + " — we expect between " + lo + " and " + hi + ".</p>");
        return;
      }
      var v = vals[first.key];
      if (v == null) { put('<p class="fit-idle">Enter your ' + esc(first.label.toLowerCase()) + " — your size appears here.</p>"); return; }
      var r = sizeFor(first.key, v), notes = [];
      if (r.below || r.above) {
        var e = r.below || r.above;
        put('<p class="fit-warn">' + (r.below ? "Smaller" : "Larger") + " than our " + (r.below ? "smallest" : "largest") + " size. " +
          esc(first.label) + " " + show(v, first.key) + "; " + esc(e.size) + " is " + span(e.spans[first.key], first.key) + ". The " + esc(FIT.product) +
          " does not come in your size.</p>");
        return;
      }
      var s = r.s;
      if (!s.offered) {
        put('<p class="fit-warn">' + esc(first.label) + " " + show(v, first.key) + " is " + esc(s.size) + " (" + span(s.spans[first.key], first.key) +
          "), and the " + esc(FIT.product) + " does not come in " + esc(s.size) + " in this colour.</p>");
        return;
      }
      if (r.both) notes.push(show(v, first.key) + " is on the line between " + esc(r.both.size) + " and " + esc(s.size) + ": " + esc(s.size) + " gives more room, " + esc(r.both.size) + " a closer fit.");
      if (r.gap) notes.push("Between " + esc(r.gap.size) + " and " + esc(s.size) + " — we have gone up to " + esc(s.size) + ".");
      M.slice(1).forEach(function (m) {
        var x = vals[m.key]; if (x == null) return;
        var sp = s.spans[m.key]; if (!sp) return;
        if (sp[0] === sp[1]) {                    // a length the size is cut to: the sleeve, the inside leg
          var d = x - sp[0], what = m.key === "sleeve" ? "the sleeves" : "the legs";
          if (d > 2) notes.push("Your " + esc(m.label.toLowerCase()) + " is " + show(d, m.key) + " longer than " + esc(s.size) + "’s " + show(sp[0], m.key) + ": " + what + " will finish a little short.");
          else if (d < -3) notes.push("Your " + esc(m.label.toLowerCase()) + " is " + show(-d, m.key) + " shorter than " + esc(s.size) + "’s " + show(sp[0], m.key) + ": " + what + " will have extra length.");
          return;
        }
        var o = sizeFor(m.key, x);
        if (o.below || o.above) { notes.push("Your " + esc(m.label.toLowerCase()) + " (" + show(x, m.key) + ") is outside this chart’s range."); return; }
        if (o.s && o.s.size !== s.size) {
          var bigger = S.indexOf(o.s) > S.indexOf(s);
          notes.push("Your " + esc(m.label.toLowerCase()) + " (" + show(x, m.key) + ") is " + esc(o.s.size) + "’s range, " + span(o.s.spans[m.key], m.key) + ". " +
            (bigger ? "If you like room at the " + esc(m.label.toLowerCase()) + ", " + esc(o.s.size) + " may suit you better." : esc(s.size) + " may sit loose at the " + esc(m.label.toLowerCase()) + "."));
        }
      });
      var btn = $('.sizes [data-size="' + s.size.replace(/"/g, "") + '"]');
      if (btn && btn.classList.contains("out")) notes.push(esc(s.size) + " is sold out in this colour — choose it to be emailed when it is back.");
      if (FIT.fit_note) notes.push("Fit: " + esc(FIT.fit_note));
      put('<div class="fit-ans"><div><p class="fit-k">Your size</p><p class="fit-size">' + esc(s.size) + '</p></div><div class="fit-why"><p>' +
        esc(first.label) + " " + show(v, first.key) + " is " + esc(s.size) + " (" + span(s.spans[first.key], first.key) + ").</p>" +
        (notes.length ? "<ul>" + notes.map(function (n) { return "<li>" + n + "</li>"; }).join("") + "</ul>" : "") +
        '<button type="button" class="btn" data-fit-choose="' + esc(s.size) + '">Choose ' + esc(s.size) + "</button></div></div>");
      if (mine) { mine.innerHTML = 'From your measurements: <b>' + esc(s.size) + "</b>"; mine.hidden = false; }
    }
    function setUnit(u) {
      if (u === unit) return;
      M.concat(G ? G.measures : []).forEach(function (m) {
        var el = $("#fit-" + m.key); if (!el || m.key === "shoe" || el.value.trim() === "") return;
        var n = Number(el.value.trim().replace(",", ".")); if (!isFinite(n)) return;
        el.value = u === "in" ? inch(n) : r1(n * 2.54);
      });
      unit = u;
      $$("[data-unit]", form).forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.unit === u)); });
      $$("[data-u]", form).forEach(function (el) { el.textContent = u === "in" ? "in" : "cm"; });
      $$("#guide td[data-cm]").forEach(function (td) {
        var c = td.dataset.cm;
        td.textContent = u === "in" && /^[\d.]+(–[\d.]+)?$/.test(c) && FIT.chart !== "socks" ? c.split("–").map(function (x) { return inch(+x); }).join("–") : c;
      });
      answer();
    }
    $$("[data-unit]", form).forEach(function (b) { b.addEventListener("click", function () { setUnit(b.dataset.unit); }); });
    function setWay(w) {
      way = w; form.dataset.way = w; shown = null;
      $$(".fit-ways [data-way]", form).forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.way === w)); });
      $$(".fit-field", form).forEach(function (f) { f.hidden = (f.dataset.way || "body") !== w; });
      if (fgrid) fgrid.classList.toggle("way-own", w === "own");
      answer();
    }
    $$(".fit-ways [data-way]", form).forEach(function (b) { b.addEventListener("click", function () { setWay(b.dataset.way); }); });
    form.addEventListener("input", answer);
    form.addEventListener("change", function (e) { if (e.target === remember || e.target.tagName === "SELECT") answer(); });
    form.addEventListener("submit", function (e) { e.preventDefault(); answer(); });
    /* the line on the figure lights with its field */
    function light(key, on) {
      $$('.fit-mark[data-mark="' + key + '"], .fit-field[data-mark="' + key + '"]').forEach(function (el) { el.classList.toggle("on", on); });
    }
    $$(".fit-field", form).forEach(function (f) {
      var k = f.dataset.mark;
      f.addEventListener("focusin", function () { light(k, true); });
      f.addEventListener("focusout", function () { light(k, false); });
      f.addEventListener("pointerenter", function () { light(k, true); });
      f.addEventListener("pointerleave", function () { if (!f.contains(document.activeElement)) light(k, false); });
    });
    out.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-fit-choose]"); if (!b) return;
      var sz = $('.sizes [data-size="' + b.dataset.fitChoose + '"]');
      var d = $("#guide"); if (d && d.close) d.close();
      if (sz) { sz.click(); sz.focus(); }
    });
    if (mine) mine.addEventListener("click", function () { var d = $("#guide"); if (d && d.showModal) d.showModal(); });
    /* measurements this shopper chose to keep */
    var kept = null;
    try { kept = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}
    if (kept && kept.v) {
      if (remember) remember.checked = true;
      if (kept.unit === "in") setUnit("in");
      M.forEach(function (m) {
        var el = $("#fit-" + m.key), x = kept.v[m.key]; if (!el || x == null) return;
        el.value = m.key === "shoe" ? x : (unit === "in" ? inch(x) : r1(x));
      });
      var own = G && kept.own ? kept.own[G.word] : null;          // a garment's numbers come back only for the same kind of garment
      if (own) (G.measures).forEach(function (m) { var el = $("#fit-" + m.key); if (el && own[m.key] != null) el.value = unit === "in" ? inch(own[m.key]) : r1(own[m.key]); });
      if (own && own.g_width != null && kept.v[first.key] == null) setWay("own"); else answer();
    }
  })();

  /* ------------------------------------------------------------ the week (30 Nov 2026)
     Seven days, each a session with its kit or a rest day. Today is the chosen city's today; each session says the light
     it will have at its time there this week (app/light.py session_light says the same for the page as drawn). */
  var days = $$(".week [data-day]"), dayPicked = null;
  var LIGHT_WORDS = { night: "In the dark", dawn: "First light", day: "Daylight", dusk: "Last light" };
  function wallInstant(y, m, d, mins) {          // the instant the city's clock shows that day and time
    var want = Date.UTC(y, m, d) + mins * 60000, t = want;
    for (var n = 0; n < 2; n++) { var L = localNow(t); t -= (Date.UTC(L.y, L.m, L.d) + L.mins * 60000) - want; }
    return t;
  }
  function sessionLight(i, hhmm) {
    var c = GEO[city] || GEO.London, u = localNow(Date.now());
    var day = new Date(Date.UTC(u.y, u.m, u.d + (i - u.wd))), y = day.getUTCFullYear(), m = day.getUTCMonth(), d = day.getUTCDate();
    var h = +hhmm.slice(0, 2), t = wallInstant(y, m, d, h * 60 + (+hhmm.slice(3)));
    var ev = AASun.day(y, m, d, c[0], c[1]), ph = AASun.phase(t, c[0], c[1]);
    return { phase: ph, word: LIGHT_WORDS[ph], detail: ph === "day" ? "light until " + hm(ev.sunset) : h < 12 ? "sunrise " + hm(ev.sunrise) : "sunset " + hm(ev.sunset) };
  }
  function weekSaid(i) {
    var b = days[i], out = $("#week-said"); if (!b || !out) return;
    var lt = b.dataset.time && window.AASun ? sessionLight(i, b.dataset.time) : null;
    out.innerHTML = (b.classList.contains("today") ? "<b>Today</b> · " : "") + b.dataset.said.replace(/[<>&]/g, "") +
      (lt ? ' · <span data-said-light>' + lt.word + ", " + lt.detail + "</span>" : "");
  }
  function pickDay(i, focus) {
    days.forEach(function (b, n) {
      var on = n === i; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
    });
    var k = days[i] ? days[i].dataset.kit : "";
    $$(".kits [role=tabpanel]").forEach(function (p) { p.hidden = k === "" ? p.id !== "kit-rest" : p.id !== "kit-" + k; });
    weekSaid(i);
  }
  function weekTick() {
    if (!days.length || !window.AASun) return;
    var wd = localNow(Date.now()).wd;
    days.forEach(function (b, n) {
      b.classList.toggle("today", n === wd);
      var el = $("[data-lt]", b); if (!el || !b.dataset.time) return;
      var lt = sessionLight(n, b.dataset.time);
      el.innerHTML = '<i class="ph-' + lt.phase + '"></i>' + lt.word;
    });
    $$("[data-week-city]").forEach(function (el) { el.textContent = city; });
    pickDay(dayPicked === null ? wd : dayPicked, false);
  }
  days.forEach(function (b, n) {
    b.addEventListener("click", function () { dayPicked = n; pickDay(n, false); });
    b.addEventListener("keydown", function (e) {
      var dlt = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!dlt) return;
      e.preventDefault(); dayPicked = (n + dlt + 7) % 7; pickDay(dayPicked, true);
    });
  });
  if (days.length) { onTime.push(weekTick); weekTick(); }

  /* a kit worn or laid out (21 Nov 2026) */
  $$(".kit.has-look").forEach(function (kit) {
    var views = $(".kit-views", kit), look = $(".kit-look", kit), board = $(".kit-board", kit);
    if (!views || !look || !board) return;
    views.removeAttribute("data-wait");
    $$("[data-kit-view]", views).forEach(function (b) {
      b.addEventListener("click", function () {
        var worn = b.dataset.kitView === "worn";
        look.hidden = !worn; board.hidden = worn;
        $$("[data-kit-view]", views).forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      });
    });
  });
  function kitTotals(form) {
    var n = 0, pence = 0;
    $$(".kit-row", form).forEach(function (row) {
      var on = !!$("input:checked", row); row.classList.toggle("kr-skip", !on && !row.classList.contains("out"));
      if (on) { n++; pence += +row.dataset.price; }
    });
    var btn = $("button[type=submit]", form);
    btn.disabled = !n;
    btn.textContent = n ? "Add " + n + " piece" + (n === 1 ? "" : "s") + " · " + gbp(pence) : "Choose your sizes above";
  }
  function gbp(p) { return "£" + (p % 100 ? (p / 100).toFixed(2) : String(p / 100)); }
  $$("[data-kit-form]").forEach(function (form) {
    kitTotals(form);
    form.addEventListener("change", function (e) {
      var r = e.target; if (r.type !== "radio") return;
      /* the same size on the pieces still without one, where that piece comes in it */
      $$(".kit-row", form).forEach(function (row) {
        if ($("input:checked", row)) return;
        var same = $$("input[type=radio]", row).filter(function (x) { return x.dataset.size === r.dataset.size && !x.disabled; })[0];
        if (same) same.checked = true;
      });
      kitTotals(form);
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var btn = $("button[type=submit]", form), msg = $(".kit-msg", form), data = {};
      new FormData(form).forEach(function (v, k) { data[k] = v; });
      btn.disabled = true;
      post("/bag/add-kit", data).then(function (j) {
        if (j._status !== 200) { msg.textContent = j.error || "That did not work — try again."; kitTotals(form); return; }
        msg.textContent = "";
        var d = form.closest("dialog");
        leap(btn, function () {
          if (d) d.close();
          setCount(j.count);
          var sheet = $("#bag-sheet"); if (sheet && j.drawer) sheet.innerHTML = j.drawer;
          openDialog("bag"); toast(j.msg);
        });
        kitTotals(form);
      });
    });
  });

  /* ------------------------------------------------------------ the next page, before the tap lands */
  /* A product's photo is the slowest thing on its page. The moment a finger touches (or a mouse rests on) a link to a
     product, its photo starts loading at the size the product page will ask for, so it arrives with the page. */
  var started = {};
  function pdpWidth() {
    var need = (innerWidth <= 900 ? innerWidth * 0.88 : innerWidth * 0.58) * (window.devicePixelRatio || 1);
    var ws = [360, 540, 720, 960, 1440];
    for (var i = 0; i < ws.length; i++) if (ws[i] >= need) return ws[i];
    return 1440;
  }
  function warm(e) {
    var a = e.target.closest && e.target.closest("a[data-img]"); if (!a || started[a.dataset.img]) return;
    started[a.dataset.img] = 1;
    var im = new Image(); im.decoding = "async"; if ("fetchPriority" in im) im.fetchPriority = "high";
    im.src = BASE + "media/p/" + a.dataset.img + "-" + pdpWidth() + ".webp";
  }
  document.addEventListener("touchstart", warm, { passive: true });
  document.addEventListener("pointerdown", warm, { passive: true });
  var hoverT;
  document.addEventListener("mouseover", function (e) { clearTimeout(hoverT); hoverT = setTimeout(function () { warm(e); }, 60); }, { passive: true });
  document.addEventListener("click", function (e) {
    var a = e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute("download") || a.dataset.open) return;
    var u = new URL(a.href, location.href);
    if (u.origin !== location.origin || (u.pathname === location.pathname && u.hash)) return;
    root.classList.add("leaving");
  });
  document.addEventListener("submit", function (e) { if (!e.defaultPrevented && !e.target.closest("[data-kit-form]")) root.classList.add("leaving"); });
  window.addEventListener("pageshow", function () { root.classList.remove("leaving"); });

  /* ------------------------------------------------------------ dialogs */
  function openDialog(id) {
    var d = document.getElementById(id); if (!d || d.open) return d;
    d.showModal();
    if (id === "bag") loadBag();
    if (id === "search") setTimeout(function () { var q = $("#q"); q && q.focus(); }, 30);
    return d;
  }
  $$("[data-open]").forEach(function (b) {
    b.addEventListener("click", function (e) { if (!window.HTMLDialogElement) return; e.preventDefault(); openDialog(b.dataset.open); });
  });
  document.addEventListener("click", function (e) {
    var c = e.target.closest("[data-close]"); if (c) { var d = c.closest("dialog"); d && d.close(); return; }
    if (e.target.tagName === "DIALOG") e.target.close();
  });

  /* ------------------------------------------------------------ the bag */
  function setCount(n) {
    var c = $("#bag-count"); if (!c) return;
    c.textContent = n ? n : ""; c.dataset.n = n; c.classList.remove("bump"); void c.offsetWidth; c.classList.add("bump");
    var a = c.closest("a"); if (a) a.setAttribute("aria-label", "Bag, " + n + " item" + (n === 1 ? "" : "s"));
  }
  function loadBag() {
    fetch("/api/bag", { headers: { Accept: "application/json" }, credentials: "same-origin" }).then(function (r) { return r.json(); })
      .then(function (j) { $("#bag-sheet").innerHTML = j.drawer; setCount(j.count); });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-qty]"); if (!b) return;
    e.preventDefault();
    var form = b.closest("[data-line]"); var vid = form.dataset.line, q = +form.dataset.q + (+b.dataset.qty);
    if (b.dataset.qty === "0") q = 0;
    post("/bag/set", { variant: vid, qty: q }).then(function (j) {
      var sheet = $("#bag-sheet"); if (sheet && j.drawer) sheet.innerHTML = j.drawer;
      setCount(j.count);
      if (document.body.dataset.page === "bag") location.reload();
    });
  });

  function leap(from, then) {
    var to = $("#bag-count") && $("#bag-count").closest("a");
    if (reduce || !from || !to || !Element.prototype.animate) { then(); return; }
    var a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    var x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
    var outer = document.createElement("div"), inner = document.createElement("i");
    outer.className = "leap"; outer.appendChild(inner); document.body.appendChild(outer);
    var lift = Math.min(260, Math.max(120, Math.abs(y0 - y1) * .6));
    var dur = 720;
    outer.animate([{ transform: "translate(" + (x0 - 8) + "px,0)" }, { transform: "translate(" + (x1 - 8) + "px,0)" }], { duration: dur, easing: "linear", fill: "forwards" });
    var peak = Math.min(y0, y1) - lift;
    inner.animate([{ transform: "translateY(" + (y0 - 8) + "px) scale(1)" }, { transform: "translateY(" + (peak - 8) + "px) scale(1.25)", offset: .42, easing: "cubic-bezier(.3,0,.7,1)" },
      { transform: "translateY(" + (y1 - 8) + "px) scale(.5)" }], { duration: dur, easing: "cubic-bezier(.3,.6,.6,1)", fill: "forwards" })
      .onfinish = function () { outer.remove(); then(); };
  }

  /* ------------------------------------------------------------ product page */
  var buy = $("#buy");
  if (buy) {
    var vin = $("input[name=variant]", buy), addBtn = $("#add-btn"), note = $("#stock-note"), notify = $("#notify");
    var low = +buy.dataset.low;
    function pick(btn) {
      $$(".size", buy).forEach(function (x) { x.setAttribute("aria-checked", x === btn ? "true" : "false"); x.tabIndex = x === btn ? 0 : -1; });
      var st = +btn.dataset.stock; vin.value = btn.dataset.variant;
      if (st === 0) {
        addBtn.disabled = true; addBtn.textContent = "Sold out in " + btn.dataset.size;
        note.className = "stock-note"; note.textContent = "Tell me when " + btn.dataset.size + " is back:";
        if (notify) notify.hidden = false;
      } else {
        addBtn.disabled = false; addBtn.innerHTML = "Add to bag · " + btn.dataset.size;
        if (notify) notify.hidden = true;
        if (st <= low) { note.className = "stock-note low"; note.textContent = "Only " + st + " left in " + btn.dataset.size + "."; }
        else { note.className = "stock-note"; note.textContent = "In stock in " + btn.dataset.size + "."; }
      }
    }
    $$(".size", buy).forEach(function (btn) {
      btn.addEventListener("click", function () { pick(btn); });
      btn.addEventListener("keydown", function (e) {
        var all = $$(".size", buy), i = all.indexOf(btn);
        if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); var n = all[(i + 1) % all.length]; n.focus(); pick(n); }
        if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); var p = all[(i - 1 + all.length) % all.length]; p.focus(); pick(p); }
      });
    });
    var only = $$(".size", buy); if (only.length === 1) pick(only[0]);
    buy.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!vin.value) { note.className = "stock-note low"; note.textContent = "Choose a size first."; var f = $(".size", buy); f && f.focus(); return; }
      addBtn.disabled = true; var label = addBtn.innerHTML; addBtn.textContent = "Adding…";
      post("/bag/add", { variant: vin.value, qty: 1 }).then(function (j) {
        addBtn.disabled = false; addBtn.innerHTML = label;
        if (j.error) { note.className = "stock-note low"; note.textContent = j.error; return; }
        leap(addBtn, function () {
          setCount(j.count);
          var sheet = $("#bag-sheet"); if (sheet) sheet.innerHTML = j.drawer;
          var d = document.getElementById("bag");
          if (d && !d.open && window.HTMLDialogElement) d.showModal(); else toast("Added to your bag: " + j.msg);
        });
      }).catch(function () { addBtn.disabled = false; addBtn.innerHTML = label; buy.submit(); });
    });
    var nb = $("#notify-btn");
    if (nb) nb.addEventListener("click", function () {
      post("/api/notify", { variant: vin.value, email: $("#notify-email").value }).then(function (j) {
        if (j.ok) { notify.hidden = true; note.textContent = "Done — we’ll email you once, when it’s back."; } else { note.className = "stock-note low"; note.textContent = j.error; }
      });
    });
    var cd = $("[data-cutoff]");
    if (cd && cd.dataset.cutoff) {
      var end = Date.parse(cd.dataset.cutoff);
      var upd = function () { var s = (end - Date.now()) / 1000; if (s <= 0) { cd.textContent = "Order now — it leaves on the next working day."; return; } cd.innerHTML = "Order in the next <b>" + dur(s) + "</b> and it leaves today."; };
      upd(); setInterval(upd, 30000);
    }
    var zoom = $("#zoom");
    $$(".gallery figure").forEach(function (f) {
      f.addEventListener("click", function () { if (!zoom || !zoom.showModal) return; $("img", zoom).src = f.dataset.full; $("img", zoom).alt = $("img", f).alt; zoom.showModal(); });
    });
  }
  $$("[data-modal]").forEach(function (b) { b.addEventListener("click", function () { var d = document.getElementById(b.dataset.modal); d && d.showModal && d.showModal(); }); });

  /* ------------------------------------------------------------ search */
  var q = $("#q"), out = $("#search-out"), qt;
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  if (q) q.addEventListener("input", function () {
    clearTimeout(qt);
    qt = setTimeout(function () {
      var v = q.value.trim();
      if (v.length < 2) { out.innerHTML = ""; return; }
      fetch("/api/search?q=" + encodeURIComponent(v), { headers: { Accept: "application/json" } }).then(function (r) { return r.json(); }).then(function (rs) {
        if (q.value.trim() !== v) return;
        out.innerHTML = rs.length ? '<div class="search-results">' + rs.map(function (r) {
          return '<a href="' + esc(r.url) + '"><img src="' + esc(r.image) + '" alt="" loading="lazy"><div class="n">' + esc(r.name) + '</div><div class="muted">' + esc(r.price) + "</div></a>";
        }).join("") + "</div>" : '<p class="search-empty">Nothing matches “' + esc(v) + '”. Try “hoodie”, “black” or “running”.</p>';
      });
    }, 160);
  });

  /* ------------------------------------------------------------ shop filters */
  var grid = $("#grid");
  if (grid) {
    var state = { size: "", colour: "", cat: "", sort: "" };
    var params = new URLSearchParams(location.search);
    Object.keys(state).forEach(function (k) { state[k] = params.get(k) || ""; });
    var cards = $$(".card", grid);
    function run() {
      var shown = cards.filter(function (c) {
        if (state.size && c.dataset.sizes.split("|").indexOf(state.size) < 0) return false;
        if (state.colour && c.dataset.colours.split("|").indexOf(state.colour) < 0) return false;
        if (state.cat && c.dataset.cat !== state.cat) return false;
        return true;
      });
      var by = { "price-asc": function (a, b) { return a.dataset.price - b.dataset.price; }, "price-desc": function (a, b) { return b.dataset.price - a.dataset.price; },
        "new": function (a, b) { return b.dataset.new - a.dataset.new; } }[state.sort];
      var order = by ? shown.slice().sort(by) : shown;
      cards.forEach(function (c) { c.hidden = shown.indexOf(c) < 0; });
      order.forEach(function (c) { grid.appendChild(c); });
      var n = $("#count-line"); if (n) n.textContent = shown.length + " item" + (shown.length === 1 ? "" : "s");
      var em = $("#grid-empty"); if (em) em.hidden = shown.length > 0;
      $$("[data-f]").forEach(function (b) { b.setAttribute("aria-pressed", state[b.dataset.f] === b.dataset.v ? "true" : "false"); });
      var sel = $("#sort"); if (sel) sel.value = state.sort;
      var p = new URLSearchParams(); Object.keys(state).forEach(function (k) { if (state[k]) p.set(k, state[k]); });
      history.replaceState(null, "", location.pathname + (p.toString() ? "?" + p : ""));
    }
    $$("[data-f]").forEach(function (b) { b.addEventListener("click", function () { var k = b.dataset.f; state[k] = state[k] === b.dataset.v ? "" : b.dataset.v; run(); }); });
    var sort = $("#sort"); if (sort) sort.addEventListener("change", function () { state.sort = sort.value; run(); });
    var clr = $("#clear"); if (clr) clr.addEventListener("click", function () { state = { size: "", colour: "", cat: "", sort: "" }; run(); });
    run();
  }

  /* ------------------------------------------------------------ checkout */
  var co = $("#checkout");
  var errs = $("#errors"); if (errs) errs.focus();
  if (co) {
    var pcIn = $("#postcode", co), code = $("#code", co), quoteT, busy = false;
    function quote() {
      var m = $("input[name=method]:checked", co);
      post("/api/quote", { postcode: pcIn.value, method: m ? m.value : "standard", code: code ? code.value : "" }).then(function (j) {
        $$("[data-sum]").forEach(function (el) { var k = el.dataset.sum; if (k in j) el.textContent = j[k]; });
        $$("[data-row=discount]").forEach(function (el) { el.hidden = !j.discount; });   /* the label and the amount */
        (j.options || []).forEach(function (o) {
          var row = $('[data-method="' + o.id + '"]', co); if (!row) return;
          $(".when", row).textContent = "Arrives " + o.when; $(".p", row).textContent = o.price;
        });
        var rn = $("#remote-note"); if (rn) rn.hidden = !j.remote;
        var ce = $("#code-msg"); if (ce) { ce.textContent = j.code_error || (j.code ? "Code " + j.code + " applied." : ""); ce.className = j.code_error ? "err" : "hint"; }
        if (j.postcode && pcIn.value !== j.postcode && document.activeElement !== pcIn) pcIn.value = j.postcode;
        var pe = $("#postcode-err");
        if (pe) { pe.textContent = j.blocked ? "We can’t deliver to " + j.blocked + " yet." : ""; pe.hidden = !j.blocked; }
      });
    }
    function later() { clearTimeout(quoteT); quoteT = setTimeout(quote, 250); }
    pcIn.addEventListener("blur", quote); pcIn.addEventListener("input", function () { if (pcIn.value.replace(/\s/g, "").length >= 5) later(); });
    $$("input[name=method]", co).forEach(function (r) { r.addEventListener("change", quote); });
    var applyBtn = $("#apply-code"); if (applyBtn) applyBtn.addEventListener("click", function (e) { e.preventDefault(); quote(); });
    co.addEventListener("submit", function (e) {
      if (busy) { e.preventDefault(); return; }
      busy = true; var b = $("#place", co); b.disabled = true; b.textContent = "Placing your order…";
      setTimeout(function () { busy = false; b.disabled = false; b.textContent = b.dataset.label; }, 9000);
    });
  }

  /* ------------------------------------------------------------ pay (test mode) */
  var pay = $("#pay");
  if (pay) {
    var num = $("#number", pay), exp = $("#exp", pay), cvc = $("#cvc", pay);
    num.addEventListener("input", function () { var d = num.value.replace(/\D/g, "").slice(0, 19); num.value = d.replace(/(.{4})/g, "$1 ").trim(); });
    exp.addEventListener("input", function () { var d = exp.value.replace(/\D/g, "").slice(0, 4); exp.value = d.length > 2 ? d.slice(0, 2) + " / " + d.slice(2) : d; });
    cvc.addEventListener("input", function () { cvc.value = cvc.value.replace(/\D/g, "").slice(0, 4); });
    $$("[data-card]").forEach(function (b) {
      b.addEventListener("click", function () {
        num.value = b.dataset.card.replace(/(.{4})/g, "$1 ").trim();
        var d = new Date(); exp.value = "12 / " + String((d.getFullYear() + 3) % 100);
        cvc.value = b.dataset.card.length === 15 ? "1234" : "123"; num.focus();
      });
    });
    pay.addEventListener("submit", function () { var b = $("#pay-btn", pay); b.disabled = true; b.textContent = "Paying…"; });
    var left = $("[data-left]");
    if (left) { var end = Date.now() + (+left.dataset.left) * 1000; var lt = function () { var s = Math.max(0, (end - Date.now()) / 1000); left.textContent = Math.floor(s / 60) + " min"; }; lt(); setInterval(lt, 15000); }
  }
})();
