const $=id=>document.getElementById(id), video=document.querySelector('video'), canvas=document.querySelector('canvas'), ctx=canvas.getContext('2d',{willReadFrequently:true});
let stream, frame, payload, state, generation=0;
function status(s){$('status').textContent=s;}
function stop(){generation++;cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;$('preview').hidden=true;}
async function load(){
 const r=await fetch('api/state');if(!r.ok)throw Error('Unable to load vault');state=await r.json();
 $('device').replaceChildren();$('list').replaceChildren();
 const registered=new Set(state.records.map(r=>r.device_id));
 const map=new Map(state.devices.map(d=>[d.id,d]));
 for(const d of state.devices.sort((a,b)=>(a.area+a.name).localeCompare(b.area+b.name))){
  if(!registered.has(d.id)){let o=new Option(d.area+' — '+d.name,d.id);$('device').add(o);}
  const row=document.createElement('div');row.textContent=d.area+' — '+d.name+(registered.has(d.id)?' · Saved':' · Missing QR');$('list').append(row);
 }
 for(const r of state.records){const b=document.createElement('button');b.textContent='Show QR: '+(map.get(r.device_id)?.name||r.name+' (unlinked)');b.onclick=()=>{$('qr').src='api/qr/'+r.id;$('qr').hidden=false;$('hide').hidden=false;};$('list').append(b);}
 if(state.error)status(state.error);
}
function tick(){
 if(!stream)return;
 if(video.readyState>=2){
 canvas.width=video.videoWidth;canvas.height=video.videoHeight;
 ctx.drawImage(video,0,0);const im=ctx.getImageData(0,0,canvas.width,canvas.height);const code=jsQR(im.data,im.width,im.height,{inversionAttempts:'attemptBoth'});ctx.clearRect(0,0,canvas.width,canvas.height);
 if(code){const p=code.location;ctx.strokeStyle='#ffdc00';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(p.topLeftCorner.x,p.topLeftCorner.y);for(const q of [p.topRightCorner,p.bottomRightCorner,p.bottomLeftCorner])ctx.lineTo(q.x,q.y);ctx.closePath();ctx.stroke();
 if(code.data.startsWith('MT:')){payload=code.data;const g=generation;status('Matter QR detected');setTimeout(()=>{if(g!==generation)return;stop();$('registration').hidden=false;},250);return;}
 }
 }
 frame=requestAnimationFrame(tick);
}
async function start(){stop();const g=generation;payload=null;$('registration').hidden=true;try{if(typeof jsQR!=='function')throw Error('Local decoder unavailable');const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});if(g!==generation){s.getTracks().forEach(t=>t.stop());return;}stream=s;video.srcObject=s;$('preview').hidden=false;await video.play();status('Scanning…');tick();}catch(e){if(g===generation){stop();status(e.name+': '+e.message);}}}
$('start').onclick=start;$('stop').onclick=()=>{stop();status('Stopped');};
$('hide').onclick=()=>{$('qr').removeAttribute('src');$('qr').hidden=true;$('hide').hidden=true;};
$('save').onclick=async()=>{if(!payload||!$('device').value)return;$('save').disabled=true;try{const r=await fetch('api/save',{method:'POST',headers:{'Content-Type':'application/json','X-Vault-CSRF':state.csrf},body:JSON.stringify({payload,device_id:$('device').value})});if(!r.ok)throw Error('Save failed: '+r.status);payload=null;$('registration').hidden=true;await load();await start();}catch(e){status(e.message);}finally{$('save').disabled=false;}};
window.addEventListener('pagehide',stop);load().catch(e=>status(e.message));