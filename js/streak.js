import { db } from "./firebase.js";
import { doc, updateDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { dayKey, yesterdayKey } from "./ui.js";

// أي إنجاز (مهمة أو تسجيل عادة) بيحسب اليوم في الستريك
export function touchStreak(me) {
  const t = dayKey();
  if (me.lastDay === t) return;
  const streak = me.lastDay === yesterdayKey() ? (me.streak || 0) + 1 : 1;
  return updateDoc(doc(db, "users", me.uid), { streak, best: Math.max(me.best || 0, streak), lastDay: t });
}
