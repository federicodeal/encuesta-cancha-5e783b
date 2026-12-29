(() => {
  const $ = id => document.getElementById(id);
  const form = $('survey'), submit = $('submit'), error = $('error');
  const storageKey = 'encuesta_cancha_respondida_v1';
  const required = ['nivel','superficie','pique','velocidad','agarre','comodidad','polvo','lineas','cambiaria','nota_10'];
  let sending = false, sent = false, pendingId = null, lastPayload = null, uncertain = false;

  function saved(){ try { return localStorage.getItem(storageKey) === '1'; } catch { return false; } }
  function mark(){ try { localStorage.setItem(storageKey,'1'); } catch {} }
  function uuid(){
    if (window.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    const bytes = new Uint8Array(16); crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
    const h = Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
    return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
  }
  function showDone(previous){
    sent = true;
    form.hidden = true;
    $('done').hidden = false;
    $('done-title').textContent = previous ? 'Ya respondiste esta encuesta' : '¡Gracias por responder!';
    $('done-text').textContent = previous ? 'Gracias por compartir tu opinión.' : 'Tu respuesta quedó guardada. Gracias por compartir tu opinión.';
    if(!previous){ window.scrollTo(0,0); $('done').focus({preventScroll:true}); }
  }
  function showError(message){ error.textContent=message; error.hidden=false; }
  function lock(on){ Array.from(form.elements).forEach(el=>{if(el!==submit) el.disabled=on;}); }

  if(saved()) showDone(true); else form.hidden=false;

  form.addEventListener('change',e=>{
    const f=e.target.closest('fieldset'); if(f) f.classList.remove('invalid');
  });

  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(sending || sent) return;
    error.hidden=true;
    form.querySelectorAll('.invalid').forEach(el=>el.classList.remove('invalid'));
    const data=new FormData(form);
    let first=null;
    for(const name of required){
      if(!data.get(name)){
        const f=$('f-'+name); f.classList.add('invalid');
        if(!first) first=f;
      }
    }
    if(first){
      showError('Te faltan algunas respuestas. Completá las preguntas marcadas.');
      first.scrollIntoView({behavior:'smooth',block:'start'});
      first.querySelector('input').focus({preventScroll:true});
      return;
    }
    const values={
      nombre:String(data.get('nombre')||'').trim()||null,
      nivel:data.get('nivel'), superficie:data.get('superficie'),
      cambiaria:data.get('cambiaria'),
      comentario:String(data.get('comentario')||'').trim()||null
    };
    for(const n of required){ if(!['nivel','superficie','cambiaria'].includes(n)) values[n]=Number(data.get(n)); }
    if(!pendingId) pendingId=uuid();
    const payload={id:pendingId,...values};
    sending=true; submit.disabled=true; submit.textContent='Enviando…'; lock(true);
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),20000);
    try{
      const response=await fetch(window.ENCUESTA_CONFIG.url+'/rest/v1/encuesta_cancha_respuestas',{
        method:'POST',
        headers:window.ENCUESTA_HEADERS({ 'Content-Type':'application/json','Prefer':'return=minimal' }),
        body:JSON.stringify(payload), signal:controller.signal, referrerPolicy:'no-referrer'
      });
      if(response.ok){
        mark(); showDone(false); return;
      }
      let detail={}; try{detail=await response.json();}catch{}
      if(response.status===409 && detail.code==='23505' && uncertain){
        mark(); showDone(false); return;
      }
      // If an earlier attempt was uncertain, keep the same submission for retrying.
      if(!uncertain && response.status < 500){
        pendingId=null;
        showError('No pudimos guardar tu respuesta. Revisá los datos e intentá de nuevo.');
      }else{
        uncertain=true;
        showError('No pudimos confirmar el envío. Tocá Reintentar para volver a intentarlo.');
      }
    }catch{
      uncertain=true;
      showError('No pudimos confirmar el envío. Revisá tu conexión y tocá Reintentar.');
    }finally{
      clearTimeout(timer);
      sending=false;
      if(!sent){
        submit.disabled=false;
        submit.textContent=uncertain?'Reintentar envío':'Enviar respuestas';
        lock(uncertain);
      }
    }
  });

  $('again').addEventListener('click',e=>{
    e.preventDefault();
    if(sending)return;
    try{localStorage.removeItem(storageKey);}catch{}
    form.reset(); lock(false);
    sent=false; pendingId=null; uncertain=false;
    submit.disabled=false; submit.textContent='Enviar respuestas'; error.hidden=true;
    $('done').hidden=true; form.hidden=false; window.scrollTo(0,0);
  });
  window.addEventListener('pageshow',()=>{
    if(saved() && !sending && !sent) showDone(true);
  });
  window.addEventListener('storage',e=>{
    if(e.key===storageKey && e.newValue==='1' && !sending) showDone(true);
  });
})();
