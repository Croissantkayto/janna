import { db } from "./firebase.js";
import { collection, addDoc, onSnapshot, query, orderBy, limit, doc, updateDoc, arrayUnion, arrayRemove }
  from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { $, avatar, who, esc, toast, ago, liveStreak } from "./ui.js";
import { users, onUsers } from "./store.js";
import { openProfile } from "./people.js";

export const logActivity = (me, text, type) =>
  addDoc(collection(db, "activity"), {
    uid: me.uid, name: me.name, nickname: me.nickname || "", photoURL: me.photoURL || "",
    text, type, at: Date.now(), cheers: []
  });

export function initFeed(uid) {
  let first = true, mode = "points", acts = [];

  const renderFeed = () => {
    $("#feed").innerHTML = acts.map(a => `<li data-id="${a.id}" data-uid="${a.uid}">${avatar(a, 34)}<div><b>${who(a)}</b> ${esc(a.text)}
      <time>${ago(a.at)}</time><button class="cheer ${a.cheers?.includes(uid) ? "on" : ""}">👏 ${a.cheers?.length || ""}</button></div></li>`
    ).join("") || `<li class="muted">لسه مفيش نشاط.</li>`;
  };

  $("#feed").onclick = e => {
    const li = e.target.closest("li[data-id]"); if (!li) return;
    if (e.target.closest(".cheer")) {
      const a = acts.find(x => x.id === li.dataset.id), has = a.cheers?.includes(uid);
      updateDoc(doc(db, "activity", a.id), { cheers: has ? arrayRemove(uid) : arrayUnion(uid) });
    } else if (e.target.closest(".av, b")) openProfile(li.dataset.uid);
  };

  const off1 = onSnapshot(query(collection(db, "activity"), orderBy("at", "desc"), limit(25)), snap => {
    if (!first) snap.docChanges().forEach(c => {
      const a = c.doc.data();
      if (c.type === "added" && a.uid !== uid)
        toast(`${avatar(a, 28)}<span><b>${who(a)}</b> ${esc(a.text)} 🔥 يلا دورك!</span>`);
    });
    first = false;
    acts = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderFeed();
  });

  // لوحة الترتيب: نقاط أو ستريك
  const tabs = () => ($("#board-tabs").innerHTML = [["points", "النقاط"], ["streak", "الستريك 🔥"]]
    .map(([k, l]) => `<button class="chip ${mode === k ? "on" : ""}" data-m="${k}">${l}</button>`).join(""));
  const board = () => {
    const list = Object.values(users).sort((a, b) => mode === "points"
      ? (b.points || 0) - (a.points || 0) : liveStreak(b) - liveStreak(a) || (b.best || 0) - (a.best || 0)).slice(0, 10);
    $("#board").innerHTML = list.map((u, i) => `<li data-uid="${u.uid}"><span class="n">${i + 1}</span>${avatar(u, 30)}<span>${who(u)}</span>
      <span class="p">${mode === "points" ? u.points || 0 : "🔥 " + liveStreak(u)}</span></li>`).join("");
  };
  $("#board-tabs").onclick = e => { if (e.target.dataset.m) { mode = e.target.dataset.m; tabs(); board(); } };
  $("#board").onclick = e => { const li = e.target.closest("li"); if (li) openProfile(li.dataset.uid); };
  tabs();
  const off2 = onUsers(() => { board(); renderFeed(); });
  return () => { off1(); off2(); };
}
