import config from './firebase-config.js';
const SDK='https://www.gstatic.com/firebasejs/13.5.1/', MAIN='vision2027', WINS='vision2027wins';
const box=document.createElement('div');
box.style.cssText='max-width:1160px;margin:0 auto;padding:12px 20px 0;display:flex;gap:8px;flex-wrap:wrap;align-items:center';
document.body.prepend(box);
const note=document.createElement('small');
const say=t=>{note.textContent=t;if(!note.isConnected)box.append(note)};
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))||d}catch(e){return d}};
const stable=o=>JSON.stringify(o,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort()):v);

async function start(){
 if(config.apiKey==='PASTE_HERE')return say('Sync is off: add your Firebase details to firebase-config.js.');
 const [A,U,F]=await Promise.all(['app','auth','firestore'].map(n=>import(SDK+'firebase-'+n+'.js')));
 const app=A.initializeApp(config),auth=U.getAuth(app);
 const db=F.initializeFirestore(app,{localCache:F.persistentLocalCache({tabManager:F.persistentMultipleTabManager()})});
 const original=Storage.prototype.setItem;
 let uid=null,ready=false,stops=[],known={},snap={},timer;
 const ref=path=>F.doc(db,'users/'+uid+'/'+path);
 const failed=e=>say('Sync problem: '+(e.code||e.message));
 // the local data, as the set of cloud documents it should be
 const docs=()=>{const m=read(MAIN,{goals:[],log:[]}),out={'meta/main':{order:m.goals.map(g=>g.id),log:m.log||[]}};
  m.goals.forEach(g=>out['goals/'+g.id]=g);read(WINS,[]).forEach(w=>out['wins/'+w.id]=w);return out};
 const push=()=>{const now=docs();
  for(const p in now){const s=stable(now[p]);if(known[p]!==s){known[p]=s;F.setDoc(ref(p),now[p]).catch(e=>{delete known[p];failed(e)})}}
  for(const p in known)if(!(p in now)){delete known[p];F.deleteDoc(ref(p)).catch(failed)}};
 Storage.prototype.setItem=function(k,v){original.call(this,k,v);if(ready&&this===localStorage&&(k===MAIN||k===WINS))push()};

 const apply=()=>{
  if(!snap.meta||!snap.goals||!snap.wins)return;
  // on first load, wait for the server rather than a partial cache
  if(!ready&&navigator.onLine&&Object.values(snap).some(s=>s.metadata.fromCache))return say('Connecting…');
  const meta=snap.meta.data();
  // never decide the cloud is empty from an offline cache
  if(!meta&&snap.meta.metadata.fromCache)return say('Connecting…');
  if(!meta&&!ready){ready=true;push();return say('Synced. This device’s data was uploaded.')}
  known={};
  const list=n=>snap[n].docs.map(d=>{known[n+'/'+d.id]=stable(d.data());return d.data()});
  const goals=list('goals'),wins=list('wins'),order=meta?.order||[];
  if(meta)known['meta/main']=stable(meta);
  const pos=g=>{const i=order.indexOf(g.id);return i<0?order.length:i};
  goals.sort((a,b)=>pos(a)-pos(b));wins.sort((a,b)=>a.id.localeCompare(b.id));
  try{original.call(localStorage,MAIN,JSON.stringify({goals,log:meta?.log||[]}));original.call(localStorage,WINS,JSON.stringify(wins))}
  catch(e){ready=false;return say('This browser is out of space, so sync has paused.')}
  ready=true;window.dispatchEvent(new Event('cloud'));
  say(snap.meta.metadata.fromCache?'Offline: changes will sync later.':'Synced.');
 };
 const later=()=>{clearTimeout(timer);timer=setTimeout(apply,50)};

 U.onAuthStateChanged(auth,user=>{
  stops.forEach(s=>s());stops=[];ready=false;known={};snap={};box.replaceChildren();
  if(!user){
   const form=document.createElement('form');form.style.cssText='display:flex;gap:8px;flex-wrap:wrap';
   form.innerHTML='<input name="email" type="email" placeholder="Email" autocomplete="username" required><input name="pw" type="password" placeholder="Password" autocomplete="current-password" required><button>Sign in to sync</button>';
   form.onsubmit=e=>{e.preventDefault();U.signInWithEmailAndPassword(auth,form.email.value,form.pw.value).catch(failed)};
   box.append(form);return;
  }
  uid=user.uid;
  const out=document.createElement('button');out.textContent='Sign out';out.onclick=()=>U.signOut(auth);box.append(out);say('Connecting…');
  const opt={includeMetadataChanges:true};
  stops=[F.onSnapshot(ref('meta/main'),opt,s=>{snap.meta=s;later()},failed),
   ...['goals','wins'].map(n=>F.onSnapshot(F.collection(db,'users/'+uid+'/'+n),opt,s=>{snap[n]=s;later()},failed))];
 });
}
start().catch(()=>say('Couldn’t load Firebase. Your changes stay on this device for now.'));
