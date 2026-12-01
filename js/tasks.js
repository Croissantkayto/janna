import { db } from "./firebase.js";
import { collection, addDoc, setDoc, onSnapshot, query, where, orderBy, doc, updateDoc, deleteDoc, deleteField, increment, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { $, CATS, catOptions, esc, avatar, dayKey, DAYS } from "./ui.js";
import { users, onUsers } from "./store.js";
import { logActivity } from "./feed.js";
import { touchStreak } from "./streak.js";

const TASK_POINTS = 10;
const CHECK = `<button class="check" aria-label="تم"><svg viewBox="0 0 20 20"><path d="M4 10l4 4 8-8"/></svg></button>`;
let tasks = [], logs = [], filter = "all", today = dayKey();

export function initTasks(getMe) {
  $("#task-cat").innerHTML = catOptions();
  $("#rec-days").innerHTML = DAYS.map((d, i) => `<label class="day"><input type="checkbox" value="${i}"><span>${d}</span></label>`).join("");
  $("#task-type").onchange = e => ($("#rec-opts").hidden = e.target.value !== "daily");

  const cnt = (t, me) => logs.find(l => l.taskId === t.id && l.uid === me.uid)?.count || 0;
  const del = (t, me) => t.createdBy === me.uid ? `<button class="del" aria-label="حذف">×</button>` : "";
  const chip = t => { const c = CATS[t.category] || CATS.personal; return `<span class="cat" style="background:${c.color}">${c.label}</span>`; };

  const render = () => {
    const me = getMe(); if (!me) return;
    $("#filters").innerHTML = [["all", "الكل"], ...Object.entries(CATS).map(([k, c]) => [k, c.label])]
      .map(([k, l]) => `<button class="chip ${filter === k ? "on" : ""}" data-f="${k}">${l}</button>`).join("");
    const ok = t => filter === "all" || t.category === filter, wd = new Date().getDay();

    // المتكررة: بتظهر في أيامها، وبتختفي لما تخلّص عدد مرات اليوم
    const daily = tasks.filter(t => t.type === "daily" && ok(t) && (!t.days?.length || t.days.includes(wd)));
    const pending = daily.filter(t => cnt(t, me) < (t.perDay || 1));
    $("#daily-sum").textContent = daily.length ? `النهاردة: ${daily.length - pending.length} / ${daily.length}` : "";
    $("#daily").innerHTML = pending.map(t => {
      const per = t.perDay || 1, oth = logs.filter(l => l.taskId === t.id && l.uid !== me.uid).map(l => users[l.uid]).filter(Boolean);
      return `<li class="task" data-id="${t.id}">${CHECK}<span class="t">${esc(t.title)}</span>
        ${per > 1 ? `<span class="rep">${cnt(t, me)}/${per}</span>` : ""}${chip(t)}
        <span class="stack" title="${oth.map(u => esc(u.name)).join("، ")}">${oth.slice(0, 4).map(u => avatar(u, 26)).join("")}</span>${del(t, me)}</li>`;
    }).join("") || `<li class="empty">${daily.length ? "خلّصت كل مهام النهاردة 🎉" : "مفيش مهام متكررة النهاردة."}</li>`;

    $("#tasks").innerHTML = tasks.filter(t => t.type !== "daily" && ok(t)).map(t => {
      const oth = Object.entries(t.done || {}).filter(([id]) => id !== me.uid).map(([, u]) => u);
      return `<li class="task ${t.done?.[me.uid] ? "mine" : ""}" data-id="${t.id}">${CHECK}<span class="t">${esc(t.title)}</span>${chip(t)}
        <span class="stack" title="${oth.map(u => esc(u.name)).join("، ")}">${oth.slice(0, 4).map(u => avatar(u, 26)).join("")}</span>${del(t, me)}</li>`;
    }).join("") || `<li class="empty">مفيش مهام لسه. ابدأ بأول واحدة!</li>`;
  };

  $("#filters").onclick = e => { const f = e.target.dataset.f; if (f) { filter = f; render(); } };

  $("#task-form").onsubmit = async e => {
    e.preventDefault(); const me = getMe(), type = $("#task-type").value;
    const title = $("#task-title").value.trim(); if (!title) return;
    const data = { title, category: $("#task-cat").value, points: TASK_POINTS, createdBy: me.uid, createdAt: serverTimestamp(), type };
    if (type === "daily") {
      data.days = [...document.querySelectorAll("#rec-days input:checked")].map(i => +i.value);
      data.perDay = +$("#rec-per").value;
    } else data.done = {};
    await addDoc(collection(db, "tasks"), data);
    $("#task-title").value = "";
  };

  const onClick = async e => {
    const li = e.target.closest(".task"); if (!li) return;
    const t = tasks.find(x => x.id === li.dataset.id), me = getMe();
    if (e.target.closest(".del")) return deleteDoc(doc(db, "tasks", t.id));
    if (!e.target.closest(".check")) return;
    if (t.type === "daily") {
      const n = cnt(t, me), per = t.perDay || 1; if (n >= per) return;
      await setDoc(doc(db, "taskLogs", `${t.id}_${me.uid}_${today}`), { taskId: t.id, uid: me.uid, date: today, count: increment(1) }, { merge: true });
      await updateDoc(doc(db, "users", me.uid), { points: increment(t.points) });
      logActivity(me, `عمل «${t.title}»${per > 1 ? ` (${n + 1}/${per})` : ""} 🔁`, "task");
      touchStreak(me);
    } else {
      const was = !!t.done?.[me.uid];
      await updateDoc(doc(db, "tasks", t.id), {
        [`done.${me.uid}`]: was ? deleteField() : { name: me.name, nickname: me.nickname || "", photoURL: me.photoURL || "", at: Date.now() }
      });
      await updateDoc(doc(db, "users", me.uid), { points: increment(was ? -t.points : t.points) });
      if (!was) { logActivity(me, `خلّص مهمة «${t.title}»`, "task"); touchStreak(me); }
    }
  };
  $("#tasks").onclick = $("#daily").onclick = onClick;

  // سجل النهاردة لكل المستخدمين؛ بيتجدد لما اليوم يتغير
  let offLogs = null;
  const watchLogs = () => {
    offLogs?.(); today = dayKey();
    offLogs = onSnapshot(query(collection(db, "taskLogs"), where("date", "==", today)), s => { logs = s.docs.map(d => d.data()); render(); });
  };
  watchLogs();
  const timer = setInterval(() => dayKey() !== today && watchLogs(), 60000);
  const offUsers = onUsers(render);
  const offTasks = onSnapshot(query(collection(db, "tasks"), orderBy("createdAt", "desc")), s => {
    tasks = s.docs.map(d => ({ id: d.id, ...d.data() })); render();
  });
  return () => { offTasks(); offLogs?.(); offUsers(); clearInterval(timer); };
}
