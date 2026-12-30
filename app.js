import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, addDoc, updateDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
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
const balance = id => entries.filter(e => e.customerId === id && !e.voided)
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
  const today = entries.filter(e => !e.voided && new Date(e.at).toDateString() === new Date().toDateString());
  const sum = type => birr(today.filter(e => e.type === type).reduce((s, e) => s + e.cents, 0));
  $("stats").textContent = `ዛሬ ዱቤ (Credit today): ${sum("credit")}
ዛሬ የተከፈለ (Collected today): ${sum("payment")}
ደንበኞች (Customers): ${customers.length}, ዕዳ ያለባቸው (owing): ${customers.filter(c => balance(c.id) > 0).length}`;
  const q = $("search").value.toLowerCase();
  $("customers").replaceChildren(...customers
    .filter(c => (c.name + c.phone).toLowerCase().includes(q) && (q || !c.archived || balance(c.id) > 0))
    .sort((a, b) => balance(b.id) - balance(a.id))
    .map(c => {
      const li = row(c.name, birr(balance(c.id)), balance(c.id) > 0 ? "owes" : "paid");
      li.onclick = () => open(c);
      return li;
    }));
  const c = customers.find(c => c.id === selected);
  if (!c) return;
  const owed = balance(c.id);
  $("who").textContent = `${c.name} (${c.phone})`;
  $("balance").textContent = birr(owed);
  $("sms").hidden = owed <= 0;
  $("archive").textContent = c.archived ? "መልስ (Restore)" : "አቦዝን (Deactivate)";
  const text = `ሰላም ${c.name}፣ ያለብዎት ቀሪ ዱቤ ${birr(owed)} ነው። እባክዎ ሲመችዎ ይክፈሉ። እናመሰግናለን።`;
  $("sms").href = `sms:${c.phone}?body=${encodeURIComponent(text)}`;
  let running = 0;
  const rows = entries.filter(e => e.customerId === c.id).sort((a, b) => a.at - b.at).map(e => {
    if (!e.voided) running += e.type === "credit" ? e.cents : -e.cents;
    const li = row(`${new Date(e.at).toLocaleDateString("en-GB")} ${e.note} ${e.method || ""}\nቀሪ (Balance): ${birr(running)}`,
      (e.type === "credit" ? "+" : "−") + birr(e.cents), e.type === "credit" ? "owes" : "paid");
    if (e.voided) li.className = "voided";
    else {
      const undo = document.createElement("button");
      undo.textContent = "ሰርዝ";
      undo.onclick = () => {
        if (e.type === "credit" && e.cents > balance(c.id))
          return alert("መጀመሪያ ክፍያውን ይሰርዙ (Cancel the payment first)");
        if (confirm("ይሰረዝ? (Cancel this record?)"))
          updateDoc(doc(col("entries"), e.id), { voided: Date.now() }).catch(fail);
      };
      li.append(undo);
    }
    return li;
  });
  $("entries").replaceChildren(...rows.reverse());
}

function open(c) {
  selected = c.id;
  $("editName").value = c.name; $("editPhone").value = c.phone;
  $("addEntry").reset(); $("msg").textContent = "";
  render();
}
const saveCustomer = data => updateDoc(doc(col("customers"), selected), data).catch(fail);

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

$("editCustomer").onsubmit = e => {
  e.preventDefault();
  saveCustomer({ name: $("editName").value.trim(), phone: $("editPhone").value.trim() });
};
$("archive").onclick = () => {
  if (balance(selected) > 0) return alert("ዕዳ ስላለበት አይቻልም (Customer still owes money)");
  saveCustomer({ archived: !customers.find(c => c.id === selected).archived });
};

let lastSave = 0;
// Writes are not awaited: offline they finish only after the phone reconnects
$("addCustomer").onsubmit = e => {
  e.preventDefault();
  addDoc(col("customers"), { name: $("name").value.trim(), phone: $("phone").value.trim() }).catch(fail);
  e.target.reset();
};
$("addEntry").onsubmit = e => {
  e.preventDefault();
  const cents = Math.round(Number($("amount").value) * 100);
  if (!(cents > 0) || Date.now() - lastSave < 1500) return;  // ignores double taps
  const type = e.submitter?.value || "credit";
  if (type === "payment" && cents > balance(selected))
    return alert("ክፍያው ከዕዳው ይበልጣል (Payment is more than the debt)");
  lastSave = Date.now(); $("msg").textContent = "";
  addDoc(col("entries"), { customerId: selected, type, cents,
    ...(type === "payment" && { method: $("method").value }),
    note: $("note").value.trim(), at: Date.now() }).catch(fail);
  e.target.reset();
};

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
