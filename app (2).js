import { mergeSubjects, addTask, toggleTask, removeTask, taskStats, sortTasks, nextPhase, addSession, weekProgress, weekDates, minutesPerDay, streak, formatClock, formatHours } from "./planner.js";

const KEY = "focus-desk-v1", GKEY = "focus-desk-goals-v1";
let goals = (() => { try { return JSON.parse(localStorage.getItem(GKEY)) || {}; } catch { return {}; } })();
const $ = (s) => document.querySelector(s);
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
let sessions = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } })();
const TKEY = "focus-desk-tasks-v1";
let tasks = (() => { try { return JSON.parse(localStorage.getItem(TKEY)) || []; } catch { return []; } })();
const saveTasks = () => localStorage.setItem(TKEY, JSON.stringify(tasks));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const CKEY = "focus-desk-subjects-v1";
let custom = (() => { try { return JSON.parse(localStorage.getItem(CKEY)) || []; } catch { return []; } })();
let subjects = mergeSubjects(custom);
const fillSubjects = () => ["#subject", "#lsubject", "#tsubject"].forEach((id) => {
  const el = $(id), cur = el.value;
  el.innerHTML = subjects.map((s) => `<option value="${esc(s)}">${esc(label(s))}</option>`).join("");
  if (subjects.includes(cur)) el.value = cur;
});
const save = () => localStorage.setItem(KEY, JSON.stringify(sessions));
// اسم المادة بيتخزن إنجليزي (زي ما هو) وبيتعرض عربي
const SUBJ_AR = { Math: "رياضيات", Physics: "فيزياء", Chemistry: "كيمياء", Biology: "أحياء", English: "إنجليزي", Arabic: "عربي", History: "تاريخ", Programming: "برمجة", "Artificial Intelligence": "ذكاء اصطناعي", Other: "غيرها" };
const label = (s) => SUBJ_AR[s] || s;

// ---- timer
const BREAK = { short: 5, long: 15 };
let focusMin = 25, phase = "focus", doneFocus = 0, tick = null;
const lenOf = () => (phase === "focus" ? focusMin : BREAK[phase]) * 60;
let left = lenOf();
const PHASE_LABEL = { focus: "تركيز", short: "راحة قصيرة", long: "راحة طويلة" };
const subjectSel = $("#subject");
function paintTimer() {
  $("#clock").textContent = formatClock(left);
  $("#phase").textContent = PHASE_LABEL[phase]; $("#start").classList.toggle("running", !!tick);
  const done = 1 - left / lenOf();
  $("#ring").style.setProperty("--p", (done * 360).toFixed(1) + "deg");
  $("#start").textContent = tick ? "وقّف" : left === lenOf() ? "ابدأ التركيز" : "كمّل";
  document.title = tick ? `${formatClock(left)} · منظم المذاكرة` : "منظم المذاكرة · Focus Desk";
}
function finish() {
  clearInterval(tick); tick = null;
  if (phase === "focus") {
    sessions = addSession(sessions, { subject: subjectSel.value, minutes: focusMin, date: today(), taskId: $("#task").value || null });
    save(); doneFocus++;
  }
  phase = nextPhase(phase, doneFocus); left = lenOf(); paintTimer(); render();
}
$("#start").onclick = () => {
  if (tick) { clearInterval(tick); tick = null; }
  else {
    const end = Date.now() + left * 1000;
    tick = setInterval(() => { left = Math.round((end - Date.now()) / 1000); left <= 0 ? finish() : paintTimer(); }, 250);
  }
  paintTimer();
};
$("#reset").onclick = () => { clearInterval(tick); tick = null; left = lenOf(); paintTimer(); };
$("#task").onchange = () => { const t = tasks.find((x) => x.id === $("#task").value); if (t) subjectSel.value = t.subject; };
document.querySelectorAll("[data-min]").forEach((b) => (b.onclick = () => {
  focusMin = Number(b.dataset.min); clearInterval(tick); tick = null; phase = "focus"; left = lenOf();
  document.querySelectorAll("[data-min]").forEach((x) => x.classList.toggle("on", x === b)); paintTimer();
}));

// ---- manual log
$("#log").onsubmit = (e) => {
  e.preventDefault();
  try {
    sessions = addSession(sessions, { subject: $("#lsubject").value, minutes: $("#lminutes").value, date: $("#ldate").value });
    save(); $("#lminutes").value = ""; $("#err").textContent = ""; render();
  } catch (err) { $("#err").textContent = err.message; }
};
fillSubjects();
$("#addsub").onsubmit = (e) => {
  e.preventDefault();
  const v = $("#newsub").value.trim().replace(/\s+/g, " ");
  if (!v) return;
  if (v.length > 30) { $("#suberr").textContent = "أقصى ٣٠ حرف"; return; }
  if (!subjects.some((s) => s.toLowerCase() === v.toLowerCase())) { custom.push(v); localStorage.setItem(CKEY, JSON.stringify(custom)); subjects = mergeSubjects(custom); fillSubjects(); }
  $("#newsub").value = ""; $("#suberr").textContent = ""; render();
};
$("#ldate").value = today();

// ---- render
function render() {
  renderTasks();
  const days = weekDates(today());
  const per = minutesPerDay(sessions, days), max = Math.max(60, ...per);
  $("#week").innerHTML = days.map((d, i) =>
    `<div class="col ${d === today() ? "now" : ""}"><div class="bar" style="height:${Math.max(3, Math.round((per[i] / max) * 108))}px"></div><b>${["ح","ن","ث","ر","خ","ج","س"][i]}</b><small>${per[i] ? formatHours(per[i]) : "·"}</small></div>`).join("");
  const prog = weekProgress(sessions, days, goals, subjects);
  $("#subjects").innerHTML = prog.map((p) =>
    `<li class="${p.met ? "met" : ""}"><span>${esc(label(p.subject))}</span><i style="--w:${p.pct * 100}%"></i><em>${formatHours(p.done)}</em><input type="number" min="0" max="3000" step="15" value="${p.goal || ""}" placeholder="هدف" data-goal="${p.subject}" aria-label="هدف ${esc(label(p.subject))} بالدقايق"></li>`).join("");
  const wk = weekProgress(sessions, days, goals, subjects).filter((p) => p.done > 0), sum = wk.reduce((x, p) => x + p.done, 0);
  const COL = ["#C81E2B", "#D98324", "#4F7A5A", "#3F6E8C", "#8A6A4F", "#B08A3E", "#6B7280", "#A9576B"];
  let acc = 0;
  $("#pie").style.background = sum ? `conic-gradient(${wk.map((p, i) => { const s = acc / sum * 360; acc += p.done; return `${COL[i % COL.length]} ${s}deg ${acc / sum * 360}deg`; }).join(",")})` : "rgba(255,255,255,.08)";
  $("#legend").innerHTML = wk.map((p, i) => `<li><i style="background:${COL[i % COL.length]}"></i>${esc(label(p.subject))}<em>${formatHours(p.done)}</em></li>`).join("") || "<li class='none'>مفيش وقت مسجّل الأسبوع ده.</li>";
  $("#total").textContent = formatHours(per.reduce((a, b) => a + b, 0));
  $("#streak").textContent = streak(sessions, today());
  $("#recent").innerHTML = [...sessions].reverse().slice(0, 6).map((s) =>
    `<li><span>${s.date}</span>${esc(label(s.subject))}<em>${s.minutes} د</em></li>`).join("") || "<li class='none'>لسه مفيش جلسات. شغّل المؤقت وابدأ.</li>";
}
$("#addtask").onsubmit = (e) => {
  e.preventDefault();
  try {
    tasks = addTask(tasks, { title: $("#ttitle").value, subject: $("#tsubject").value, estimate: $("#test").value, due: $("#tdue").value });
    saveTasks(); $("#ttitle").value = ""; $("#test").value = ""; $("#tdue").value = ""; $("#terr").textContent = ""; render();
  } catch (err) { $("#terr").textContent = err.message; }
};
$("#tasklist").onclick = (e) => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const id = b.closest("li").dataset.id;
  if (b.dataset.act === "done") tasks = toggleTask(tasks, id);
  if (b.dataset.act === "del") tasks = removeTask(tasks, id);
  if (b.dataset.act === "focus") { $("#task").value = id; $("#task").onchange(); window.scrollTo({ top: document.querySelector(".timer").offsetTop - 16, behavior: "smooth" }); }
  saveTasks(); render();
};
function renderTasks() {
  const t0 = today(), sel = $("#task").value;
  $("#tasklist").innerHTML = sortTasks(tasks, t0).map((t) => {
    const st = taskStats(sessions, t.id);
    const meta = [label(t.subject), t.due ? (t.due < t0 && !t.done ? "متأخرة " : "آخر ميعاد ") + t.due : "", t.estimate ? `${st.sessions}/${t.estimate} جلسة` : st.sessions ? `${st.sessions} جلسة` : "", st.minutes ? formatHours(st.minutes) : ""].filter(Boolean).join(" · ");
    return `<li data-id="${t.id}" class="${t.done ? "done" : ""}"><button data-act="done" class="chk" aria-label="${t.done ? "شيل العلامة" : "علّمها كخلاص"}" aria-pressed="${t.done}">${t.done ? "✓" : ""}</button><div><b>${esc(t.title)}</b><small>${esc(meta)}</small></div>${t.done ? "" : `<button data-act="focus" class="ghost sm">ركّز</button>`}<button data-act="del" class="ghost sm" aria-label="امسح المهمة">✕</button></li>`;
  }).join("") || "<li class='none'>لسه مفيش مهام. ابدأ بحاجة صغيرة من فوق.</li>";
  $("#open").textContent = tasks.filter((t) => !t.done).length + " مفتوحة";
  const open = tasks.filter((t) => !t.done);
  $("#task").innerHTML = '<option value="">بدون مهمة</option>' + open.map((t) => `<option value="${t.id}">${esc(t.title)}</option>`).join("");
  if (open.some((t) => t.id === sel)) $("#task").value = sel;
}
paintTimer(); render();

$("#subjects").onchange = (e) => {
  const s = e.target.dataset.goal; if (!s) return;
  goals[s] = Math.max(0, Math.round(Number(e.target.value) || 0));
  localStorage.setItem(GKEY, JSON.stringify(goals)); render();
};

// ---- tabs (Tasks / Timer / Report)
function showTab(name) {
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("on", t.id === "tab-" + name));
  document.querySelectorAll(".tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === name));
  try { localStorage.setItem("focus-desk-tab", name); } catch {}
}
document.querySelectorAll(".tabs button").forEach((b) => (b.onclick = () => { showTab(b.dataset.tab); window.scrollTo(0, 0); }));
showTab(localStorage.getItem("focus-desk-tab") || "timer");
const origFocus = $("#tasklist").onclick;
$("#tasklist").addEventListener("click", (e) => { if (e.target.closest('[data-act="focus"]')) showTab("timer"); });
