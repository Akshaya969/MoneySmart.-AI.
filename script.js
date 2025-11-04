// script.js - handles Firebase auth, navigation, and admin UI
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth, signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFirestore, doc, setDoc, collection, addDoc, getDocs, query, orderBy, where } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { FIREBASE_CONFIG, ADMIN_EMAIL } from './firebase-config.js';

const app = initializeApp(FIREBASE_CONFIG);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();

/* UI */
const navHome = document.getElementById('nav-home');
const navAdvisor = document.getElementById('nav-advisor');
const navFeedback = document.getElementById('nav-feedback');
const navAdmin = document.getElementById('nav-admin');
const authBtn = document.getElementById('auth-btn');
const logoutBtn = document.getElementById('logout-btn');
const getStarted = document.getElementById('getStarted');
const learnMore = document.getElementById('learnMore');

const pageHome = document.getElementById('page-home');
const pageLearn = document.getElementById('page-learn');
const pageAdvisor = document.getElementById('page-advisor');
const pageFeedback = document.getElementById('page-feedback');
const pageAdmin = document.getElementById('page-admin');

function hideAllPages(){
  pageHome.style.display='none';
  pageLearn.style.display='none';
  pageAdvisor.style.display='none';
  pageFeedback.style.display='none';
  pageAdmin.style.display='none';
  [navHome,navAdvisor,navFeedback,navAdmin].forEach(b=>b.classList.remove('active'));
}
navHome.addEventListener('click', ()=>{ hideAllPages(); pageHome.style.display='block'; navHome.classList.add('active'); });
navAdvisor.addEventListener('click', ()=>{ hideAllPages(); pageAdvisor.style.display='block'; navAdvisor.classList.add('active'); window.loadChatHistory && window.loadChatHistory(); });
navFeedback.addEventListener('click', ()=>{ hideAllPages(); pageFeedback.style.display='block'; navFeedback.classList.add('active'); });
navAdmin.addEventListener('click', ()=>{ hideAllPages(); pageAdmin.style.display='block'; navAdmin.classList.add('active'); window.loadAdminData && window.loadAdminData(); });

getStarted.addEventListener('click', async ()=>{ await doSignIn(); hideAllPages(); pageAdvisor.style.display='block'; navAdvisor.classList.add('active'); window.loadChatHistory && window.loadChatHistory(); });
learnMore.addEventListener('click', ()=>{ hideAllPages(); pageLearn.style.display='block'; });

authBtn.addEventListener('click', async ()=>{ await doSignIn(); });
logoutBtn.addEventListener('click', async ()=>{ await doSignOut(); });

let currentUser = null;

async function doSignIn(){
  try{
    await signInWithPopup(auth, provider);
  }catch(e){
    alert("Sign-in error: "+e.message);
  }
}
async function doSignOut(){
  try{
    await signOut(auth);
    location.reload();
  }catch(e){}
}

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  const userEmailEl = document.getElementById('userEmail');
  if(user){
    userEmailEl.innerText = user.email;
    authBtn.style.display = 'none';
    logoutBtn.style.display = 'inline-block';
    if(user.email === ADMIN_EMAIL) navAdmin.style.display = 'inline-block';
    else navAdmin.style.display = 'none';
    // register user doc
    try{
      await setDoc(doc(db,"users",user.uid), { email: user.email, lastLogin: Date.now() }, { merge: true });
    }catch(e){ console.error(e); }
  } else {
    userEmailEl.innerText = "Not signed in";
    authBtn.style.display = 'inline-block';
    logoutBtn.style.display = 'none';
    navAdmin.style.display = 'none';
  }
});

export { db, auth, currentUser };
