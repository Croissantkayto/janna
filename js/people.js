import { db } from "./firebase.js";
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { $, esc, avatar, who, liveStreak, badges, dayKey } from "./ui.js";
import { users } from "./store.js";

const rows = d => d.docs.map(x => ({ id: x.id, ...x.data() }));

export async function openProfile(uid) {
  const u = users[uid]; if (!u) return;
  $("#view-body").innerHTML = `<p class="muted">بحمّل…</p>`;
  $("#view-dialog").showModal();
  const [t, h, p, l] = await Promise.all([
    getDocs(collection(db, "tasks")), getDocs(collection(db, "habits")),
    getDocs(query(collection(db, "habitProgress"), where("uid", "==", uid))),
    getDocs(query(collection(db, "taskLogs"), where("uid", "==", uid)))
  ]);
  const tasks = rows(t), habits = rows(h), logs = l.docs.map(x => x.data());
  const prog = Object.fromEntries(p.docs.map(x => [x.data().habitId, x.data().progress]));
  const once = tasks.filter(x => x.type !== "daily" && x.done?.[uid]);
  const days7 = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return dayKey(d); });
  const daily = tasks.filter(x => x.type === "daily").map(x => {
    const ls = logs.filter(g => g.taskId === x.id);
    return { ...x, total: ls.reduce((s, g) => s + g.count, 0), ls };
  }).filter(x => x.total);

  const hab = habits.filter(x => prog[x.id]).map(x => {
    const pc = Math.min(100, Math.round(prog[x.id] / x.target * 100));
    return `<div class="vrow"><span>${esc(x.title)} <small class="muted">${prog[x.id]}/${x.target} ${esc(x.unit)}</small></span><i class="bar"><b style="width:${pc}%"></b></i></div>`;
  }).join("") || `<small class="muted">لسه ما بدأش عادات.</small>`;

  const rec = daily.map(x => `<div class="vrow"><span>🔁 ${esc(x.title)} <small class="muted">عملها ${x.total} مرة</small></span>
    <div class="sqs">${days7.map(d => { const c = x.ls.find(g => g.date === d)?.count || 0;
      return `<i class="sq ${c ? (c >= (x.perDay || 1) ? "l2" : "l1") : ""}" title="${d}: ${c}"></i>`; }).join("")}</div></div>`).join("")
    || `<small class="muted">مفيش مهام متكررة لسه.</small>`;

  $("#view-body").innerHTML = `
    <div class="vhead">${avatar(u, 72)}<h3>${who(u)}</h3>
      <div class="vstats"><div><b>${u.points || 0}</b>نقطة</div><div><b>🔥 ${liveStreak(u)}</b>ستريك</div><div><b>${u.best || 0}</b>أفضل ستريك</div></div>
      <div class="vbadges">${badges(u).map(b => `<span>${b}</span>`).join("")}</div></div>
    <div class="vsec"><h4>العادات</h4>${hab}</div>
    <div class="vsec"><h4>المهام المتكررة (آخر 7 أيام)</h4>${rec}</div>
    <div class="vsec"><h4>مهام خلّصها (${once.length})</h4>${once.slice(0, 15).map(x => `<div>✓ ${esc(x.title)}</div>`).join("") || `<small class="muted">لسه مفيش.</small>`}</div>`;
}
