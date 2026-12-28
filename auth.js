(function(){
  const SUPABASE_URL='https://qjmmtvkthrfkwstnaftz.supabase.co';
  const SUPABASE_KEY='sb_publishable_fRTZCnNd0jZIqnwGtuzL8w_mxMpBbw-';
  const TABLE='simple_plate_data';
  const client=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
  const $=id=>document.getElementById(id);
  let user=null, syncTimer=null, syncing=false, pending=false;

  function open(){ $('accountModal').classList.add('show'); updateUI(); }
  function close(){ $('accountModal').classList.remove('show'); }
  function message(text){ $('accountStatus').textContent=text; }
  function updateUI(){
    $('accountTitle').textContent=user?'Account connected':'Sync your account';
    $('accountMessage').textContent=user?`Signed in as ${user.email}. Your meals and grocery list sync automatically.`:'Create an account or sign in to keep Simple Plate updated on your phone and laptop.';
    $('accountForm').style.display=user?'none':'grid';
    $('createAccountBtn').style.display=user?'none':'block';
    $('signOutBtn').style.display=user?'block':'none';
    $('accountSubmit').textContent='Sign in';
    if(user) message('Sync is on.');
  }
  function merge(local,remote){
    if(!remote) return local;
    const meals=[...(local.meals||[])];
    for(const m of (remote.meals||[])){ const i=meals.findIndex(x=>x.id===m.id); if(i<0) meals.push(m); else if(JSON.stringify(m)!==JSON.stringify(meals[i])) meals[i]=m; }
    const days={...(remote.days||{})};
    for(const [day,ids] of Object.entries(local.days||{})) days[day]=[...new Set([...(days[day]||[]),...(ids||[])])];
    const grocery=[...(remote.grocery||[])];
    for(const g of (local.grocery||[])){ const i=grocery.findIndex(x=>x.id===g.id); if(i<0) grocery.push(g); else grocery[i]=g; }
    return {goals:{...(remote.goals||{}),...(local.goals||{})},meals,days,grocery};
  }
  async function pull(){
    if(!user||syncing) return;
    syncing=true;
    try{
      const {data,error}=await client.from(TABLE).select('data,updated_at').eq('user_id',user.id).maybeSingle();
      if(error) throw error;
      const local=window.simplePlateApp.getState();
      const combined=merge(local,data?.data);
      window.simplePlateApp.setState(combined);
      await push();
      message('Synced just now.');
    }catch(e){ console.warn('Simple Plate sync failed',e); message('Sync is not available yet. Check your connection.'); }
    finally{syncing=false;}
  }
  async function push(){
    if(!user){return;}
    if(syncing){pending=true;return;}
    syncing=true;
    try{
      const {error}=await client.from(TABLE).upsert({user_id:user.id,data:window.simplePlateApp.getState(),updated_at:new Date().toISOString()},{onConflict:'user_id'});
      if(error) throw error;
      message('Synced just now.');
    }catch(e){ console.warn('Simple Plate save failed',e); message('Saved on this device. Sync will retry.'); }
    finally{syncing=false;if(pending){pending=false;push();}}
  }
  async function submit(e){
    e.preventDefault();
    const email=$('accountEmail').value.trim(), password=$('accountPassword').value;
    $('accountSubmit').disabled=true; message('Connecting…');
    const {error}=await client.auth.signInWithPassword({email,password});
    $('accountSubmit').disabled=false;
    if(error){message(error.message);return;}
    $('accountPassword').value=''; updateUI(); await pull();
  }
  async function create(){
    const email=$('accountEmail').value.trim(), password=$('accountPassword').value;
    if(!email||password.length<6){message('Enter an email and a password with at least 6 characters.');return;}
    $('createAccountBtn').disabled=true; message('Creating account…');
    const {data,error}=await client.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}});
    $('createAccountBtn').disabled=false;
    if(error){message(error.message);return;}
    if(data.session){user=data.user;updateUI();await push();} else message('Check your email to confirm your account, then sign in.');
  }
  async function signOut(){await client.auth.signOut();user=null;clearInterval(syncTimer);updateUI();message('Signed out. Your data remains on this device.');}
  window.addEventListener('simpleplate:state-changed',()=>{if(user) push();});
  $('accountBtn').addEventListener('click',open);
  $('accountForm').addEventListener('submit',submit);
  $('createAccountBtn').addEventListener('click',create);
  $('signOutBtn').addEventListener('click',signOut);
  client.auth.onAuthStateChange((event,session)=>{user=session?.user||null;updateUI();if(user&&event==='SIGNED_IN'){pull();clearInterval(syncTimer);syncTimer=setInterval(pull,15000);}});
  client.auth.getSession().then(({data})=>{user=data.session?.user||null;updateUI();if(user){pull();syncTimer=setInterval(pull,15000);}});
})();
