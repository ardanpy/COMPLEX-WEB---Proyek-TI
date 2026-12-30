const {user,api}=window.CX;
if(!['admin','warga'].includes(user.role)) location.replace('beranda.html');
else await start();

async function start(){
 const admin=user.role==='admin';
 const main=document.querySelector('main');
 const $=id=>document.getElementById(id);
 const money=n=>'Rp'+Number(n).toLocaleString('id-ID');
 const date=(d,month=false)=>d?new Date(d.slice(0,10)+'T12:00:00').toLocaleDateString('id-ID',{month:'long',year:'numeric',day:month?undefined:'numeric'}):'—';
 const period=b=>b.period.slice(0,7);
 const state=b=>b.status_raw!=='belum_dibayar'?b.status_raw:b.proof_status==='menunggu'?'cek':b.proof_status==='ditolak'?'ulang':'baru';
 const names={cek:'Menunggu verifikasi',ulang:'Bukti ditolak',baru:'Belum dibayar',lunas:'Lunas',dibayar:'Lunas'};
 function el(tag,text,cls){
   const e=document.createElement(tag);
   if(text!=null)e.textContent=text;
   if(cls)e.className=cls;
   return e;
 }
 document.title='Iuran | COMPLEX';
 const css=el('link'); css.rel='stylesheet';css.href='css/iuran.css?v=1';
 const ready=new Promise(resolve=>css.onload=css.onerror=resolve);
 document.head.append(css);
 main.className='dashboard-content fees';
 main.innerHTML=`
 <div class="fee-top"><div><h1>Iuran bulanan</h1><p>${admin?'Terbitkan tagihan dan periksa bukti pembayaran warga.':'Lihat tagihan rumah Anda dan kirim bukti pembayaran.'}</p></div>
 ${admin?'<button id="newBill" class="primary" aria-expanded="false" aria-controls="makeBill">Buat tagihan</button>':''}</div>
 <p id="feeMsg" role="status" hidden></p>
 <section id="makeBill" hidden></section>
 <div id="ledger" hidden>
 <section class="balance" aria-label="Rekap tagihan">
 <div><span>Total belum lunas</span><strong id="openAmt"></strong></div>
 <div><span>Menunggu verifikasi</span><strong id="pending"></strong></div>
 <div><span>Total lunas</span><strong id="paidAmt"></strong></div>
 </section>
 <section class="ledger"><div class="fee-top"><h2>${admin?'Rekap pembayaran':'Tagihan dan riwayat'}</h2><button id="reload">Muat ulang</button></div>
 <div class="tools"><label>Periode<select id="period"></select></label>
 <label>Status<select id="status"><option value="">Semua status</option><option value="open">Belum lunas</option><option value="cek">Menunggu verifikasi</option><option value="ulang">Bukti ditolak</option><option value="paid">Lunas</option></select></label>
 ${admin?'<label>Rumah<input id="house" type="search" placeholder="Cari blok atau nomor"></label>':''}</div>
 <p id="counter" aria-live="polite"></p>
 <div id="rows"></div><div class="pager" id="pager" hidden><button id="prev">Sebelumnya</button><button id="next">Berikutnya</button></div></section></div>
 <p id="loadState" role="status">Memuat tagihan…</p><button id="retry" hidden>Coba lagi</button>`;
 let bills=[],page=0,busy=false;
 const paid=b=>['lunas','dibayar','sudah_dibayar'].includes(state(b));
 const address=b=>[b.block,b.house_number].filter(Boolean).join(' / ');
 function notice(text,bad=false){
   const box=$('feeMsg');box.hidden=!text;box.textContent=text;box.classList.toggle('bad',bad);
 }
 function draw(reset=true){
   if(reset)page=0;
   const search=admin?$('house').value.trim().toLowerCase():'';
   const range=bills.filter(b=>(!$('period').value||period(b)===$('period').value)&&address(b).toLowerCase().includes(search));
   const sum=arr=>money(arr.reduce((a,b)=>a+Number(b.amount),0));
   $('openAmt').textContent=sum(range.filter(b=>b.status_raw==='belum_dibayar'));
   $('pending').textContent=range.filter(b=>state(b)==='cek').length+' bukti';
   $('paidAmt').textContent=sum(range.filter(paid));
   const s=$('status').value;
   const results=range.filter(b=>!s||(s==='open'?b.status_raw==='belum_dibayar':s==='paid'?paid(b):state(b)===s));
   const rows=$('rows'); rows.replaceChildren();
   $('counter').textContent=results.length? (1+page*10)+'–'+Math.min((page+1)*10,results.length)+' dari '+results.length+' tagihan':'';
   $('pager').hidden=results.length<=10;
   $('prev').disabled=!page;$('next').disabled=(page+1)*10>=results.length;
   if(!results.length){
     const empty=el('div',null,'empty');empty.append(el('h3',bills.length?'Tidak ada tagihan yang sesuai':'Belum ada tagihan'),el('p',bills.length?'Coba ubah filter di atas.':admin?'Gunakan tombol Buat tagihan untuk memulai.':'Tagihan akan muncul di sini setelah diterbitkan pengurus.'));
     rows.append(empty);
   }
   for(const b of results.slice(page*10,page*10+10)){
     const k=state(b),row=el('article'),top=el('div',null,'fee-top'),left=el('div'),right=el('div',null,'amount');
     left.append(el('h3',(admin?address(b)+' · ':'')+date(period(b)+'-01',true)),el('p','Jatuh tempo '+date(b.due_date)));
     right.append(el('strong',money(b.amount)),el('span',names[k]||b.status,'pill '+(paid(b)?'ok':k==='cek'?'waiting':'owed')));
     top.append(left,right);row.append(top);
     if(b.note)row.append(el('p',b.note));
     if(b.paid_on)row.append(el('p','Pembayaran '+date(b.paid_on)+' · '+money(b.paid_amount)));
     if(b.reject_reason)row.append(el('p','Alasan penolakan: '+b.reject_reason,'error'));
     if(admin&&k==='cek')review(row,b);
     if(!admin&&['baru','ulang'].includes(k))upload(row,b);
     rows.append(row);
   }
 }
 async function load(){
   $('ledger').hidden=true;$('loadState').hidden=false;$('retry').hidden=true;
   $('loadState').textContent='Memuat tagihan…';
   const data=[];
   for(;;){
     const r=await api('/dues?offset='+data.length);
     if(!r.ok||!Array.isArray(r.data.bills)||(!r.data.bills.length&&r.data.has_more)){
       $('loadState').textContent='Tagihan belum dapat dimuat. Periksa koneksi.';$('retry').hidden=false;return;
     }
     data.push(...r.data.bills);
     if(!r.data.has_more)break;
   }
   bills=[...new Map(data.map(b=>[b.id,b])).values()];
   const old=$('period').value, months=[...new Set(bills.map(period))];
   $('period').replaceChildren(new Option('Semua periode',''),...months.map(p=>new Option(date(p+'-01',true),p)));
   if(months.includes(old))$('period').value=old;
   $('loadState').hidden=true;$('ledger').hidden=false;draw();
 }
 async function send(path,method,body,feedback,onSuccess){
   if(busy)return;
   busy=true;main.inert=true;
   try{
     const r=await api(path,{method,body});
     if(!r.ok){feedback.textContent=r.data.error||'Perubahan gagal disimpan.';return}
     notice(onSuccess(r.data));await load();$('feeMsg').scrollIntoView({block:'center'});
   }finally{busy=false;main.inert=false}
 }
 function upload(row,b){
   const details=el('details'),form=el('form');
   details.append(el('summary',state(b)==='ulang'?'Kirim ulang bukti':'Unggah bukti bayar'),form);
   form.innerHTML=`<div class="tools"><label>Jumlah dibayar (Rp)<input type="number" min="1" max="999999999999" name="amount" required></label>
   <label>Tanggal bayar<input type="date" name="paid_on" required></label>
   <label>Cara bayar<select name="method"><option value="transfer">Transfer</option><option value="tunai">Tunai</option><option value="qris">QRIS</option></select></label></div>
   <label>Foto bukti bayar (JPG, PNG, WebP)<input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required></label>
   <button class="primary">Kirim bukti bayar</button><p role="alert" class="error"></p>`;
   form.elements.amount.value=b.amount;
   const day=form.elements.paid_on;
   day.max=day.value=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'});
   form.onsubmit=e=>{e.preventDefault();send('/dues/'+encodeURIComponent(b.id)+'/proof','POST',new FormData(form),form.querySelector('p'),()=> 'Bukti terkirim. Menunggu verifikasi pengurus.')};
   row.append(details);
 }
 function review(row,b){
   const a=el('a','Lihat bukti bayar');a.href='/dues/proofs/'+encodeURIComponent(b.proof_id)+'/photo';a.target='_blank';a.rel='noopener';
   const form=el('form');form.innerHTML=`<label>Alasan jika ditolak<input maxlength="300" name="reason"></label><div class="pager"><button class="primary" value="diterima">Terima bukti</button><button class="error" value="ditolak">Tolak bukti</button></div><p role="alert" class="error"></p>`;
   form.onsubmit=e=>{
     e.preventDefault();const status=e.submitter?.value,reason=form.elements.reason.value.trim(),msg=form.querySelector('p');
     if(!status)return;
     if(status==='ditolak'&&!reason){msg.textContent='Isi alasan penolakan.';return}
     if(!confirm((status==='diterima'?'Terima':'Tolak')+' bukti '+address(b)+' untuk '+date(period(b)+'-01',true)+'?'))return;
     send('/admin/dues/proofs/'+encodeURIComponent(b.proof_id),'PATCH',{status,reason:status==='ditolak'?reason:null},msg,()=> 'Bukti pembayaran '+status+'.');
   };
   row.append(a,form);
 }
 if(admin){
  const box=$('makeBill');
  $('newBill').onclick=async()=>{
    box.hidden=!box.hidden;
    $('newBill').textContent=box.hidden?'Buat tagihan':'Tutup formulir';
    $('newBill').setAttribute('aria-expanded',String(!box.hidden));
    if(box.hidden||box.querySelector('form'))return;
    box.textContent='Memuat daftar blok…';
    const r=await api('/blocks');
    if(!r.ok){box.textContent='Blok gagal dimuat. Tutup dan buka kembali formulir.';return}
    box.innerHTML=`<form id="adminBill">
              <div class="admin-fields">
                <label>Cakupan<select class="form-input" name="scope">
                  <option value="unit">Satu rumah</option>
                  <option value="block">Semua rumah terdaftar dalam satu blok</option>
                  <option value="all">Semua rumah terdaftar di kompleks</option>
                </select></label>
                <label data-bill-block>Blok<select class="form-input" name="block_id" required></select></label>
                <label data-bill-unit>Nomor rumah<input class="form-input" name="house_number" required maxlength="10"></label>
                <label>Periode (YYYY-MM)<input class="form-input" name="period" type="month" required></label>
                <label>Nominal (Rp)<input class="form-input" name="amount" type="number" min="1" max="999999999999" required></label>
                <label>Jatuh tempo<input class="form-input" name="due_date" type="date" required></label>
              </div>
              <label>Catatan<textarea class="form-input" name="note" rows="2" maxlength="500"></textarea></label>
              <button type="submit" class="primary">Buat tagihan</button>
              <p role="status"></p>
            </form>`;
    const form=box.querySelector('form'),f=form.elements;
    f.block_id.replaceChildren(new Option('Pilih blok',''),...r.data.blocks.map(b=>new Option(b.name,b.id)));
    function scope(){
      form.querySelector('[data-bill-block]').hidden=f.block_id.disabled=f.scope.value==='all';
      form.querySelector('[data-bill-unit]').hidden=f.house_number.disabled=f.scope.value!=='unit';
    }
    f.scope.onchange=scope;scope();
    form.onsubmit=e=>{
      e.preventDefault();
      const {scope:kind,...body}=Object.fromEntries(new FormData(form));
      if(kind==='all')body.block_id=null;
      const to=kind==='all'?'semua rumah':f.block_id.selectedOptions[0].text+(kind==='unit'?' / '+body.house_number:' (seluruh blok)');
      if(!confirm('Buat tagihan '+money(body.amount)+' per rumah untuk '+to+' pada '+body.period+'?'))return;
      send('/admin/dues/bills'+(kind==='unit'?'':'/bulk'),'POST',body,form.querySelector('p'),data=>{
       form.reset();scope();$('newBill').click();$('status').value='';$('house').value='';$('period').value='';
       return kind==='unit'?'Tagihan berhasil dibuat.':data.created+' tagihan dibuat. '+data.skipped+' sudah ada.';
      });
    };
  };
 }
 $('prev').onclick=()=>{page--;draw(false)};
 $('next').onclick=()=>{page++;draw(false)};
 $('reload').onclick=$('retry').onclick=load;
 $('period').onchange=$('status').onchange=()=>draw();
 if(admin)$('house').oninput=()=>draw();
 load();await ready;
}
