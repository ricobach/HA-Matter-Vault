const $=id=>document.getElementById(id), video=document.querySelector('video'), canvas=document.querySelector('canvas'), ctx=canvas.getContext('2d',{willReadFrequently:true});
let stream, frame, payload, state, generation=0, scanSource='camera', saving=false;
let scanPass=0,lastScan=0,torchOn=false,controlBusy=false;
const workCanvas=document.createElement('canvas'), workContext=workCanvas.getContext('2d',{willReadFrequently:true});
function status(s){$('status').textContent=s;}
function stop(){generation++;cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;$('preview').hidden=true;$('stop').hidden=true;$('camera-controls').hidden=true;$('camera-torch').hidden=true;$('camera-zoom').hidden=true;$('zoom-label').hidden=true;torchOn=false;workCanvas.width=1;workCanvas.height=1;}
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
// Decoding variants share one bounded work canvas. The decoder is entirely local.
function decodeRegion(source,x,y,w,h,edge,mode=0){
 const scale=Math.min(2,edge/Math.max(w,h));
 workCanvas.width=Math.max(1,Math.round(w*scale));workCanvas.height=Math.max(1,Math.round(h*scale));
 workContext.imageSmoothingEnabled=mode!==3;
 workContext.fillStyle='#fff';workContext.fillRect(0,0,workCanvas.width,workCanvas.height);
 workContext.drawImage(source,x,y,w,h,0,0,workCanvas.width,workCanvas.height);
 const im=workContext.getImageData(0,0,workCanvas.width,workCanvas.height);
 if(mode===1||mode===2){
  const d=im.data,hist=new Uint32Array(256);
  for(let i=0;i<d.length;i+=4){const v=(77*d[i]+150*d[i+1]+29*d[i+2])>>8;d[i]=d[i+1]=d[i+2]=v;hist[v]++;}
  const cut=d.length/4*.02;let low=0,high=255,n=0;
  while(low<255&&(n+=hist[low])<cut)low++;
  n=0;while(high>0&&(n+=hist[high])<cut)high--;
  if(high>low+8){for(let i=0;i<d.length;i+=4){const v=Math.max(0,Math.min(255,(d[i]-low)*255/(high-low)));d[i]=d[i+1]=d[i+2]=mode===2?(v<128?0:255):v;}}
 }
 const code=jsQR(im.data,im.width,im.height,{inversionAttempts:'attemptBoth'});
 if(!code)return null;
 const map=p=>({x:x+p.x*w/im.width,y:y+p.y*h/im.height});
 const p=code.location;
 return {data:code.data,location:{topLeftCorner:map(p.topLeftCorner),topRightCorner:map(p.topRightCorner),bottomRightCorner:map(p.bottomRightCorner),bottomLeftCorner:map(p.bottomLeftCorner)}};
}
function tick(time=0){
 if(!stream)return;
 if(video.readyState>=2&&video.videoWidth&&video.videoHeight&&time-lastScan>=110){
  lastScan=time;
  const w=video.videoWidth,h=video.videoHeight;
  const variants=[[0,0,w,h,1600,0],[w*.2,h*.2,w*.6,h*.6,1600,0],[0,0,w,h,2200,1],[w*.15,h*.15,w*.7,h*.7,1600,1],[0,0,w,h,1000,0],[w*.25,h*.25,w*.5,h*.5,1600,2],[0,0,w,h,2400,3]];
  try{
   const code=decodeRegion(video,...variants[scanPass++%variants.length]);
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
   ctx.clearRect(0,0,w,h);
   if(code){const p=code.location;ctx.strokeStyle='#ffdc00';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(p.topLeftCorner.x,p.topLeftCorner.y);for(const q of [p.topRightCorner,p.bottomRightCorner,p.bottomLeftCorner])ctx.lineTo(q.x,q.y);ctx.closePath();ctx.stroke();
    if(code.data.startsWith('MT:')){payload=code.data;const g=generation;status('Matter QR detected');setTimeout(()=>{if(g!==generation)return;stop();$('registration').hidden=false;},250);return;}
   }
  }catch{stop();status('Camera image could not be decoded. Try restarting or scanning a photo.');return;}
 }
 frame=requestAnimationFrame(tick);
}
function configureControls(track){
 const caps=track.getCapabilities?.()||{}, settings=track.getSettings?.()||{};
 $('camera-controls').hidden=false;
 $('camera-info').textContent='Camera: '+(settings.width||video.videoWidth)+' × '+(settings.height||video.videoHeight)+' · '+(caps.zoom?'Zoom available':'Zoom unavailable')+' · '+(caps.torch?'Flashlight available':'Flashlight unavailable');
 const z=$('camera-zoom');
 if(caps.zoom&&Number.isFinite(caps.zoom.min)&&Number.isFinite(caps.zoom.max)&&caps.zoom.max>caps.zoom.min){
  z.min=caps.zoom.min;z.max=caps.zoom.max;z.step=caps.zoom.step||.1;z.value=settings.zoom??caps.zoom.min;z.hidden=false;$('zoom-label').hidden=false;$('zoom-value').textContent=Number(z.value).toFixed(1)+'×';
 }
 $('camera-torch').hidden=!caps.torch;$('camera-torch').textContent='Flashlight off';$('camera-torch').setAttribute('aria-pressed','false');
}
async function cameraConstraint(name,value){
 const track=stream?.getVideoTracks()[0];if(!track||controlBusy)return false;
 const g=generation;controlBusy=true;
 try{await track.applyConstraints({advanced:[{[name]:value}]});return g===generation;}
 catch{if(g===generation)status('Camera does not support this '+name+' setting.');return false;}
 finally{controlBusy=false;}
}
$('camera-zoom').onchange=async()=>{const z=$('camera-zoom');if(await cameraConstraint('zoom',Number(z.value))){const actual=stream?.getVideoTracks()[0]?.getSettings?.().zoom??Number(z.value);z.value=actual;$('zoom-value').textContent=Number(actual).toFixed(1)+'×';}};
$('camera-torch').onclick=async()=>{if(await cameraConstraint('torch',!torchOn)){torchOn=stream?.getVideoTracks()[0]?.getSettings?.().torch??!torchOn;$('camera-torch').textContent=torchOn?'Flashlight on':'Flashlight off';$('camera-torch').setAttribute('aria-pressed',String(torchOn));}};
function clearManual(){$('manual-panel').hidden=true;$('manual-payload').value='';}
async function start(){
 if(saving)return;clearManual();scanSource='camera';stop();const g=generation;payload=null;$('registration').hidden=true;scanPass=0;lastScan=0;
 try{
  if(typeof jsQR!=='function')throw Error('Local decoder unavailable');
  const media=navigator.mediaDevices;if(!media?.getUserMedia)throw Error('Camera unavailable; use HTTPS or scan a photo.');
  let s;
  try{s=await media.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false});}
  catch(e){if(e.name!=='OverconstrainedError')throw e;s=await media.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});}
  if(g!==generation){s.getTracks().forEach(t=>t.stop());return;}
  stream=s;video.srcObject=s;$('preview').hidden=false;$('stop').hidden=false;await video.play();
  if(g!==generation)return;
  const track=s.getVideoTracks()[0],caps=track.getCapabilities?.()||{};
  if(caps.focusMode?.includes('continuous')){try{await track.applyConstraints({advanced:[{focusMode:'continuous'}]});}catch{}}
  if(g!==generation)return;
  configureControls(track);status('Scanning…');frame=requestAnimationFrame(tick);
 }catch(e){if(g===generation){stop();status(e.name+': '+e.message);}}
}
$('start').onclick=start;
$('scan-photo').onclick=()=>{if(!saving)$('qr-photo').click();};
$('qr-photo').onchange=async()=>{
 const file=$('qr-photo').files[0];$('qr-photo').value='';
 if(!file||saving)return;
 clearManual();stop();const g=generation;scanSource='photo';payload=null;$('registration').hidden=true;
 status('Scanning photo…');
 let url;
 try{
  if(typeof jsQR!=='function')throw Error('Local decoder unavailable');
  if(file.size>32*1024*1024)throw Error('Photo is too large (maximum 32 MiB). Crop it and try again.');
  url=URL.createObjectURL(file);
  const img=new Image();
  await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Unable to open image. Try JPEG or PNG.'));img.src=url;});
  if(g!==generation)return;
  if(!img.naturalWidth||!img.naturalHeight)throw Error('Unable to read image.');
  let nonMatter=false;
  // Try the complete image at several scales, then overlapping crops.
  const w=img.naturalWidth,h=img.naturalHeight;
  const regions=[[0,0,w,h]];
  for(const y of [0,.33])for(const x of [0,.33])regions.push([Math.floor(w*x),Math.floor(h*y),Math.floor(w*.67),Math.floor(h*.67)]);
  // Start with full-frame and crop passes, then enhanced contrast and thresholding.
  for(const [edge,mode] of [[1600,0],[2800,0],[1600,1],[2400,1],[1200,2],[800,0],[2000,3]]){
   for(const [x,y,rw,rh] of regions){
    if(!rw||!rh)continue;
    await new Promise(resolve=>setTimeout(resolve,0));
    if(g!==generation)return;
    const code=decodeRegion(img,x,y,rw,rh,edge,mode);
    if(code?.data.startsWith('MT:')){
     payload=code.data;$('registration').hidden=false;status('Matter QR detected in photo. Select the device.');return;
    }
    if(code)nonMatter=true;
   }
  }
  status(nonMatter?'QR detected, but no Matter code found. Crop around the Matter QR and try again.':'No QR code found. Try a sharper photo or crop closely around the QR code.');
 }catch(e){if(g===generation)status(e.message);}
 finally{if(url)URL.revokeObjectURL(url);if(g===generation){workCanvas.width=1;workCanvas.height=1;}}
};
$('manual-entry').onclick=()=>{if(saving)return;stop();payload=null;scanSource='manual';$('registration').hidden=true;$('manual-panel').hidden=false;$('manual-payload').focus();status('Paste the original Matter QR text.');};
$('manual-cancel').onclick=()=>{stop();clearManual();status('Manual entry cancelled');};
$('manual-use').onclick=async()=>{
 if(saving||!state)return;
 const value=$('manual-payload').value.trim(),g=generation;
 if(!/^MT:[0-9A-Z.-]{19,1021}$/.test(value)){status('Enter a complete MT: payload, not a numeric pairing code.');return;}
 $('manual-use').disabled=true;
 try{
  const r=await fetch('api/validate',{method:'POST',headers:{'Content-Type':'application/json','X-Vault-CSRF':state.csrf},body:JSON.stringify({payload:value})});
  if(g!==generation)return;
  if(!r.ok){const e=await r.json().catch(()=>null);throw Error(typeof e?.detail==='string'?e.detail:'Invalid Matter payload');}
  payload=value;clearManual();$('registration').hidden=false;status('Matter payload validated. Select the device.');
 }catch(e){if(g===generation)status(e.message);}
 finally{$('manual-use').disabled=false;}
};
$('stop').onclick=()=>{stop();status('Stopped');};
$('save').onclick=async()=>{if(saving||!payload||!$('device').value)return;saving=true;$('save').disabled=true;$('start').disabled=true;$('scan-photo').disabled=true;$('manual-entry').disabled=true;const source=scanSource;try{const r=await fetch('api/save',{method:'POST',headers:{'Content-Type':'application/json','X-Vault-CSRF':state.csrf},body:JSON.stringify({payload,device_id:$('device').value})});if(!r.ok){const err=await r.json().catch(()=>null);throw Error('Save failed ('+r.status+'): '+(typeof err?.detail==='string'?err.detail:'Request rejected'));}payload=null;$('registration').hidden=true;await load();if(source!=='camera'){status('Device saved. Choose another scanning method.');}else{saving=false;await start();}}catch(e){status(e.message);}finally{saving=false;$('start').disabled=false;$('scan-photo').disabled=false;$('manual-entry').disabled=false;$('save').disabled=!$('device').value;}};
window.addEventListener('pagehide',stop);load().catch(e=>status(e.message));