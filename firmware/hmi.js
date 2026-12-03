// Saurally Solar Laminator - operator HMI
// Served by the controller itself (compiled into the firmware as /0.js).
// Talks to the ESPHome web server: live states from /events, actions by POST.
// No external files, fonts or libraries.

const TITLE = "Saurally Solar Laminator";

// ---- entity ids (domain/name, exactly as in laminator.yaml) -------------
const E = {
  status: "text_sensor/Status", msg: "text_sensor/Message",
  step: "sensor/Step", left: "sensor/Time left", dur: "sensor/Step duration",
  cycles: "sensor/Cycles completed", rssi: "sensor/Wi-Fi signal",
  j1: "binary_sensor/Valve J1", j2: "binary_sensor/Valve J2",
  j3: "binary_sensor/Valve J3", j4: "binary_sensor/Valve J4",
  zj2: "binary_sensor/Valve ZJ2", sig: "binary_sensor/Signal",
  maint: "switch/Maintenance mode",
  m1: "switch/Manual CH1 Up vac (J1)", m2: "switch/Manual CH2 Up vent (J2)",
  m3: "switch/Manual CH3 Low vac (J3)", m4: "switch/Manual CH4 Low vent (J4)",
  m5: "switch/Manual CH5 Vac latch (ZJ2)", m6: "switch/Manual CH6 (SPARE)",
  m7: "switch/Manual CH7 (SPARE)", m8: "switch/Manual CH8 (SPARE)",
  start: "button/START cycle", stop: "button/STOP", vent: "button/Vent both chambers",
  reset: "button/Reset cycle counter",
  tg: "switch/Config: Telegram alerts", tgTest: "button/Send Telegram test",
};
const INPUTS = [
  ["binary_sensor/DI1 START button", "START button", null],
  ["binary_sensor/DI2 STOP circuit OK", "STOP circuit OK", "switch/Config: STOP button wired (DI2)"],
  ["binary_sensor/DI3 lid closed", "Lid closed", "switch/Config: lid-closed switch wired (DI3)"],
  ["binary_sensor/DI4 lower vacuum reached", "Lower vacuum reached", "switch/Config: lower vaccometer wired (DI4)"],
  ["binary_sensor/DI5 vacuum pump running", "Vacuum pump running", "switch/Config: pump feedback wired (DI5)"],
  ["binary_sensor/DI6 spare", "Spare", null],
  ["binary_sensor/DI7 spare", "Spare", null],
  ["binary_sensor/DI8 spare", "Spare", null],
];
const TIMES = [
  ["number/Time 1 vacuumize", "1 · Vacuumize", 30, 1800],
  ["number/Time 2 puff (upper vent)", "2 · Puff (upper vent)", 0, 300],
  ["number/Time 3 lamination", "3 · Lamination", 60, 3600],
  ["number/Time 4 lower vent", "4 · Lower vent", 5, 300],
  ["number/Time 5 end signal", "5 · End signal", 1, 30],
];
const STEPS = ["Vacuumize", "Puff", "Lamination", "Vent"];

// ---- state ----------------------------------------------------------------
const S = {};            // id -> latest JSON from the controller
let online = false;
let unlockedUntil = 0;   // settings unlocked until this time (ms)

const v = (id) => (S[id] ? S[id].value : undefined);
const on = (id) => v(id) === true;
const num = (id) => { const x = parseFloat(v(id)); return isNaN(x) ? 0 : x; };
const mmss = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

// ---- style ----------------------------------------------------------------
const css = `
*{box-sizing:border-box;margin:0;padding:0}
body{font:16px/1.35 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#eef1f4;color:#1c2530;-webkit-tap-highlight-color:transparent}
button{font:inherit;cursor:pointer;border:0;border-radius:12px}
button:disabled{cursor:not-allowed;opacity:.38}
header{display:flex;align-items:center;gap:12px;padding:10px 16px;background:#13202e;color:#fff}
header h1{font-size:18px;font-weight:650;flex:1;letter-spacing:.2px}
.pill{font-size:13px;padding:3px 10px;border-radius:99px;background:#25364a;white-space:nowrap}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px;background:#e5484d;vertical-align:1px}
.dot.ok{background:#30a46c}
#bar{padding:18px 16px;color:#fff;background:#5b6876;transition:background .3s}
#bar.run{background:#0b63c5}#bar.done{background:#218358}#bar.fault{background:#c62a2f}#bar.maint{background:#b45309}
#bar .row{display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap}
#state{font-size:26px;font-weight:750;letter-spacing:.5px}
#clock{font:700 44px/1 ui-monospace,Consolas,monospace}
#note{margin-top:6px;font-size:15px;opacity:.95;min-height:20px}
main{max-width:1100px;margin:0 auto;padding:14px;display:grid;gap:14px;grid-template-columns:1fr}
@media(min-width:860px){main{grid-template-columns:1.25fr 1fr}}
.card{background:#fff;border-radius:14px;padding:14px;box-shadow:0 1px 2px #0001}
.card h2{font-size:13px;text-transform:uppercase;letter-spacing:.8px;color:#5b6876;margin-bottom:10px}
#steps{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.st{border:2px solid #d5dbe1;border-radius:10px;padding:8px;text-align:center;font-size:14px;color:#5b6876}
.st b{display:block;font-size:15px;color:#1c2530}
.st.now{border-color:#0b63c5;background:#e8f1fc}.st.done{border-color:#30a46c;background:#ebf7f0}
.prog{height:8px;border-radius:9px;background:#e3e7eb;margin-top:10px;overflow:hidden}
.prog i{display:block;height:100%;width:0;background:#0b63c5;transition:width .9s linear}
#acts{display:grid;grid-template-columns:2fr 2fr 1fr;gap:10px}
.big{min-height:76px;font-size:22px;font-weight:750;color:#fff;letter-spacing:.5px}
#bStart{background:#218358}#bStop{background:#c62a2f}#bVent{background:#b45309;font-size:16px}
#why{margin-top:8px;font-size:14px;color:#c62a2f;min-height:18px}
svg text{font:600 13px system-ui,sans-serif}
.lamps{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.lamp{display:flex;align-items:center;gap:8px;font-size:14px;padding:6px 8px;border-radius:8px;background:#f4f6f8}
.lamp i{width:14px;height:14px;border-radius:50%;background:#c3cad1;flex:none}
.lamp.on i{background:#30a46c;box-shadow:0 0 6px #30a46c}
.lamp.off-ignored{opacity:.45}
.lamp small{margin-left:auto;color:#5b6876;font-size:12px}
.tabs{display:flex;gap:6px;margin-bottom:12px}
.tabs button{flex:1;padding:10px;background:#eef1f4;color:#1c2530;font-weight:600}
.tabs button.sel{background:#13202e;color:#fff}
.f{display:flex;align-items:center;gap:10px;margin:8px 0}
.f label{flex:1;font-size:15px}
.f input{width:96px;padding:9px;font:inherit;border:2px solid #d5dbe1;border-radius:9px;text-align:right}
.f input.bad{border-color:#c62a2f}
.sbtn{padding:10px 14px;background:#13202e;color:#fff;font-weight:600}
.tog{min-width:92px;padding:10px;font-weight:700;background:#d5dbe1;color:#1c2530}
.tog.on{background:#218358;color:#fff}
.hint{font-size:13px;color:#5b6876;margin-top:6px}
#lock{width:100%;padding:12px;background:#eef1f4;font-weight:600;user-select:none;-webkit-user-select:none}
#lock.hold{background:#ffd9a8}
#off{position:fixed;inset:auto 0 0 0;padding:12px;text-align:center;background:#c62a2f;color:#fff;font-weight:700;display:none}
footer{text-align:center;font-size:12px;color:#7c8793;padding:6px 0 18px}
`;

// ---- markup ---------------------------------------------------------------
document.title = TITLE;
const meta = document.createElement("meta");
meta.name = "viewport"; meta.content = "width=device-width,initial-scale=1";
document.head.append(meta);
const st = document.createElement("style"); st.textContent = css; document.head.append(st);
document.querySelector("esp-app")?.remove();

const valve = (id, x, y, label) =>
  `<g id="${id}"><rect x="${x}" y="${y}" width="84" height="30" rx="7" fill="#e3e7eb" stroke="#9aa5b1"/>
   <text x="${x + 42}" y="${y + 20}" text-anchor="middle" fill="#1c2530">${label}</text></g>`;

document.body.innerHTML = `
<header><h1>${TITLE}</h1><span class="pill" id="cyc">Cycles: –</span><span class="pill"><span class="dot" id="dot"></span><span id="net">Offline</span></span></header>
<section id="bar"><div class="row"><div id="state">Connecting…</div><div id="clock">–:––</div></div><div id="note"></div></section>
<main>
 <div style="display:grid;gap:14px;align-content:start">
  <div class="card"><h2>Cycle</h2><div id="steps">${STEPS.map((n, i) => `<div class="st" id="s${i + 1}"><b>${n}</b><span id="t${i + 1}">–</span></div>`).join("")}</div><div class="prog"><i id="pg"></i></div></div>
  <div class="card"><div id="acts">
   <button class="big" id="bStart">START</button>
   <button class="big" id="bStop">STOP</button>
   <button class="big" id="bVent">VENT</button></div><div id="why"></div></div>
  <div class="card"><h2>Machine</h2>
   <svg viewBox="0 0 420 210" width="100%">
    <rect x="110" y="20" width="200" height="70" rx="10" fill="#f4f6f8" stroke="#9aa5b1"/>
    <text x="210" y="50" text-anchor="middle" fill="#5b6876">UPPER CHAMBER</text><text x="210" y="70" text-anchor="middle" fill="#5b6876">(bladder)</text>
    <rect x="110" y="110" width="200" height="70" rx="10" fill="#f4f6f8" stroke="#9aa5b1"/>
    <text x="210" y="140" text-anchor="middle" fill="#5b6876">LOWER CHAMBER</text><text x="210" y="160" text-anchor="middle" fill="#5b6876">(module)</text>
    ${valve("vJ1", 10, 25, "J1 vac")}${valve("vJ2", 326, 25, "J2 vent")}
    ${valve("vJ3", 10, 115, "J3 vac")}${valve("vJ4", 326, 115, "J4 vent")}
    ${valve("vZJ2", 10, 160, "ZJ2")}
    <text x="52" y="15" text-anchor="middle" fill="#7c8793" font-size="11">VACUUM</text>
    <text x="368" y="15" text-anchor="middle" fill="#7c8793" font-size="11">VENT</text>
   </svg></div>
 </div>
 <div style="display:grid;gap:14px;align-content:start">
  <div class="card"><h2>Inputs</h2><div class="lamps" id="lamps"></div></div>
  <div class="card">
   <div class="tabs"><button id="tabS" class="sel">Settings</button><button id="tabM">Maintenance</button></div>
   <div id="paneS">
    <button id="lock">Hold 2 s to unlock settings</button>
    <div id="times"></div>
    <h2 style="margin-top:14px">Inputs in use</h2><div id="cfgs"></div>
    <h2 style="margin-top:14px">Telegram alerts</h2>
    <div class="f"><label>Send alerts</label><button class="tog" id="bTg">OFF</button></div>
    <div class="f"><label>Test message</label><button class="sbtn" id="bTgTest">Send</button></div>
    <div class="f"><label>Cycle counter</label><button class="sbtn" id="bReset">Reset</button></div>
    <p class="hint">Settings lock again after 2 minutes. They cannot be changed while a cycle runs.</p>
   </div>
   <div id="paneM" hidden>
    <div class="f"><label><b>Maintenance mode</b></label><button class="tog" id="mMode">OFF</button></div>
    <div id="mvalves"></div>
    <p class="hint">Each board relay channel by hand, for testing. Only when no cycle is running. CH3 also switches on CH5 (lower vacuum needs ZJ2). Vacuum and vent of the same chamber cannot be on together. Turning maintenance off switches every channel off.</p>
   </div>
  </div>
 </div>
</main>
<footer>Heating and over-temperature are controlled separately by the TC513 controllers.</footer>
<div id="off">Connection to the laminator lost - reconnecting… Buttons are disabled.</div>`;

const $ = (id) => document.getElementById(id);

// inputs + config rows
$("lamps").innerHTML = INPUTS.map(([id, label], i) =>
  `<div class="lamp" id="L${i}"><i></i>DI${i + 1} ${label}<small></small></div>`).join("");
$("cfgs").innerHTML = INPUTS.filter((x) => x[2]).map(([, label, cfg], i) =>
  `<div class="f"><label>${label}</label><button class="tog" data-cfg="${cfg}">OFF</button></div>`).join("");
$("times").innerHTML = TIMES.map(([id, label, mn, mx], i) =>
  `<div class="f"><label>${label}</label><input type="number" inputmode="numeric" id="T${i}" min="${mn}" max="${mx}"> s
   <button class="sbtn" data-i="${i}">Save</button></div>`).join("");
$("mvalves").innerHTML = [["m1", "CH1 Up vac (J1)"], ["m2", "CH2 Up vent (J2)"], ["m3", "CH3 Low vac (J3)"], ["m4", "CH4 Low vent (J4)"],
  ["m5", "CH5 Vac latch (ZJ2)"], ["m6", "CH6 (SPARE)"], ["m7", "CH7 (SPARE)"], ["m8", "CH8 (SPARE)"]]
  .map(([k, label]) => `<div class="f"><label>${label}</label><button class="tog" data-m="${k}">OFF</button></div>`).join("");

// ---- talking to the controller -------------------------------------------
async function post(id, action, value) {
  if (!online) return;
  const [domain, name] = id.split("/");
  let url = `/${domain}/${encodeURIComponent(name)}/${action}`;
  if (value !== undefined) url += `?value=${encodeURIComponent(value)}`;
  try { await fetch(url, { method: "POST" }); } catch (e) { /* the event stream will show the real state */ }
}
// Protect against double taps: a button stays disabled for a moment after a press
function guard(btn, fn) {
  btn.addEventListener("click", () => {
    if (btn.dataset.busy) return;
    btn.dataset.busy = 1; fn();
    setTimeout(() => { delete btn.dataset.busy; render(); }, 1200);
    render();
  });
}

let es;
let lastMsg = 0;
function connect() {
  es = new EventSource("/events");
  es.addEventListener("state", (ev) => {
    try { const d = JSON.parse(ev.data); if (d.id) S[d.id] = Object.assign(S[d.id] || {}, d); } catch (e) {}
    lastMsg = Date.now(); setOnline(true); schedule();
  });
  es.addEventListener("ping", () => { lastMsg = Date.now(); setOnline(true); });
  es.onerror = () => { setOnline(false); };
}
function setOnline(x) { if (online !== x) { online = x; render(); } }
// The controller pings regularly; silence means the link is gone
setInterval(() => {
  if (online && Date.now() - lastMsg > 15000) { setOnline(false); es.close(); connect(); }
}, 3000);
let pending = false;
function schedule() { if (!pending) { pending = true; requestAnimationFrame(() => { pending = false; render(); }); } }

// ---- logic for what is allowed --------------------------------------------
function startBlockers() {
  const r = [];
  if (num(E.step) !== 0) return r;
  if (on(E.maint)) r.push("Maintenance mode is on");
  if (on(INPUTS[1][2]) && !on(INPUTS[1][0])) r.push("STOP circuit is open");
  if (on(INPUTS[2][2]) && !on(INPUTS[2][0])) r.push("Lid is not closed");
  if (on(INPUTS[4][2]) && !on(INPUTS[4][0])) r.push("Vacuum pump is not running");
  return r;
}

// ---- drawing ---------------------------------------------------------------
function render() {
  const step = num(E.step), left = num(E.left), dur = num(E.dur);
  const running = step >= 1 && step <= 5, venting = step === 6, idle = step === 0;
  const msg = v(E.msg) || "";
  const maint = on(E.maint);
  const settingsOpen = idle && Date.now() < unlockedUntil;

  $("off").style.display = online ? "none" : "block";
  $("dot").className = "dot" + (online ? " ok" : "");
  $("net").textContent = online ? (S[E.rssi] ? Math.round(num(E.rssi)) + " dBm" : "Online") : "Offline";
  $("cyc").textContent = "Cycles: " + (S[E.cycles] ? Math.round(num(E.cycles)) : "–");

  // status bar
  let cls = "", word = "IDLE", note = "Ready to start";
  if (!online) { word = "OFFLINE"; note = "Waiting for the controller"; }
  else if (running && step <= 4) { cls = "run"; word = STEPS[step - 1].toUpperCase(); note = `Step ${step} of 4`; }
  else if (step === 5) { cls = "done"; word = "CYCLE COMPLETE"; note = "Open the lid when the lower chamber reads near 0"; }
  else if (venting) { cls = "run"; word = "VENTING"; note = "Venting both chambers"; }
  else if (maint) { cls = "maint"; word = "MAINTENANCE"; note = "Manual valve control is active"; }
  else if (msg) { cls = "fault"; word = msg.startsWith("Stopped") ? "STOPPED" : "ATTENTION"; note = msg; }
  $("bar").className = cls; $("state").textContent = word; $("note").textContent = note;
  $("clock").textContent = online && (running || venting) ? mmss(left) : "";

  // steps
  for (let i = 1; i <= 4; i++) {
    const t = TIMES[i - 1][0];
    $("t" + i).textContent = S[t] ? mmss(num(t)) : "–";
    $("s" + i).className = "st" + (step === i ? " now" : (step > i && step <= 5) ? " done" : "");
  }
  $("pg").style.width = (running && step <= 4 && dur > 0 ? Math.min(100, (100 * (dur - left)) / dur) : step === 5 ? 100 : 0) + "%";

  // buttons
  const blockers = startBlockers();
  $("bStart").disabled = !online || !idle || blockers.length > 0 || !!$("bStart").dataset.busy;
  $("bStop").disabled = !online || !!$("bStop").dataset.busy;
  $("bVent").disabled = !online || !idle || maint || !!$("bVent").dataset.busy;
  $("why").textContent = idle && blockers.length ? "Cannot start: " + blockers.join(" · ") : "";

  // machine picture
  const lit = (gid, state, color) => {
    const r = $(gid).firstElementChild;
    r.setAttribute("fill", state ? color : "#e3e7eb");
    r.setAttribute("stroke", state ? color : "#9aa5b1");
    r.nextElementSibling.setAttribute("fill", state ? "#fff" : "#1c2530");
  };
  lit("vJ1", on(E.j1), "#0b63c5"); lit("vJ3", on(E.j3), "#0b63c5"); lit("vZJ2", on(E.zj2), "#0b63c5");
  lit("vJ2", on(E.j2), "#b45309"); lit("vJ4", on(E.j4), "#b45309");

  // inputs
  INPUTS.forEach(([id, , cfg], i) => {
    const el = $("L" + i), used = !cfg || on(cfg);
    el.className = "lamp" + (on(id) ? " on" : "") + (used ? "" : " off-ignored");
    el.querySelector("small").textContent = cfg && !used ? "not used" : "";
  });

  // settings
  $("lock").textContent = !idle ? "Settings locked while a cycle runs" : settingsOpen ? "Settings unlocked - tap to lock" : "Hold 2 s to unlock settings";
  TIMES.forEach(([id], i) => {
    const inp = $("T" + i);
    if (document.activeElement !== inp && S[id]) inp.value = Math.round(num(id));
    inp.disabled = !settingsOpen || !online;
    inp.nextElementSibling.disabled = !settingsOpen || !online;
  });
  document.querySelectorAll("[data-cfg]").forEach((b) => {
    const x = on(b.dataset.cfg); b.textContent = x ? "IN USE" : "OFF"; b.className = "tog" + (x ? " on" : "");
    b.disabled = !settingsOpen || !online;
  });
  $("bReset").disabled = !settingsOpen || !online;
  { const x = on(E.tg); const b = $("bTg"); b.textContent = x ? "ON" : "OFF"; b.className = "tog" + (x ? " on" : "");
    b.disabled = !settingsOpen || !online; $("bTgTest").disabled = !settingsOpen || !online || !x; }

  // maintenance
  $("mMode").textContent = maint ? "ON" : "OFF"; $("mMode").className = "tog" + (maint ? " on" : "");
  $("mMode").disabled = !online || (!idle && !maint);
  document.querySelectorAll("[data-m]").forEach((b) => {
    const x = on(E[b.dataset.m]); b.textContent = x ? "ON" : "OFF"; b.className = "tog" + (x ? " on" : "");
    b.disabled = !online || !maint || !idle;
  });
}

// ---- actions ---------------------------------------------------------------
guard($("bStart"), () => post(E.start, "press"));
guard($("bStop"), () => post(E.stop, "press"));
guard($("bVent"), () => { if (confirm("Vent BOTH chambers now?\nOnly do this when the cycle is finished or stopped.")) post(E.vent, "press"); });

// settings unlock: press and hold
let holdT;
const lockBtn = $("lock");
const holdStart = (e) => {
  e.preventDefault();
  if (num(E.step) !== 0) return;
  if (Date.now() < unlockedUntil) { unlockedUntil = 0; render(); return; }
  lockBtn.classList.add("hold");
  holdT = setTimeout(() => { unlockedUntil = Date.now() + 120000; lockBtn.classList.remove("hold"); render(); }, 2000);
};
const holdEnd = () => { clearTimeout(holdT); lockBtn.classList.remove("hold"); };
lockBtn.addEventListener("pointerdown", holdStart);
["pointerup", "pointerleave", "pointercancel"].forEach((t) => lockBtn.addEventListener(t, holdEnd));
setInterval(() => { if (unlockedUntil && Date.now() > unlockedUntil) { unlockedUntil = 0; render(); } }, 5000);

$("times").addEventListener("click", (e) => {
  const i = e.target.dataset.i; if (i === undefined) return;
  const [id, label, mn, mx] = TIMES[i], inp = $("T" + i), val = inp.value.trim() === "" ? NaN : Number(inp.value);
  if (!Number.isInteger(val) || val < mn || val > mx) { inp.classList.add("bad"); alert(`${label}: enter a whole number from ${mn} to ${mx} seconds.`); return; }
  inp.classList.remove("bad");
  if (confirm(`Set ${label} to ${val} s (${mmss(val)})?`)) { post(id, "set", val); inp.blur(); }
});
$("cfgs").addEventListener("click", (e) => {
  const cfg = e.target.dataset.cfg; if (!cfg) return;
  const turnOn = !on(cfg);
  const msg = turnOn ? "Only switch this on after the input is wired and you have seen its lamp change." : "The controller will ignore this input. Continue?";
  if (confirm(msg)) post(cfg, turnOn ? "turn_on" : "turn_off");
});
$("bTg").addEventListener("click", () => {
  const turnOn = !on(E.tg);
  if (confirm(turnOn ? "Send Telegram alerts?" : "Stop sending Telegram alerts?")) post(E.tg, turnOn ? "turn_on" : "turn_off");
});
$("bTgTest").addEventListener("click", () => { post(E.tgTest, "press"); alert("Test sent. Check Telegram in a few seconds."); });
$("bReset").addEventListener("click", () => { if (confirm("Reset the cycle counter to 0?")) post(E.reset, "press"); });

$("mMode").addEventListener("click", () => {
  if (on(E.maint)) post(E.maint, "turn_off");
  else if (confirm("Turn on maintenance mode?\nValves can then be switched by hand. Keep hands clear of the press.")) post(E.maint, "turn_on");
});
$("mvalves").addEventListener("click", (e) => {
  const k = e.target.dataset.m; if (!k || e.target.disabled) return;
  post(E[k], on(E[k]) ? "turn_off" : "turn_on");
});

const tab = (m) => { $("paneS").hidden = m; $("paneM").hidden = !m; $("tabS").className = m ? "" : "sel"; $("tabM").className = m ? "sel" : ""; };
$("tabS").onclick = () => tab(false); $("tabM").onclick = () => tab(true);

render();
connect();
