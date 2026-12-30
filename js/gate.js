import { watchGate, readGate } from "./gate-sync.js?v=1";
import { api } from "./api.js";

const sheet = document.createElement("link");
sheet.rel = "stylesheet";
sheet.href = "/css/gate.css?v=manual1";
document.head.append(sheet);

const states = { menunggu_verifikasi:"Menunggu verifikasi", aktif:"Aktif", selesai:"Selesai",
  ditolak:"Ditolak", dibatalkan:"Dibatalkan", kedaluwarsa:"Kedaluwarsa" };
const time = value => value && new Intl.DateTimeFormat("id-ID", {
  dateStyle:"medium", timeStyle:"short", timeZone:"Asia/Jakarta"
}).format(new Date(value)) + " WIB";

function el(tag, text, cls) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function button(label, action, cls="") {
  const b = el("button",label,cls);
  b.type = "button";
  b.onclick = action;
  return b;
}
function modal(title) {
  const d = el("dialog",null,"cx-book");
  d.setAttribute("aria-label",title);
  const head = el("div",null,"gb-line");
  head.append(el("h2",title),button("Tutup",()=>d.close()));
  d.append(head);
  d.onclose = () => d.remove();
  document.body.append(d);
  return d;
}
function details(parent, fields) {
  const dl = el("dl");
  for (const [label,value] of Object.entries(fields)) {
    if (value) dl.append(el("dt",label), el("dd",value));
  }
  parent.append(dl);
}
export async function showArrival(item) {
  if (!item.arrival) {
    const d = modal(item.title);
    d.append(el("p",item.description),el("p",time(item.createdAt)));
    d.showModal();
    return;
  }
  const {visit:v} = await api("/gate/arrival/"+encodeURIComponent(item.arrival));
  const d = modal("Kunjungan untuk Anda");
  details(d,{"Nama tamu":v.visitor_name, Keperluan:v.purpose, "Waktu masuk":time(v.reviewed_at),
    Status:states[v.state], "Waktu keluar":time(v.ended_at)});
  d.showModal();
}

export function openBook(main, role) {
  const guard = role === "security";
  document.title = "Buku Tamu | COMPLEX";
  const root = el("section",null,"cx-book");
  main.replaceChildren(root);
  root.innerHTML = `
    <div class="gb-line"><h1>Buku Tamu</h1></div>
    <div class="gb-totals"></div>
    <div class="gb-panel">
      <div class="gb-line">
        <label>Status<select><option value="">Semua status</option></select></label>
        <label>Tanggal pengajuan (WIB)<input type="date"></label>
      </div>
      <p role="status">Memuat kunjungan…</p>
      <div class="gb-list"></div><div class="gb-line"></div>
    </div>`;
  const [head, filters, pager] = root.querySelectorAll(".gb-line");
  const totals = root.querySelector(".gb-totals");
  const list = root.querySelector(".gb-list");
  const info = root.querySelector("p");
  const filter = root.querySelector("select");
  const day = root.querySelector("input");
  for (const [key,label] of Object.entries(states)) filter.add(new Option(label,key));
  if (new URLSearchParams(location.search).get("filter")==="aktif") filter.value="aktif";
  let blocks=[], offset=0, seq=0;
  const prev = button("Sebelumnya",()=>{offset=Math.max(0,offset-20); load();});
  const next = button("Berikutnya",()=>{offset+=20; load();});
  const page = el("span");
  pager.append(prev,page,next);
  const add = button("Tambah tamu",()=>form(), "gb-primary");
  add.disabled=true;
  if (guard) head.append(add);
  filters.append(button("Muat ulang",()=>load()));
  day.onchange = filter.onchange = ()=>{offset=0; load();};

  let loading=false, snapshot="", failed=false;
  const sync = watchGate(() => load("",true),
    () => root.isConnected && !loading && !document.querySelector("dialog[open]"),
    () => 4000);
  function form(v) {
    const d = modal(v ? "Detail kunjungan" : "Tambah tamu");
    if (!v) d.classList.add("gb-manual");
    const f = el("form");
    const message = el("p");
    message.setAttribute("role","alert");
    d.append(f,message);
    if (!v) {
      for (const [key,title,max] of [["name","Nama lengkap",100],["address","Alamat asal",200],
        ["phone","Nomor HP (opsional)",15],["plate","Nomor kendaraan (opsional)",12],["block_id","Blok",0],
        ["house","Nomor rumah",10],["host_name","Nama lengkap warga tujuan",100],["purpose","Keperluan",300]]) {
        const label = el("label",title);
        const field = el(max?"input":"select");
        field.name=key;
        if (key==="plate") field.placeholder="Contoh D 1234 ABC";
        field.required=!["phone","plate"].includes(key);
        if (max) field.maxLength=max;
        else {
          field.add(new Option("Pilih blok",""));
          for (const b of blocks) field.add(new Option(b.name,b.id));
        }
        label.append(field);
        f.append(label);
      }
      f.append(el("p","Periksa identitas dan tujuan sebelum menyimpan. Kunjungan langsung aktif dan hanya warga tujuan yang menerima notifikasi."));
    } else {
      details(f,{"Nama tamu":v.visitor_name, Status:states[v.state], Tujuan:v.host_name,
        Rumah:v.block+" / "+v.host_house, Keperluan:v.purpose, Asal:v.visitor_address,
        Telepon:v.visitor_phone,"Nomor kendaraan":v.vehicle_plate, Pendaftaran:v.manual?"Petugas":"Mandiri",
        Diajukan:time(v.created_at), "Diperiksa oleh":v.reviewer, Pemeriksaan:time(v.reviewed_at),
        Alasan:v.rejection_reason, Keluar:time(v.ended_at), "Dicatat oleh":v.closer});
    }
    const actions = el("div",null,"gb-line");
    let saving=false;
    d.addEventListener("close",()=>{ if(!saving) sync.wake(); });
    d.oncancel = e=>{if(saving)e.preventDefault();};
    async function save(body) {
      if (saving) return;
      saving=true;
      d.querySelectorAll("button").forEach(b=>b.disabled=true);
      message.textContent="Menyimpan…";
      try {
        await api("/gate/visits"+(v?"/"+v.id:""),{method:v?"PATCH":"POST",csrf:true,body});
        sync.changed();
        d.close();
        if (!v) {filter.value="aktif"; day.value=""; offset=0;}
        await load(v?"Status diperbarui.":"Kunjungan aktif. Tamu diizinkan masuk.");
      } catch (e) {
        message.textContent=e.message;
        if(e.status===409) load();
      } finally {
        saving=false;
        d.querySelectorAll("button").forEach(b=>b.disabled=false);
      }
    }
    f.onsubmit=e=>{ e.preventDefault(); if(!v) save(Object.fromEntries(new FormData(f))); };
    if (!v) actions.append(button("Simpan dan izinkan masuk",()=>f.requestSubmit(),"gb-primary"));
    if (guard && v?.state==="menunggu_verifikasi") {
      const label=el("label"," Identitas dan tujuan sudah saya periksa.");
      const check=el("input");
      check.type="checkbox";
      label.prepend(check);
      const reason=el("input");
      reason.maxLength=300;
      const field=el("label","Alasan jika ditolak");
      field.append(reason);
      f.append(label,field);
      actions.append(button("Tolak",()=>{
        if(reason.value.trim().length<3){message.textContent="Isi alasan penolakan minimal 3 karakter.";return;}
        save({status:"ditolak",reason:reason.value.trim()});
      },"gb-danger"),button("Izinkan masuk",()=>{
        if(!check.checked){message.textContent="Periksa identitas dan centang konfirmasi.";return;}
        save({status:"aktif",checked:true});
      },"gb-primary"));
    }
    if (guard && v?.state==="aktif") actions.append(button("Catat kepulangan",()=>{
      if(confirm("Tamu sudah keluar dari kompleks?")) save({status:"selesai"});
    },"gb-primary"));
    f.append(actions);
    d.showModal();
  }
  async function load(note="",auto=false) {
    const ticket=++seq;
    loading=true;
    const params=new URLSearchParams({offset});
    if(filter.value) params.set("filter",filter.value);
    if(day.value) params.set("date",day.value);
    if(!auto) {list.replaceChildren();pager.hidden=true;info.textContent="Memuat…";}
    try {
      const data=await readGate("/gate/visits?"+params);
      if(ticket!==seq)return;
      const signature=JSON.stringify(data);
      if(auto && !failed && signature===snapshot) return;
      snapshot=signature;
      failed=false;
      const focused=list.contains(document.activeElement) ? document.activeElement.dataset.visit : null;
      blocks=data.blocks;
      add.disabled=!blocks.length;
      totals.replaceChildren();
      for(const [key,label] of [["pending","Menunggu verifikasi"],["active","Sedang berkunjung"],["done","Selesai hari ini"]]){
        const card=el("div",label);
        card.prepend(el("strong",data.counts[key]));
        totals.append(card);
      }
      list.replaceChildren();
      info.textContent=note || (data.items.length?"":"Belum ada kunjungan yang sesuai.");
      for(const v of data.items.slice(0,20)){
        const row=el("article",null,"gb-line");
        const meta=el("div");
        meta.append(el("strong",v.visitor_name),el("p",v.block+" / "+v.host_house+" · "+v.host_name),
          el("small",time(v.created_at)));
        row.append(meta,el("span",states[v.state],"gb-tag "+v.state),
          button(guard && v.state==="menunggu_verifikasi"?"Verifikasi":"Detail",()=>form(v)));
        row.querySelector("button").dataset.visit=v.id;
        list.append(row);
      }
      if(focused) {
        const match=Array.from(list.querySelectorAll("button")).find(b=>b.dataset.visit===focused);
        (match || filter).focus({preventScroll:true});
      }
      page.textContent="Halaman "+(offset/20+1);
      prev.disabled=!offset;
      next.disabled=data.items.length<=20;
      pager.hidden=!offset && next.disabled;
    } catch(e) {
      if(ticket===seq) {
        failed=true;
        info.textContent="Daftar belum diperbarui. "+e.message;
        if(e.status===401 || e.status===403) {
          list.replaceChildren(); totals.replaceChildren(); add.disabled=true;
          pager.hidden=true;
        }
        return e;
      }
    } finally { if(ticket===seq) loading=false; }
  }
  load();
}
