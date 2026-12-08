(() => {
 const el=id=>document.getElementById(id);
 let selected=null, approved=false, busy=false, url=null;
 const message=s=>{el('backup-status').textContent=s;};
 function invalidate(){approved=false;el('backup-merge').disabled=true;el('merge-result').replaceChildren();}
 function buttons(){el('backup-export').disabled=busy;el('backup-preview').disabled=busy||!selected;el('backup-merge').disabled=busy||!approved;el('backup-file').disabled=busy;el('import-password').disabled=busy;}
 function revoke(){if(url)URL.revokeObjectURL(url);url=null;el('backup-download').hidden=true;el('backup-download').removeAttribute('href');}
 async function request(path,body){
  if(!state)throw Error('Vault not loaded. Refresh and retry.');
  const r=await fetch('api/backup/'+path,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Vault-CSRF':state.csrf},body:JSON.stringify(body)});
  if(!r.ok){const e=await r.json().catch(()=>null);throw Error(typeof e?.detail==='string'?e.detail:'Request failed ('+r.status+')');}
  return r;
 }
 el('backup-format').onchange=()=>{revoke();const encrypted=el('backup-format').value==='encrypted';el('export-password-box').hidden=!encrypted;el('plain-warning').hidden=encrypted;el('export-password').value='';el('export-confirm').value='';};
 el('backup-export').onclick=async()=>{
  if(busy)return;revoke();const mode=el('backup-format').value,password=el('export-password').value;
  if(mode==='encrypted'&&(password.length<12||password!==el('export-confirm').value)){message('Enter matching passwords of at least 12 characters.');return;}
  if(mode==='plain'&&!window.confirm('Export unencrypted commissioning credentials?'))return;
  busy=true;buttons();message('Preparing backup…');
  try{const r=await request('export',{mode,password:mode==='encrypted'?password:null});url=URL.createObjectURL(await r.blob());const a=el('backup-download');a.href=url;a.download='matter-vault-'+new Date().toISOString().slice(0,10)+(mode==='encrypted'?'-encrypted':'')+'.json';a.hidden=false;a.click();message('Backup prepared. If the download did not start, tap the download link.');}
  catch(e){message(e.message);}finally{el('export-password').value='';el('export-confirm').value='';busy=false;buttons();}
 };
 el('backup-file').onchange=async()=>{
  selected=null;invalidate();buttons();el('import-password').value='';el('import-password-box').hidden=true;
  const f=el('backup-file').files[0];if(!f)return;
  if(f.size>16*1024*1024){message('Backup exceeds 16 MiB.');return;}
  busy=true;buttons();
  try{const obj=JSON.parse(await f.text());if(!obj||!['matter-vault','matter-vault-encrypted'].includes(obj.format)||obj.version!==1)throw Error('Unsupported backup format');selected=obj;el('import-password-box').hidden=obj.format!=='matter-vault-encrypted';message('Backup loaded. Preview the merge.');}
  catch{message('Invalid or unsupported backup file.');}finally{busy=false;buttons();}
 };
 el('import-password').oninput=()=>{invalidate();buttons();};
 function show(result,preview){
  const box=el('merge-result');box.replaceChildren();const p=document.createElement('p');p.textContent=(preview?'Would add: ':'Added: ')+result.added+' · Duplicates skipped: '+result.duplicates+' · Conflicts skipped: '+result.conflicts;box.append(p);
  for(const item of result.details){const line=document.createElement('p');line.className='warning';line.textContent=item.name+' ('+item.device_id+'): '+item.reason;box.append(line);}
 }
 async function perform(preview){
  if(busy||!selected||(!preview&&!approved))return;
  if(!preview&&!window.confirm('Merge new records and skip conflicts?'))return;
  invalidate();busy=true;buttons();message(preview?'Checking backup…':'Merging backup…');
  try{const r=await request('import',{backup:selected,password:el('import-password').value,preview});const result=await r.json();show(result,preview);
   if(preview){approved=result.added>0;message('Preview complete. No records changed.');}
   else{selected=null;el('backup-file').value='';el('import-password').value='';el('import-password-box').hidden=true;message('Merge complete. Existing records preserved.');try{await load();}catch{message('Merge complete. Refresh the device list manually.');}}
  }catch(e){message(e.message);}finally{busy=false;buttons();}
 }
 el('backup-preview').onclick=()=>perform(true);el('backup-merge').onclick=()=>perform(false);
 window.addEventListener('pagehide',revoke);buttons();
})();
