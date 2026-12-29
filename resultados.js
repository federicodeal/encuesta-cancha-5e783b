(() => {
 const $=id=>document.getElementById(id);
 const questions=[
  ['pique','Pique de la pelota'],['velocidad','Velocidad de la cancha'],
  ['agarre','Agarre y deslizamiento'],['comodidad','Comodidad para rodillas y articulaciones'],
  ['polvo','Polvo o arena que se levanta o ensucia'],['lineas','Visibilidad de las líneas']
 ];
 const short={pique:'Pique',velocidad:'Velocidad',agarre:'Agarre y deslizamiento',comodidad:'Comodidad',polvo:'Polvo o arena',lineas:'Líneas',nota_10:'Nota (1 a 10)'};
 const levels=['Principiante','Intermedio','Avanzado','Profesor','Competidor'];
 let current=null, requestNumber=0;
 function el(tag,cls,text){
   const e=document.createElement(tag);
   if(cls)e.className=cls;
   if(text!==undefined)e.textContent=text;
   return e;
 }
 const fmt=n=>n===null||n===undefined?'—':Number(n).toLocaleString('es-UY',{minimumFractionDigits:1,maximumFractionDigits:2});
 function status(message,error=false){
   $('status').hidden=false;$('status').textContent=message;
   $('status').className=error?'card error':'card';
 }
 function bar(label,text,percent){
   const wrap=el('div','metric'), line=el('div','metric-label');
   line.append(el('span','',label),el('strong','',text));
   const track=el('div','bar'),fill=el('div');
   fill.style.width=Math.max(0,Math.min(100,percent))+'%';
   track.append(fill);wrap.append(line,track);return wrap;
 }
 function distribution(id,data,options,total){
   $(id).replaceChildren(...options.map(o=>{
     const n=Number((data||{})[o]||0),p=total?n/total*100:0;
     return bar(o,p.toLocaleString('es-UY',{maximumFractionDigits:1})+'% ('+n+')',p);
   }));
 }
 function date(iso){
   return new Date(iso).toLocaleString('es-UY',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
 }
 function render(d){
   current=d;
   $('total').textContent=String(d.total);
   const nota=d.nota_10||{promedio:null,votos:{}};
   $('nota-average').textContent=nota.promedio===null||nota.promedio===undefined?'—':fmt(nota.promedio);
   const counts=Array.from({length:10},(_,i)=>Number(nota.votos[String(i+1)]||0));
   const maxCount=Math.max(0,...counts);
   $('nota-votes').replaceChildren(...counts.map((n,i)=>bar(String(i+1),n+(n===1?' voto':' votos'),maxCount?n/maxCount*100:0)));
   $('averages').replaceChildren(...questions.map(([k,label])=>{
     const v=d.promedios[k];return bar(label,v===null?'—':fmt(v)+' / 5',v===null?0:Number(v)/5*100);
   }));
   distribution('levels',d.nivel,levels,d.total);
   distribution('surfaces',d.superficie,['Polvo de ladrillo','Cemento o rápida','Césped sintético','Otra'],d.total);
   distribution('switching',d.gusto,['Sí','Más o menos','No'],d.total);
   const by=[];
   for(const level of levels){
     const g=d.por_nivel[level];
     const box=el('div','level');
     const count=g?g.total:0;
     box.append(el('h3','',level+' · '+count+(count===1?' respuesta':' respuestas')));
     if(g){
       const dl=el('dl','mini');
       for(const [k] of [...questions,['nota_10','Nota de la cancha (1 a 10)']]){const item=el('div');item.append(el('dt','',short[k]),el('dd','',fmt(g[k])));dl.append(item);}
       box.append(dl);
     }
     by.push(box);
   }
   $('bylevel').replaceChildren(...by);
   const comments=d.respuestas.filter(r=>r.comentario&&r.comentario.trim());
   $('comments-title').textContent='Comentarios ('+comments.length+')';
   $('comments').replaceChildren(...(comments.length?comments.map(r=>{
     const c=el('article','comment');
     c.append(el('div','who',(r.nombre||'Sin nombre')+' · '+r.nivel+' · '+date(r.created_at)),el('p','',r.comentario));
     return c;
   }):[el('p','muted',d.total?'Todavía no hay comentarios.':'Todavía no hay respuestas.')]));
   $('updated').textContent='Actualizado: '+date(new Date().toISOString());
   $('content').hidden=false;$('status').hidden=true;
 }
 const sessionKey='encuesta_cancha_resultados_sesion_v1';
 let activeKey=null;
 function storedKey(){try{return sessionStorage.getItem(sessionKey);}catch{return null;}}
 function remember(key){try{if(key)sessionStorage.setItem(sessionKey,key);else sessionStorage.removeItem(sessionKey);}catch{}}
 function clearResults(){
   current=null;$('content').hidden=true;
   for(const id of ['nota-votes','averages','levels','surfaces','switching','bylevel','comments']) $(id).replaceChildren();
 }
 function showLogin(message){
   clearResults();$('login').hidden=false;$('login-button').disabled=false;
   $('login-error').textContent=message||'';
   $('login-error').hidden=!message;
   $('status').hidden=true;
 }
 async function load(typed){
   const n=++requestNumber;
   const params=new URLSearchParams(location.hash.slice(1));
   const hashKey=params.get('k');
   const key=typeof typed==='string'?typed:(hashKey||activeKey||storedKey());
   if(!key){activeKey=null;showLogin('');return;}
   $('refresh').disabled=true;$('login-button').disabled=true;
   $('login-error').hidden=true;
   status('Cargando resultados…');
   const controller=new AbortController();
   const timer=setTimeout(()=>controller.abort(),20000);
   try{
     const response=await fetch(window.ENCUESTA_CONFIG.url+'/rest/v1/rpc/encuesta_cancha_resultados',{
       method:'POST',headers:window.ENCUESTA_HEADERS({'Content-Type':'application/json'}),
       body:JSON.stringify({p_key:key}),cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal
     });
     if(n!==requestNumber)return;
     if(!response.ok){
       if([400,401,403].includes(response.status)){
         activeKey=null;remember(null);
         if(params.has('k'))history.replaceState(null,'',location.pathname+location.search);
         showLogin('Contraseña incorrecta');
         $('password').value='';
         return;
       }
       throw new Error('request failed');
     }
     const data=await response.json();
     if(n===requestNumber){
       activeKey=key;remember(key);
       if(typeof typed==='string' && params.has('k'))history.replaceState(null,'',location.pathname+location.search);
       $('login').hidden=true;$('password').value='';
       render(data);
     }
   }catch{
     if(n===requestNumber){
       status(current?'No se pudieron actualizar los resultados. Probá de nuevo.':'No se pudieron cargar los resultados. Revisá tu conexión y probá de nuevo.',true);
       if(!current)$('login').hidden=false;
     }
   }finally{
     clearTimeout(timer);
     if(n===requestNumber){$('refresh').disabled=false;$('login-button').disabled=false;}
   }
 }
 function csvCell(value){
   let s=value===null||value===undefined?'':String(value);
   // Prevent spreadsheet applications from interpreting user text as formulas.
   if(typeof value==='string' && (/^[\s\u0000-\u001f]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s))) s="'"+s;
   return '"'+s.replace(/"/g,'""')+'"';
 }
 $('csv').addEventListener('click',()=>{
   if(!current)return;
   const cols=[
     ['id','ID'],['created_at','Fecha'],['nombre','Nombre'],['nivel','Nivel de juego'],
     ['superficie','Superficie habitual'],...questions,['gusto','¿Te gustó jugar en esta cancha?'],['comentario','Comentario'],['nota_10','Nota de la cancha (1 a 10)']
   ];
   const rows=[cols.map(c=>c[1]),...current.respuestas.map(r=>cols.map(c=>r[c[0]]))];
   const csv='\uFEFF'+rows.map(r=>r.map(csvCell).join(';')).join('\r\n');
   const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
   const a=document.createElement('a');
   a.href=url;a.download='respuestas-encuesta-cancha.csv';
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 $('login').addEventListener('submit',e=>{
   e.preventDefault();
   if($('login-button').disabled)return;
   const value=$('password').value.trim();
   if(value)load(value);
 });
 $('refresh').addEventListener('click',()=>load());
 $('logout').addEventListener('click',()=>{
   ++requestNumber;activeKey=null;remember(null);
   history.replaceState(null,'',location.pathname+location.search);
   $('password').value='';showLogin('');$('password').focus();
 });
 window.addEventListener('hashchange',()=>{
   clearResults();load();
 });
 load();
})();
