const $=id=>document.getElementById(id), video=document.querySelector('video'), canvas=document.querySelector('canvas'), ctx=canvas.getContext('2d',{willReadFrequently:true});
let stream, frame, payload, state, generation=0, scanSource='camera', saving=false;
function status(s){$('status').textContent=s;}
function stop(){generation++;cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;$('preview').hidden=true;$('stop').hidden=true;}
function render(){
 if(!state)return;
 const records=new Map(state.records.map(r=>[r.device_id,r]));
 const present=new Set(state.devices.map(d=>d.id));
 const linked=state.devices.filter(d=>records.has(d.id)).length;
 $('total').textContent=state.error?'—':state.devices.length;
 $('registered').textContent=state.records.length;
 $('missing').textContent=state.error?'—':state.devices.length-linked;
 $('list').replaceChildren();
 const q=$('search').value.trim().toLowerCase(), groups=new Map();
 function add(area,d,r){
  if(q&&!(area+' '+d.name+' '+(d.model||'')).toLowerCase().includes(q))return;
  if(!groups.has(area))groups.set(area,[]);
  groups.get(area).push({d,r});
 }
 for(const d of state.devices)add(d.area,d,records.get(d.id));
 for(const r of state.records)if(!present.has(r.device_id))add(state.error?'Registry unavailable':'Unlinked devices',{name:r.name,model:'Saved record'},r);
 for(const [area,rows] of groups){
  const h=document.createElement('h3');h.className='area-heading';h.textContent=area;$('list').append(h);
  const group=document.createElement('div');group.className='card device-group';$('list').append(group);
  for(const {d,r} of rows){
   const row=document.createElement('div');row.className='device-row';
   const icon=document.createElement('span');icon.className='device-icon';icon.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/></svg>';
   const info=document.createElement('div');info.className='device-info';const name=document.createElement('div');name.className='device-name';name.textContent=d.name;info.append(name);
   if(d.model){const m=document.createElement('div');m.className='device-meta';m.textContent=d.model;info.append(m);}
   const tag=document.createElement('span');tag.className='device-status '+(r?'saved':'missing');tag.textContent=r?'Registered':'Missing QR';row.append(icon,info,tag);
   const item=document.createElement('div');item.className='device-item';item.append(row);
   if(r){
    const b=document.createElement('button');b.className='qr-action';b.textContent='Show QR';b.setAttribute('aria-expanded','false');
    const panel=document.createElement('section');panel.className='inline-qr';panel.id='qr-'+r.id;panel.hidden=true;
    b.setAttribute('aria-controls',panel.id);
    const img=document.createElement('img');img.alt='Commissioning QR code for '+d.name;
    const note=document.createElement('p');note.className='muted';note.textContent='Keep this commissioning code private.';
    const error=document.createElement('p');error.className='warning';error.hidden=true;error.textContent='Unable to load QR code. Close and try again.';
    img.onerror=()=>{img.hidden=true;error.hidden=false;};
    img.onload=()=>{img.hidden=false;error.hidden=true;};
    const manual=document.createElement('div');manual.className='manual-code';
    const label=document.createElement('span');label.textContent='Manual pairing code';
    const digits=document.createElement('strong');digits.textContent='';
    const copy=document.createElement('button');copy.textContent='Copy code';copy.disabled=true;
    const feedback=document.createElement('p');feedback.className='muted';feedback.setAttribute('role','status');
    let revision=0, code='';
    copy.onclick=async()=>{try{await navigator.clipboard.writeText(code);feedback.textContent='Copied';}catch{feedback.textContent='Select and copy the code manually.';}};
    manual.append(label,digits,copy,feedback);panel.append(img,manual,note,error);
    async function loadManual(){
     const current=++revision;digits.textContent='Loading…';copy.disabled=true;feedback.textContent='';
     try{const response=await fetch('api/manual/'+r.id,{cache:'no-store'});if(!response.ok)throw Error();const result=await response.json();if(current!==revision||panel.hidden)return;code=result.code;digits.textContent=code.length===11?code.slice(0,4)+'-'+code.slice(4,7)+'-'+code.slice(7):code;copy.disabled=false;}
     catch{if(current===revision&&!panel.hidden)digits.textContent='Unavailable';}
    }
    function close(){revision++;code='';digits.textContent='';feedback.textContent='';copy.disabled=true;panel.hidden=true;img.removeAttribute('src');b.textContent='Show QR';b.setAttribute('aria-expanded','false');}
    b.onclick=()=>{
     if(!panel.hidden){close();return;}
     for(const other of $('list').querySelectorAll('button.qr-action[aria-expanded="true"]'))if(other!==b)other.click();
     error.hidden=true;img.hidden=false;panel.hidden=false;b.textContent='Hide QR';b.setAttribute('aria-expanded','true');img.src='api/qr/'+r.id;loadManual();
    };
    row.append(b);item.append(panel);
   }
   group.append(item);
  }
 }
 if(!groups.size){const p=document.createElement('p');p.className='muted';p.textContent=q?'No matching devices':state.error?'Device registry unavailable':'No Matter devices found';$('list').append(p);}
}
async function load(){
 const r=await fetch('api/state');if(!r.ok)throw Error('Unable to load vault');state=await r.json();
 $('device').replaceChildren();
 const registered=new Set(state.records.map(r=>r.device_id));
 const areas=new Map();
 for(const d of state.devices.sort((a,b)=>(a.area+a.name).localeCompare(b.area+b.name))){
  if(registered.has(d.id))continue;
  if(!areas.has(d.area)){const g=document.createElement('optgroup');g.label=d.area;areas.set(d.area,g);$('device').append(g);}
  areas.get(d.area).append(new Option(d.name,d.id));
 }
 $('save').disabled=!$('device').value;
 render();if(state.error)status(state.error);
}
$('search').addEventListener('input',render);
$('refresh').onclick=()=>load().catch(e=>status(e.message));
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
async function start(){if(saving)return;scanSource='camera';stop();const g=generation;payload=null;$('registration').hidden=true;try{if(typeof jsQR!=='function')throw Error('Local decoder unavailable');const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});if(g!==generation){s.getTracks().forEach(t=>t.stop());return;}stream=s;video.srcObject=s;$('preview').hidden=false;$('stop').hidden=false;await video.play();status('Scanning…');tick();}catch(e){if(g===generation){stop();status(e.name+': '+e.message);}}}
$('start').onclick=start;
$('scan-photo').onclick=()=>{if(!saving)$('qr-photo').click();};
$('qr-photo').onchange=async()=>{
 const file=$('qr-photo').files[0];$('qr-photo').value='';
 if(!file||saving)return;
 stop();const g=generation;scanSource='photo';payload=null;$('registration').hidden=true;
 status('Scanning photo…');
 let url, work;
 try{
  if(typeof jsQR!=='function')throw Error('Local decoder unavailable');
  if(file.size>32*1024*1024)throw Error('Photo is too large (maximum 32 MiB). Crop it and try again.');
  url=URL.createObjectURL(file);
  const img=new Image();
  await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Unable to open image. Try JPEG or PNG.'));img.src=url;});
  if(g!==generation)return;
  work=document.createElement('canvas');
  const wc=work.getContext('2d',{willReadFrequently:true});
  if(!wc||!img.naturalWidth||!img.naturalHeight)throw Error('Unable to read image.');
  let nonMatter=false;
  // Try the complete image at several scales, then overlapping crops.
  const w=img.naturalWidth,h=img.naturalHeight;
  const regions=[[0,0,w,h]];
  for(const y of [0,.33])for(const x of [0,.33])regions.push([Math.floor(w*x),Math.floor(h*y),Math.floor(w*.67),Math.floor(h*.67)]);
  for(const [x,y,rw,rh] of regions){
   if(!rw||!rh)continue;
   for(const maxEdge of [1600,2800,800]){
    await new Promise(resolve=>setTimeout(resolve,0));
    if(g!==generation)return;
    const scale=Math.min(1,maxEdge/Math.max(rw,rh));
    work.width=Math.max(1,Math.round(rw*scale));work.height=Math.max(1,Math.round(rh*scale));
    wc.fillStyle='#fff';wc.fillRect(0,0,work.width,work.height);wc.drawImage(img,x,y,rw,rh,0,0,work.width,work.height);
    const pixels=wc.getImageData(0,0,work.width,work.height);
    const code=jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'attemptBoth'});
    if(code?.data.startsWith('MT:')){
     payload=code.data;$('registration').hidden=false;status('Matter QR detected in photo. Select the device.');
     return;
    }
    if(code)nonMatter=true;
   }
  }
  status(nonMatter?'QR detected, but no Matter code found. Crop around the Matter QR and try again.':'No QR code found. Try a sharper photo or crop closely around the QR code.');
 }catch(e){if(g===generation)status(e.message);}
 finally{if(url)URL.revokeObjectURL(url);if(work){work.width=1;work.height=1;}}
};
$('stop').onclick=()=>{stop();status('Stopped');};
$('save').onclick=async()=>{if(saving||!payload||!$('device').value)return;saving=true;$('save').disabled=true;$('start').disabled=true;$('scan-photo').disabled=true;const source=scanSource;try{const r=await fetch('api/save',{method:'POST',headers:{'Content-Type':'application/json','X-Vault-CSRF':state.csrf},body:JSON.stringify({payload,device_id:$('device').value})});if(!r.ok){const err=await r.json().catch(()=>null);throw Error('Save failed ('+r.status+'): '+(typeof err?.detail==='string'?err.detail:'Request rejected'));}payload=null;$('registration').hidden=true;await load();if(source==='photo'){status('Device saved. Choose another photo or scan with the camera.');}else{saving=false;await start();}}catch(e){status(e.message);}finally{saving=false;$('start').disabled=false;$('scan-photo').disabled=false;$('save').disabled=!$('device').value;}};
window.addEventListener('pagehide',stop);load().catch(e=>status(e.message));