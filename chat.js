// chat.js - chat logic, local rule-based AI, and Firestore persistence
import { db, auth } from './script.js';
import { collection, addDoc, query, where, orderBy, getDocs } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// UI hooks
const messagesEl = document.getElementById('messages');
const chatInput = document.getElementById('chatInput');
const sendBtn = document.getElementById('sendBtn');
const chatWarning = document.getElementById('chatWarning');

const personalPatterns = [
  /(?:account number|acc(?:ount)?\s?no|bank account|ifsc|upi id|card number|credit card|cvv|pin|ssn|aadhar|passport)/i,
  /\b\d{9,19}\b/
];
const financeKeywords = ["money","budget","save","savings","invest","investing","expense","expenses","income","salary","loan","debt","financial","finance","retire","pension","tax","business","economy","spend","spending","manage","sustain","grow","portfolio","savings","emergency","fund","sip","mutual"];

function containsFinance(text){ const t=(text||"").toLowerCase(); return financeKeywords.some(k=>t.includes(k)); }
function containsPersonalData(text){ return personalPatterns.some(rx=>rx.test(text||"")); }

function appendMessage(text, who="bot"){
  const d = document.createElement('div');
  d.className = 'msg' + (who==="you" ? ' you' : '');
  d.innerText = text;
  messagesEl.appendChild(d);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

async function saveChatMessage(uid, role, text){
  if(containsPersonalData(text)) text = "[REDACTED - personal info omitted]";
  try{
    if(uid){
      await addDoc(collection(db, "chats"), { uid, role, text, time: Date.now() });
    }
  }catch(e){ console.error("saveChat error", e); }
}

async function loadChatHistory(){
  messagesEl.innerHTML = '';
  const user = auth.currentUser;
  if(!user){ appendMessage("Please sign in with Google to use the AI Advisor (click Get Started).", "bot"); return; }
  try{
    const q = query(collection(db, "chats"), where("uid","==", user.uid), orderBy("time"));
    const snap = await getDocs(q);
    if(snap.empty){ appendMessage("Hi — I'm MoneySmart Buddy! Tell me how much money you want to manage and what it's for, and I'll give detailed guidance.", "bot"); return; }
    snap.forEach(s=>{ const m = s.data(); appendMessage(m.text, m.role==='user' ? 'you' : 'bot'); });
    appendMessage("You can ask about budgeting, saving, investing, or business finance. I won't request bank details.", "bot");
  }catch(e){ console.error("load history", e); appendMessage("Could not load chat history.", "bot"); }
}

window.loadChatHistory = loadChatHistory;

// detailed rule-based reply
function makeDetailedAdvice(userText, recentMessages=[]){
  if(!containsFinance(userText)) return "Error: I only answer finance, business, or economy related questions.";
  if(containsPersonalData(userText)) return "Warning: Detected personal/bank-like info. Remove it and try again.";

  let reply = "Here’s a detailed, practical plan you can use:\n\n";
  const amountMatch = userText.match(/(?:₹|\bINR\s?)?\s*([0-9,]+(?:\.[0-9]+)?)/) || userText.match(/(\d+(?:\.\d+)?)\s*(?:rupees|rs|inr)/i);
  const amount = amountMatch ? Number(amountMatch[1].replace(/,/g,'')) : null;
  const horizonMatch = userText.match(/(\b\d+\s?(?:days|day|weeks|week|months|month|years|year)\b)/i);
  const horizon = horizonMatch ? horizonMatch[0] : null;
  const categoryMatch = userText.match(/\b(food|education|bills|rent|investment|invest|investing|business|saving|savings|travel|shopping|entertainment|debt|loan)\b/i);
  const category = categoryMatch ? categoryMatch[0] : "general";

  if(amount) reply += `• Amount: ₹${amount.toLocaleString()}.\n`;
  if(horizon) reply += `• Time horizon: ${horizon}.\n`;
  reply += `• Category: ${category}.\n\n`;

  if(/(invest|investment|investing|grow|growth)/i.test(userText)){
    reply += "Recommendation (growth-focused):\n- Emergency buffer: 10–20% (liquid savings).\n- Short-term goals: 20–30% in high-yield savings or short-term fixed.\n- Long-term growth: 40–60% into diversified low-cost index funds or SIPs.\n- Small experiment: 5–10% to learn.\n\n";
  } else if(/(bills|rent|food|essentials|expenses|spend|spending)/i.test(userText)){
    reply += "Recommendation (budgeting & expense control):\n- Essentials: ~50%.\n- Automate savings: 20%.\n- Debt/invest: 20%.\n- Cut 10% from largest expense and redirect.\n\n";
  } else if(/(loan|debt|payoff)/i.test(userText)){
    reply += "Recommendation (debt-first):\n- Pay highest-interest debt first.\n- Keep small emergency buffer (~10%).\n\n";
  } else {
    reply += "General smart-split:\n- Essentials: 50%\n- Save: 20%\n- Invest: 20%\n- Discretionary: 10%\n\n";
  }

  reply += "Practical tips:\n• Automate transfers on payday.\n• Track top 1–2 expense categories and cut 10% from largest.\n• Small consistent investing wins (SIP).\n\n";
  reply += "If you want exact steps, tell me amount and horizon (e.g., '₹15000 for 3 months').";
  return reply;
}

sendBtn.addEventListener('click', async ()=>{
  const text = chatInput.value.trim();
  if(!text) return;
  appendMessage(text, 'you');
  chatInput.value = '';
  if(containsPersonalData(text)){ appendMessage("Warning: That looks like personal/bank information. I cannot accept or store such details.", 'bot'); return; }
  if(!containsFinance(text)){ appendMessage("Error: I only answer finance, business, or economy related questions.", 'bot'); return; }
  const user = auth.currentUser;
  if(user) await saveChatMessage(user.uid, 'user', text);
  let recent = [];
  try{
    if(user){
      const q = query(collection(db, "chats"), where("uid","==", user.uid), orderBy("time"));
      const snap = await getDocs(q);
      snap.forEach(s=> recent.push(s.data()));
    }
  }catch(e){ console.warn("memory fetch failed", e); }
  appendMessage("Thinking...", "bot");
  await new Promise(r=>setTimeout(r, 600));
  messagesEl.removeChild(messagesEl.lastChild);
  const reply = makeDetailedAdvice(text, recent);
  appendMessage(reply, 'bot');
  if(user) await saveChatMessage(user.uid, 'bot', reply);
});

// feedback submit uses Firestore
const submitFb = document.getElementById('submitFb');
const ratingSelect = document.getElementById('ratingSelect');
const fbText = document.getElementById('fbText');
const fbStatus = document.getElementById('fbStatus');

submitFb.addEventListener('click', async ()=>{
  const r = ratingSelect.value;
  const msg = fbText.value.trim();
  const user = auth.currentUser;
  if(!user){ fbStatus.innerText = "Please sign in to submit feedback."; return; }
  try{
    await addDoc(collection(db, "feedback"), { uid: user.uid, email: user.email, rating: Number(r), msg, time: Date.now() });
    fbStatus.innerText = "Thanks! Feedback saved.";
    fbText.value = "";
  }catch(e){ console.error(e); fbStatus.innerText = "Could not save feedback."; }
});

// admin loader (exposed)
window.loadAdminData = async function(){
  const adminFeedbackList = document.getElementById('adminFeedbackList');
  const adminChats = document.getElementById('adminChats');
  const userCountPill = document.getElementById('userCountPill');
  adminFeedbackList.innerHTML = ''; adminChats.innerHTML = '';
  try{
    const usersSnap = await getDocs(collection(db, "users"));
    userCountPill.innerText = `Users: ${usersSnap.size}`;
  }catch(e){ userCountPill.innerText = `Users: ?`; }
  try{
    const q = query(collection(db,"feedback"), orderBy("time","desc"));
    const snap = await getDocs(q);
    if(snap.empty) adminFeedbackList.innerText = "No feedback yet.";
    snap.forEach(s=>{
      const d = s.data();
      const div = document.createElement('div');
      div.style.padding='8px'; div.style.borderBottom='1px solid #f4f8ff';
      div.innerHTML = `<strong>${d.rating} ⭐</strong> — <span class="muted">${d.email||'anon'}</span><div style="margin-top:6px">${d.msg||''}</div><div class="small muted" style="margin-top:6px">${new Date(d.time).toLocaleString()}</div>`;
      adminFeedbackList.appendChild(div);
    });
  }catch(e){ adminFeedbackList.innerText = "Could not load feedback."; }
  try{
    const q2 = query(collection(db,"chats"), orderBy("time","desc"));
    const snap2 = await getDocs(q2);
    if(snap2.empty) adminChats.innerText = "No chats yet.";
    let count=0;
    snap2.forEach(s=>{
      if(count++>40) return;
      const d = s.data();
      const div = document.createElement('div');
      div.style.padding='6px'; div.style.borderBottom='1px dashed #f4f8ff';
      div.innerHTML = `<div class="small muted">${d.uid} • ${new Date(d.time).toLocaleString()}</div><div style="margin-top:6px">${d.role==='user' ? '<strong>User:</strong>' : '<strong>AI:</strong>'} ${d.text}</div>`;
      adminChats.appendChild(div);
    });
  }catch(e){ adminChats.innerText = "Could not load chats."; }
};
