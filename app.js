import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, addDoc, deleteDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
// Keeps a copy on the phone so the app works offline
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

const $ = id => document.getElementById(id);
let uid, customers = [], entries = [], selected = null, stops = [];

const fail = e => $("msg").textContent = "ችግር ተፈጥሯል (Error): " + (e.code || e.message);
const col = name => collection(db, "users", uid, name);
// Money is stored in cents to avoid rounding errors
const birr = c => (c / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }) + " ብር";
const balance = id => entries.filter(e => e.customerId === id)
  .reduce((sum, e) => sum + (e.type === "credit" ? e.cents : -e.cents), 0);

function row(text, value, cls) {
  const li = document.createElement("li"), a = document.createElement("span"), b = document.createElement("span");
  a.textContent = text; b.textContent = value; b.className = cls;
  li.append(a, b);
  return li;
}

function render() {
  $("home").hidden = !uid || !!selected;
  $("detail").hidden = !uid || !selected;
  $("total").textContent = birr(customers.reduce((s, c) => s + Math.max(balance(c.id), 0), 0));
  const q = $("search").value.toLowerCase();
  $("customers").replaceChildren(...customers
    .filter(c => (c.name + c.phone).toLowerCase().includes(q))
    .sort((a, b) => balance(b.id) - balance(a.id))
    .map(c => {
      const li = row(c.name, birr(balance(c.id)), balance(c.id) > 0 ? "owes" : "paid");
      li.onclick = () => { selected = c.id; render(); };
      return li;
    }));
  const c = customers.find(c => c.id === selected);
  if (!c) return;
  const owed = balance(c.id);
  $("who").textContent = `${c.name} (${c.phone})`;
  $("balance").textContent = birr(owed);
  $("sms").hidden = owed <= 0;
  const text = `ሰላም ${c.name}፣ ያለብዎት ቀሪ ዱቤ ${birr(owed)} ነው። እባክዎ ሲመችዎ ይክፈሉ። እናመሰግናለን።`;
  $("sms").href = `sms:${c.phone}?body=${encodeURIComponent(text)}`;
  $("entries").replaceChildren(...entries.filter(e => e.customerId === c.id)
    .sort((a, b) => b.at - a.at)
    .map(e => {
      const li = row(`${new Date(e.at).toLocaleDateString("en-GB")} ${e.note}`,
        (e.type === "credit" ? "+" : "−") + birr(e.cents), e.type === "credit" ? "owes" : "paid");
      const del = document.createElement("button");
      del.textContent = "ሰርዝ";
      del.onclick = () => confirm("ይሰረዝ? (Delete?)") && deleteDoc(doc(col("entries"), e.id)).catch(fail);
      li.append(del);
      return li;
    }));
}

onAuthStateChanged(auth, user => {
  stops.forEach(stop => stop());
  uid = user?.uid; customers = []; entries = []; selected = null;
  $("login").hidden = !!user; $("logout").hidden = !user; $("msg").textContent = "";
  const listen = (name, set) => onSnapshot(col(name), snap => {
    set(snap.docs.map(d => ({ id: d.id, ...d.data() }))); render();
  }, fail);
  stops = user ? [listen("customers", v => customers = v), listen("entries", v => entries = v)] : [];
  render();
});

const creds = () => [auth, $("email").value, $("password").value];
$("login").onsubmit = e => { e.preventDefault(); signInWithEmailAndPassword(...creds()).catch(fail); };
$("signup").onclick = () => $("login").reportValidity() && createUserWithEmailAndPassword(...creds()).catch(fail);
$("reset").onclick = () => sendPasswordResetEmail(auth, $("email").value)
  .then(() => $("msg").textContent = "ኢሜይልዎን ይመልከቱ (Check your email)").catch(fail);
$("logout").onclick = () => signOut(auth);
$("search").oninput = render;
$("back").onclick = () => { selected = null; render(); };

// Writes are not awaited: offline they finish only after the phone reconnects
$("addCustomer").onsubmit = e => {
  e.preventDefault();
  addDoc(col("customers"), { name: $("name").value.trim(), phone: $("phone").value.trim() }).catch(fail);
  e.target.reset();
};
$("addEntry").onsubmit = e => {
  e.preventDefault();
  const cents = Math.round(Number($("amount").value) * 100);
  if (!(cents > 0)) return;
  addDoc(col("entries"), { customerId: selected, type: e.submitter?.value || "credit", cents,
    note: $("note").value.trim(), at: Date.now() }).catch(fail);
  e.target.reset();
};

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
