const modal=document.getElementById("modal"), fileInput=document.getElementById("fileInput"), statusBox=document.getElementById("status");
let activeTool="merge", historyItems=[], pendingDownloadUrl=null;
const cfg={
 merge:{title:"Gabungkan PDF",desc:"Pilih minimal dua PDF.",hint:"PDF · Maksimal 20 file · 50 MB/file",multi:true,accept:".pdf",endpoint:"/api/merge",field:"files",download:"DOXTRA-gabungan.pdf"},
 split:{title:"Pisahkan PDF",desc:"Setiap halaman akan menjadi file PDF tersendiri di dalam ZIP.",hint:"Satu file PDF · Maksimal 50 MB",accept:".pdf",endpoint:"/api/split",download:"DOXTRA-hasil-pisah.zip"},
 extract:{title:"Ambil Halaman",desc:"Masukkan nomor halaman yang ingin disimpan.",hint:"Satu file PDF",accept:".pdf",endpoint:"/api/extract",download:"DOXTRA-halaman-pilihan.pdf",extra:'<label>Nomor halaman</label><input name="pages" placeholder="Contoh: 1, 3, 5" required>'},
 rotate:{title:"Putar Halaman",desc:"Pilih sudut rotasi dan halaman. Kosongkan halaman untuk memutar semua.",hint:"Satu file PDF",accept:".pdf",endpoint:"/api/rotate",download:"DOXTRA-rotasi.pdf",extra:'<label>Sudut rotasi</label><select name="angle"><option value="90">90°</option><option value="180">180°</option><option value="270">270°</option></select><label>Halaman (opsional)</label><input name="pages" placeholder="Kosong = semua halaman, atau 1, 3, 5">'},
 delete:{title:"Hapus Halaman",desc:"Masukkan nomor halaman yang akan dihapus.",hint:"Satu file PDF",accept:".pdf",endpoint:"/api/delete-pages",download:"DOXTRA-halaman-dihapus.pdf",extra:'<label>Halaman yang dihapus</label><input name="pages" placeholder="Contoh: 2, 4" required>'},
 reorder:{title:"Urutkan Halaman",desc:"Tulis urutan baru semua halaman. Setiap nomor harus dipakai tepat satu kali.",hint:"Satu file PDF",accept:".pdf",endpoint:"/api/reorder",download:"DOXTRA-urutan-baru.pdf",extra:'<label>Urutan halaman baru</label><input name="pages" placeholder="Contoh: 3, 1, 2" required>'},
 watermark:{title:"Tambah Watermark",desc:"Teks watermark akan ditambahkan ke setiap halaman.",hint:"Satu file PDF",accept:".pdf",endpoint:"/api/watermark",download:"DOXTRA-watermark.pdf",extra:'<label>Teks watermark</label><input name="text" maxlength="80" placeholder="Contoh: RAHASIA" required>'},
 numbers:{title:"Nomor Halaman",desc:"Tambahkan nomor halaman otomatis di bagian bawah.",hint:"Satu file PDF",accept:".pdf",endpoint:"/api/page-numbers",download:"DOXTRA-nomor-halaman.pdf"},
 images:{title:"Gambar ke PDF",desc:"Pilih beberapa gambar JPG atau PNG untuk disatukan menjadi PDF.",hint:"JPG / PNG · Maksimal 20 gambar · 50 MB/file",accept:".jpg,.jpeg,.png,image/jpeg,image/png",multi:true,endpoint:"/api/images-to-pdf",field:"files",download:"DOXTRA-gambar-ke-pdf.pdf"},
 optimize:{title:"Optimalkan PDF",desc:"Simpan ulang PDF menggunakan object streams. Ukuran file belum tentu lebih kecil.",hint:"Satu file PDF",accept:".pdf",endpoint:"/api/optimize",download:"DOXTRA-optimized.pdf"}
};
function openTool(key){if(pendingDownloadUrl){URL.revokeObjectURL(pendingDownloadUrl);pendingDownloadUrl=null;}activeTool=key;const c=cfg[key];document.getElementById("modalTitle").textContent=c.title;document.getElementById("modalDesc").textContent=c.desc;document.getElementById("fileHint").textContent=c.hint;fileInput.accept=c.accept;fileInput.multiple=!!c.multi;fileInput.value="";document.getElementById("extraFields").innerHTML=c.extra||"";document.getElementById("selectedFiles").textContent="";statusBox.textContent="";statusBox.className="";document.getElementById("submitBtn").disabled=false;document.getElementById("submitBtn").hidden=false;document.getElementById("downloadBtn").hidden=true;document.getElementById("loadingState").hidden=true;modal.classList.add("show")}
document.querySelectorAll("[data-tool]").forEach(card=>card.querySelector("button").addEventListener("click",()=>openTool(card.dataset.tool)));
document.getElementById("closeModal").onclick=()=>modal.classList.remove("show");modal.addEventListener("click",e=>{if(e.target===modal)modal.classList.remove("show")});
document.getElementById("jumpTools").onclick=()=>document.getElementById("alat").scrollIntoView({behavior:"smooth"});
fileInput.addEventListener("change",()=>{document.getElementById("selectedFiles").textContent=[...fileInput.files].map(f=>`${f.name} · ${(f.size/1048576).toFixed(2)} MB`).join("\n")});
document.getElementById("toolForm").addEventListener("submit",async e=>{
 e.preventDefault();const c=cfg[activeTool],files=[...fileInput.files];if(!files.length)return status("Pilih file terlebih dahulu.",true);if(activeTool==="merge"&&files.length<2)return status("Pilih minimal dua file PDF.",true);
 const fd=new FormData();if(c.multi)files.forEach(f=>fd.append(c.field,f));else fd.append("file",files[0]);
 document.querySelectorAll("#extraFields input,#extraFields select").forEach(el=>fd.append(el.name,el.value));
 const btn=document.getElementById("submitBtn"),loader=document.getElementById("loadingState"),downloadBtn=document.getElementById("downloadBtn");
 const startedAt=Date.now();btn.disabled=true;btn.hidden=true;downloadBtn.hidden=true;loader.hidden=false;status("Sedang memproses file. Mohon tunggu sekitar 15 detik...",false);
 try{
   const r=await fetch(c.endpoint,{method:"POST",body:fd});
   if(!r.ok){const data=await r.json().catch(()=>({}));throw Error(data.error||"Proses gagal.")}
   const blob=await r.blob();
   // Tampilkan animasi minimal sekitar 15 detik, termasuk bila proses server selesai lebih cepat.
   const remaining=Math.max(0,15000-(Date.now()-startedAt));
   if(remaining) await new Promise(resolve=>setTimeout(resolve,remaining));
   if(pendingDownloadUrl)URL.revokeObjectURL(pendingDownloadUrl);
   pendingDownloadUrl=URL.createObjectURL(blob);
   downloadBtn.onclick=()=>{const a=document.createElement("a");a.href=pendingDownloadUrl;a.download=c.download;document.body.appendChild(a);a.click();a.remove();};
   loader.hidden=true;downloadBtn.hidden=false;
   addHistory(c.title,files.map(f=>f.name).join(", "));
   status("Selesai! Klik tombol Download Hasil untuk menyimpan file.",false);
 }catch(err){loader.hidden=true;btn.hidden=false;status(err.message,true)}
 finally{btn.disabled=false;btn.textContent="Proses Sekarang →"}
});
function status(msg,error){statusBox.textContent=msg;statusBox.className=error?"error":""}
function addHistory(action,name){historyItems.unshift({action,name});historyItems=historyItems.slice(0,6);renderHistory()}
function renderHistory(){const el=document.getElementById("history");if(!historyItems.length){el.className="history-empty";el.innerHTML="<span>▤</span><b>Belum ada aktivitas</b><small>Hasil pemrosesan akan muncul di sini.</small>";return}el.className="";el.innerHTML=historyItems.map(x=>`<div class="history-row"><span class="file-icon">▤</span><b>${escapeHtml(x.action)}</b><small>${escapeHtml(x.name)}</small></div>`).join("")}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
document.getElementById("clearHistory").onclick=()=>{historyItems=[];renderHistory()};
document.getElementById("search").addEventListener("input",e=>{const q=e.target.value.toLowerCase();document.querySelectorAll(".tool-card").forEach(c=>c.style.display=(!q||(c.dataset.search||"").includes(q))?"":"none")});
