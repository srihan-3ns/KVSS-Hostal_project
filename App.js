import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import {
  getFirestore, collection, addDoc, query, where, getDocs
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

// Firebase config (yours)
const firebaseConfig = {
  apiKey: "AIzaSyAYGWatqj805wrpM1qdkRRXb4oXHE5N9Xc",
  authDomain: "myhostalapp-b6a0d.firebaseapp.com",
  projectId: "myhostalapp-b6a0d",
  storageBucket: "myhostalapp-b6a0d.firebasestorage.app",
  messagingSenderId: "797143495426",
  appId: "1:797143495426:web:cd37c5da2638538ea9c81b",
  measurementId: "G-6XF0BEZ3F2"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
window.currentUser = null;

// UTIL
const toBase64 = f => new Promise(r => { const rd = new FileReader(); rd.readAsDataURL(f); rd.onload = () => r(rd.result); });

// NAVIGATION
window.showView = (id) => {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  if (id === 'signupPage') loadWardenDropdown();
};

window.toggleWardenSelect = () => {
  const role = document.getElementById('signupRole').value;
  document.getElementById('wardenSelectContainer').style.display =
    role === 'student' ? 'block' : 'none';
};

window.toggleMealOptions = () => {
  const s = document.getElementById('attendanceStatus').value;
  document.getElementById('mealSelectionSection').style.display =
    s === 'absent' ? 'none' : 'block';
  document.getElementById('leaveProofSection').style.display =
    s === 'absent' ? 'block' : 'none';
};

// SIGNUP
async function loadWardenDropdown() {
  const q = query(collection(db, "users"), where("role", "==", "warden"));
  const snap = await getDocs(q);
  document.getElementById('assignWardenId').innerHTML =
    snap.docs.map(d => `<option value="${d.data().user}">${d.data().name}</option>`).join('');
}
window.loadWardenDropdown = loadWardenDropdown;

window.handleSignup = async () => {
  const role = document.getElementById('signupRole').value;
  const roll = document.getElementById('regRollNo').value.trim();
  const name = document.getElementById('regName').value.trim();
  const user = document.getElementById('regUser').value.trim();
  const pass = document.getElementById('regPass').value.trim();
  const warden = role === 'student'
    ? document.getElementById('assignWardenId').value
    : "";

  if (!user || !pass || !name) {
    alert("Fill all fields");
    return;
  }

  await addDoc(collection(db, "users"), { roll, name, user, pass, role, warden });
  alert("Registered successfully!");
  showView('loginPage');

  document.getElementById('regRollNo').value = "";
  document.getElementById('regName').value = "";
  document.getElementById('regUser').value = "";
  document.getElementById('regPass').value = "";
};

// LOGIN
window.handleLogin = async () => {
  const role = document.getElementById('loginRole').value;
  const u = document.getElementById('username').value.trim();
  const p = document.getElementById('password').value.trim();

  const qy = query(
    collection(db, "users"),
    where("user", "==", u),
    where("pass", "==", p),
    where("role", "==", role)
  );
  const snap = await getDocs(qy);
  if (snap.empty) {
    alert("Invalid Login");
    return;
  }

  currentUser = snap.docs[0].data();
  document.getElementById('password').value = "";
  if (role === 'student') {
    document.getElementById('studentNameDisplay').innerText = currentUser.name;
    showView('studentApp');
  } else {
    showView('wardenApp');
    refreshWardenDashboard();
  }
};

// DAILY SUBMIT
window.submitDailyStatus = async () => {
  const btn = document.getElementById('submitBtn');
  btn.innerText = "Syncing Cloud...";
  btn.disabled = true;

  const status = document.getElementById('attendanceStatus').value;
  const now = new Date();
  const date = now.toISOString().slice(0,10);  // yyyy-mm-dd
  const month = date.slice(0,7);               // yyyy-mm

  // default meals based on status
  let tiffin = "hostel", lunch = "hostel", dinner = "hostel";
  if (status === "half") {
    tiffin = "absent";
  }
  if (status === "absent") {
    tiffin = lunch = dinner = "absent";
  }

  let entry = {
    roll: currentUser.roll,
    name: currentUser.name,
    warden: currentUser.warden,
    status,
    date,
    month,
    tiffin,
    lunch,
    dinner,
    ts: Date.now()
  };

  if (status === 'absent') {
    const file = document.getElementById('absentProof').files[0];
    if (!file) {
      alert("Proof required");
      btn.disabled = false;
      btn.innerText = "Submit Today’s Status";
      return;
    }
    entry.letter = document.getElementById('leaveLetter').value;
    entry.proof = await toBase64(file);
  }

  await addDoc(collection(db, "logs"), entry);
  alert("Submitted to Cloud! ✅");

  btn.innerText = "Submit Today’s Status";
  btn.disabled = false;
  document.getElementById('leaveLetter').value = "";
  document.getElementById('absentProof').value = "";
};

// WARDEN DASHBOARD
window.refreshWardenDashboard = async () => {
  const today = new Date().toISOString().slice(0,10);
  document.getElementById('todayDisplay').innerText = today;

  const qy = query(
    collection(db, "logs"),
    where("date", "==", today),
    where("warden", "==", currentUser.user)
  );
  const snap = await getDocs(qy);
  const logs = snap.docs.map(d => d.data())
    .sort((a,b) => (a.roll || "").localeCompare(b.roll || "", undefined, {numeric:true}));

  document.getElementById('statClg').innerText = logs.filter(l => l.status === 'clg').length;
  document.getElementById('statHalf').innerText = logs.filter(l => l.status === 'half').length;
  document.getElementById('statAbsent').innerText = logs.filter(l => l.status === 'absent').length;

  document.getElementById('wardenData').innerHTML = logs.map(l => `
    <tr>
      <td>${l.roll || "-"}</td>
      <td>${l.name}</td>
      <td>${l.status.toUpperCase()}</td>
      <td>${emojiMeal(l.tiffin)}</td>
      <td>${emojiLunch(l.lunch)}</td>
      <td>${emojiMeal(l.dinner)}</td>
      <td>${l.status === 'absent'
        ? `<button onclick="viewProof('${l.ts}')">View</button>`
        : '-'}</td>
      <td><button onclick="showMonthlyFor('${l.roll}','${l.month}')">📆</button></td>
    </tr>`).join('');
};

function emojiMeal(v) {
  if (v === "hostel") return "🍛";
  if (v === "absent") return "❌";
  return "-";
}

function emojiLunch(v) {
  if (v === "hostel") return "🍛 Hostel";
  if (v === "box") return "🍱 Box";
  if (v === "absent") return "❌";
  return "-";
}

window.filterTable = () => {
  const term = document.getElementById('searchBar').value.toLowerCase();
  document.querySelectorAll('#wardenData tr').forEach(tr => {
    const roll = tr.children[0].innerText.toLowerCase();
    tr.style.display = roll.includes(term) ? "" : "none";
  });
};

// MONTHLY PER STUDENT
async function getStudentMonthlyMess(roll, month) {
  const qy = query(
    collection(db, "logs"),
    where("roll", "==", roll),
    where("month", "==", month)
  );
  const snap = await getDocs(qy);
  const logs = snap.docs.map(d => d.data());

  let tHostel=0,tAbsent=0;
  let lHostel=0,lBox=0,lAbsent=0;
  let dHostel=0,dAbsent=0;

  logs.forEach(l => {
    if (l.tiffin === "hostel") tHostel++;
    if (l.tiffin === "absent") tAbsent++;
    if (l.lunch === "hostel") lHostel++;
    if (l.lunch === "box") lBox++;
    if (l.lunch === "absent") lAbsent++;
    if (l.dinner === "hostel") dHostel++;
    if (l.dinner === "absent") dAbsent++;
  });

  return { tHostel,tAbsent,lHostel,lBox,lAbsent,dHostel,dAbsent };
}

window.showStudentMonthly = async () => {
  const month = new Date().toISOString().slice(0,7);
  const totals = await getStudentMonthlyMess(currentUser.roll, month);
  const box = document.getElementById('studentMonthlyBox');
  box.innerHTML = `
    <h4>📆 ${month}</h4>
    <p>🍞 Tiffin - Hostel: ${totals.tHostel}, Absent: ${totals.tAbsent}</p>
    <p>🍛 Lunch - Hostel: ${totals.lHostel}, Box: ${totals.lBox}, Absent: ${totals.lAbsent}</p>
    <p>🍽 Dinner - Hostel: ${totals.dHostel}, Absent: ${totals.dAbsent}</p>
  `;
};

window.showMonthlyFor = async (roll, month) => {
  const totals = await getStudentMonthlyMess(roll, month);
  document.getElementById('modalTitle').innerText = `Monthly Mess for ${roll} (${month})`;
  document.getElementById('modalText').innerHTML = `
    🍞 Tiffin - Hostel: ${totals.tHostel}, Absent: ${totals.tAbsent}<br>
    🍛 Lunch - Hostel: ${totals.lHostel}, Box: ${totals.lBox}, Absent: ${totals.lAbsent}<br>
    🍽 Dinner - Hostel: ${totals.dHostel}, Absent: ${totals.dAbsent}
  `;
  document.getElementById('modalMedia').innerHTML = "";
  document.getElementById('mainModal').style.display = 'block';
};

// QR FOR STUDENT
window.generateMyQR = () => {
  const container = document.getElementById('studentQR');
  container.innerHTML = "";
  const payload = {
    roll: currentUser.roll,
    name: currentUser.name,
    month: new Date().toISOString().slice(0,7),
    tag: "🍱 ELITE MESS"
  };
  new QRCode(container, {
    text: JSON.stringify(payload),
    width: 220,
    height: 220,
    colorDark: "#000000",
    colorLight: "#ffffff",
    correctLevel: QRCode.CorrectLevel.H
  });
};

// VIEW PROOF
window.viewProof = async (ts) => {
  const qy = query(collection(db, "logs"), where("ts", "==", parseInt(ts)));
  const snap = await getDocs(qy);
  if (snap.empty) return;
  const log = snap.docs[0].data();
  document.getElementById('modalTitle').innerText = `Evidence for ${log.roll}`;
  document.getElementById('modalText').innerText = log.letter || "";
  if (log.proof && log.proof.includes('video')) {
    document.getElementById('modalMedia').innerHTML =
      `<video src="${log.proof}" controls width="100%"></video>`;
  } else if (log.proof) {
    document.getElementById('modalMedia').innerHTML =
      `<img src="${log.proof}" width="100%">`;
  } else {
    document.getElementById('modalMedia').innerHTML = "No media.";
  }
  document.getElementById('mainModal').style.display = 'block';
};

// MODAL + LOGOUT
window.closeModal = () => document.getElementById('mainModal').style.display = 'none';

window.logout = () => {
  const u = document.getElementById('username');
  const p = document.getElementById('password');
  if (u) u.value = "";
  if (p) p.value = "";
  location.reload();
};

// DIRECT SIGNUP MODE (optional)
window.onload = () => {
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('mode') === 'signup') showView('signupPage');
};
