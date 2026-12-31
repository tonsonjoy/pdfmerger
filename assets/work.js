/* Shared by Renewals and Daily tasks: login, account settings and small helpers.
   Who can read or change what is enforced by Appwrite, not by this page. */
const CONFIG={endpoint:'https://fra.cloud.appwrite.io/v1',projectId:'6b1f048b003267b65cc6',db:'eassyoffice-family',renewals:'renewals',tasks:'tasks',notes:'daynotes',stock:'stockitems',moves:'stockmoves'};
const{Client,Account,Databases,Teams,ID,Query,Permission,Role}=Appwrite;
const client=new Client().setEndpoint(CONFIG.endpoint).setProject(CONFIG.projectId),account=new Account(client),db=new Databases(client),teams=new Teams(client);
const $=i=>document.getElementById(i),DAY=864e5;
const el=(t,p={},...k)=>{const e=document.createElement(t);for(const[a,v]of Object.entries(p))a in e?e[a]=v:e.setAttribute(a,v);e.append(...k);return e;};
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const D=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d);},plus=(s,n)=>{const d=D(s);d.setDate(d.getDate()+n);return iso(d);};
const diff=(a,b)=>Math.round((D(b)-D(a))/DAY),showDate=s=>D(s).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
let sayT;function say(t){$('toast').textContent=t;clearTimeout(sayT);sayT=setTimeout(()=>{$('toast').textContent='';},5000);}
function why(e){
  const t=e?.type||'',c=e?.code;
  if(/invalid_credentials/.test(t))return'The email or password is not right.';
  if(/already_exists|email_already|target_already/.test(t)&&/user|target/.test(t))return'That email already has an account. Log in instead.';
  if(/membership_already|team_invite_already/.test(t))return'That person is already in this company.';
  if(/(collection|database)_not_found/.test(t))return'This tool is not fully set up yet. The storage for it is missing.';
  if(c===429)return'Too many tries. Wait a minute, then try again.';
  if(c===401)return'You do not have permission to do that, or you were logged out.';
  if(!c)return'No connection. Check your internet and try again.';
  return e.message||'Something went wrong. Try again.';
}
async function allDocs(col){ // page through everything this person may read
  const out=[];let after=null;
  for(;;){const r=await db.listDocuments(CONFIG.db,col,[Query.limit(100),...(after?[Query.cursorAfter(after)]:[])]);out.push(...r.documents);if(r.documents.length<100)return out;after=r.documents.at(-1).$id;}
}
let me=null,startTool=null;

/* ---------- screens shared by both tools ---------- */
document.body.insertAdjacentHTML('beforeend',`
<dialog id="acc" aria-labelledby="accT"><h2 id="accT">Your account</h2>
  <form class="f" id="fName"><label class="wide">Name<input id="aName" required maxlength="100" autocomplete="name"></label><div class="dacts wide"><button class="main">Save name</button></div></form>
  <form class="f sect" id="fEmail"><label>Login email<input type="email" id="aEmail" required autocomplete="email"></label><label>Current password<input type="password" id="aEP" required autocomplete="current-password"></label><div class="dacts wide"><button class="main">Change email</button></div></form>
  <form class="f sect" id="fPass"><label>Current password<input type="password" id="aOld" required autocomplete="current-password"></label><label>New password<input type="password" id="aNew" required minlength="8" autocomplete="new-password"></label><div class="dacts wide"><button class="main">Change password</button></div></form>
  <p class="msg" id="accM" role="status"></p><div class="dacts"><button id="accX">Close</button></div></dialog>
<p id="toast" role="status"></p>`);
$('auth').innerHTML=`<div class="login"><h2 class="lt" id="auT">Log in</h2><p id="auP"></p>
  <div class="tabs2" id="auTabs"><button type="button" id="auIn" aria-pressed="true">Log in</button><button type="button" id="auUp" aria-pressed="false">Create account</button></div>
  <form id="auF"><label id="auNL" hidden>Name<input id="auN" maxlength="100" autocomplete="name"></label><label id="auEL">Email<input type="email" id="auE" required autocomplete="email"></label><label id="auWL">Password<input type="password" id="auW" required minlength="8" autocomplete="current-password"></label>
  <button class="main" id="auB">Log in</button><button type="button" class="link" id="auFg">Forgot password?</button></form><p class="msg" id="auM" role="alert"></p></div>`;
function screen(n){for(const s of['loading','auth','app'])$(s).hidden=s!==n;$('who').hidden=n!=='app';}
let mode='in';const reset={};
const COPY={in:['Log in',$('auth').dataset.about,'Log in'],up:['Create account','Use an email you can open, so you can reset your password later.','Create account'],forgot:['Reset password','Enter your email and we will send you a link.','Send link'],reset:['Choose a new password','At least 8 characters.','Save password'],first:['Finish your account','Add your name and choose a password for next time.','Save and open']};
function auth(m,msg='',bad){
  mode=m;screen('auth');[$('auT').textContent,$('auP').textContent,$('auB').textContent]=COPY[m];
  $('auTabs').hidden=!['in','up'].includes(m);$('auIn').setAttribute('aria-pressed',m==='in');$('auUp').setAttribute('aria-pressed',m==='up');
  const N=m==='up'||m==='first',E=['in','up','forgot'].includes(m),W=m!=='forgot';
  $('auNL').hidden=!N;$('auN').required=N;$('auEL').hidden=!E;$('auE').required=E;$('auWL').hidden=!W;$('auW').required=W;$('auW').value='';$('auW').autocomplete=m==='in'?'current-password':'new-password';
  $('auFg').hidden=!['in','forgot'].includes(m);$('auFg').textContent=m==='forgot'?'Back to log in':'Forgot password?';$('auM').textContent=msg;$('auM').classList.toggle('bad',!!bad);
}
$('auIn').onclick=()=>auth('in');$('auUp').onclick=()=>auth('up');$('auFg').onclick=()=>auth(mode==='forgot'?'in':'forgot');
$('auF').onsubmit=async e=>{
  e.preventDefault();const em=$('auE').value.trim(),pw=$('auW').value,nm=$('auN').value.trim(),b=$('auB');b.disabled=true;$('auM').classList.remove('bad');$('auM').textContent='Please wait…';
  try{
    if(mode==='forgot'){try{await account.createRecovery(em,location.origin+location.pathname);}catch(x){if(x.code!==404)throw x;}auth('in','If that email has an account, a reset link is on its way.');}
    else if(mode==='reset'){await account.updateRecovery(reset.userId,reset.secret,pw);auth('in','Password saved. Log in with it now.');}
    else if(mode==='first'){if(nm)await account.updateName(nm);await account.updatePassword(pw);await enter();}
    else{if(mode==='up')await account.create(ID.unique(),em,pw,nm);try{await account.deleteSession('current');}catch(_){}await account.createEmailPasswordSession(em,pw);await enter();}
  }catch(x){$('auM').textContent=why(x);$('auM').classList.add('bad');}
  b.disabled=false;
};
async function enter(){
  me=await account.get();$('whoN').textContent=me.name||me.email;
  if(!me.passwordUpdate){$('auN').value=me.name||'';auth('first');return;}
  screen('loading');
  try{await startTool();screen('app');}catch(x){console.error(x);$('loading').replaceChildren(el('p',{textContent:why(x)}),el('br'),el('button',{textContent:'Try again',onclick:()=>location.reload()}),' ',el('button',{textContent:'Log out',onclick:logout}));}
}
async function logout(){try{await account.deleteSession('current');}catch(_){}location.reload();}
$('out').onclick=logout;
$('set').onclick=()=>{$('aName').value=me.name;$('aEmail').value=me.email;$('aEP').value=$('aOld').value=$('aNew').value='';$('accM').textContent='';$('acc').showModal();};
$('accX').onclick=()=>$('acc').close();
const setting=(f,run,ok)=>{$(f).onsubmit=async e=>{e.preventDefault();const b=$(f).querySelector('.main'),m=$('accM');b.disabled=true;m.classList.remove('bad');m.textContent='Saving…';
  try{await run();me=await account.get();$('whoN').textContent=me.name||me.email;m.textContent=ok();for(const i of['aEP','aOld','aNew'])$(i).value='';}catch(x){m.textContent=x.code===401?'The current password is not right.':/exists|target/.test(x.type||'')?'Another account already uses that email.':why(x);m.classList.add('bad');}b.disabled=false;};};
setting('fName',()=>account.updateName($('aName').value.trim()),()=>'Name saved.');
setting('fEmail',()=>account.updateEmail($('aEmail').value.trim(),$('aEP').value),()=>`Saved. Log in with ${me.email} from now on.`);
setting('fPass',()=>account.updatePassword($('aNew').value,$('aOld').value),()=>'Password changed.');

async function boot(tool){
  startTool=tool;screen('loading');const p=new URLSearchParams(location.search),g=k=>p.get(k);let note='';
  if(g('secret')){history.replaceState(null,'',location.pathname);
    if(g('membershipId')){
      try{await teams.updateMembershipStatus(g('teamId'),g('membershipId'),g('userId'),g('secret'));note='You joined the company.';}
      catch(x){note=/already_confirmed/.test(x.type||'')?'':'That invitation did not open. If you are logged in as someone else, log out and open the link again. Otherwise ask for a new invitation.';}
    }else{reset.userId=g('userId');reset.secret=g('secret');auth('reset');return;}}
  try{me=await account.get();}catch(x){auth('in',x.code===401?note:why(x),!!(x.code!==401||note));return;}
  await enter();if(note)say(note);
}
