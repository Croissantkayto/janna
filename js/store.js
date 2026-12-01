// كاش مشترك لكل المستخدمين (اسم/صورة/نقاط/ستريك) عشان باقي الملفات تستخدمه
import { db } from "./firebase.js";
import { collection, onSnapshot } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export const users = {};
const subs = new Set();
export const onUsers = fn => { subs.add(fn); fn(users); return () => subs.delete(fn); };

export const watchUsers = () => onSnapshot(collection(db, "users"), s => {
  s.docChanges().forEach(c => c.type === "removed" ? delete users[c.doc.id] : (users[c.doc.id] = { uid: c.doc.id, ...c.doc.data() }));
  subs.forEach(f => f(users));
});
