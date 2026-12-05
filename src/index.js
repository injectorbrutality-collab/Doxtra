import { PDFDocument, degrees, rgb, StandardFonts } from "pdf-lib";
import JSZip from "jszip";

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const MAX_FILES = 20;

function jsonError(message, status = 400) {
  return Response.json({ error: message }, { status });
}

function fileLike(value) {
  return value && typeof value.arrayBuffer === "function" && typeof value.name === "string";
}

async function getFiles(form, field = "file", multiple = false) {
  const values = multiple ? form.getAll(field) : [form.get(field)];
  const files = values.filter(fileLike);
  if (!files.length) throw new Error("Pilih file terlebih dahulu.");
  if (files.length > MAX_FILES) throw new Error("Maksimal 20 file per permintaan.");
  for (const file of files) {
    if (file.size > MAX_FILE_SIZE) throw new Error("Maksimal ukuran 50 MB per file.");
    const allowed = /\.(pdf|jpe?g|png)$/i.test(file.name) ||
      /^(application\/pdf|image\/jpeg|image\/png)$/i.test(file.type || "");
    if (!allowed) throw new Error("Format file tidak didukung.");
  }
  return files;
}

async function loadPdf(file) {
  if (!file) throw new Error("Pilih file PDF terlebih dahulu.");
  if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
    throw new Error("File harus berformat PDF.");
  }
  return PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: false });
}

function parsePages(raw, total) {
  const values = String(raw || "").split(",").map(s => Number(s.trim()));
  if (!values.length || values.some(n => !Number.isInteger(n) || n < 1 || n > total)) {
    throw new Error(`Nomor halaman harus antara 1 sampai ${total}.`);
  }
  return values.map(n => n - 1);
}

function download(bytes, filename, type = "application/pdf") {
  return new Response(bytes, {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store"
    }
  });
}

async function handleApi(request, pathname) {
  if (request.method === "GET" && pathname === "/api/health") {
    return Response.json({ ok: true, app: "DOXTRA PDF", version: "1.1.0-cloudflare" });
  }
  if (request.method !== "POST") return jsonError("Metode tidak didukung.", 405);

  let form;
  try {
    form = await request.formData();
  } catch {
    return jsonError("Data upload tidak terbaca. Silakan pilih file lagi.");
  }

  try {
    if (pathname === "/api/merge") {
      const files = await getFiles(form, "files", true);
      if (files.length < 2) return jsonError("Pilih minimal 2 file PDF.");
      const out = await PDFDocument.create();
      for (const file of files) {
        const src = await loadPdf(file);
        const pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach(page => out.addPage(page));
      }
      return download(await out.save(), "DOXTRA-gabungan.pdf");
    }

    if (pathname === "/api/split") {
      const [file] = await getFiles(form);
      const src = await loadPdf(file);
      const total = src.getPageCount();
      if (total > 100) return jsonError("Maksimal 100 halaman untuk pemisahan ZIP.");
      const zip = new JSZip();
      for (let i = 0; i < total; i++) {
        const one = await PDFDocument.create();
        const [page] = await one.copyPages(src, [i]);
        one.addPage(page);
        zip.file(`halaman-${String(i + 1).padStart(3, "0")}.pdf`, await one.save());
      }
      const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
      return download(bytes, "DOXTRA-hasil-pisah.zip", "application/zip");
    }

    if (pathname === "/api/extract") {
      const [file] = await getFiles(form);
      const src = await loadPdf(file);
      const indices = parsePages(form.get("pages"), src.getPageCount());
      const out = await PDFDocument.create();
      const pages = await out.copyPages(src, indices);
      pages.forEach(page => out.addPage(page));
      return download(await out.save(), "DOXTRA-halaman-pilihan.pdf");
    }

    if (pathname === "/api/rotate") {
      const [file] = await getFiles(form);
      const doc = await loadPdf(file);
      const angle = Number(form.get("angle") || 90);
      if (![90, 180, 270].includes(angle)) return jsonError("Pilih rotasi 90, 180, atau 270 derajat.");
      const rawPages = form.get("pages");
      const indices = rawPages
        ? parsePages(rawPages, doc.getPageCount())
        : Array.from({ length: doc.getPageCount() }, (_, i) => i);
      indices.forEach(i => {
        const page = doc.getPage(i);
        page.setRotation(degrees((page.getRotation().angle + angle) % 360));
      });
      return download(await doc.save(), "DOXTRA-rotasi.pdf");
    }

    if (pathname === "/api/delete-pages") {
      const [file] = await getFiles(form);
      const doc = await loadPdf(file);
      const indices = parsePages(form.get("pages"), doc.getPageCount()).sort((a, b) => b - a);
      if (indices.length >= doc.getPageCount()) return jsonError("Tidak boleh menghapus semua halaman PDF.");
      indices.forEach(i => doc.removePage(i));
      return download(await doc.save(), "DOXTRA-halaman-dihapus.pdf");
    }

    if (pathname === "/api/reorder") {
      const [file] = await getFiles(form);
      const src = await loadPdf(file);
      const order = parsePages(form.get("pages"), src.getPageCount());
      if (order.length !== src.getPageCount() || new Set(order).size !== src.getPageCount()) {
        return jsonError(`Masukkan semua halaman tepat satu kali. Contoh untuk ${src.getPageCount()} halaman: ${Array.from({ length: src.getPageCount() }, (_, i) => i + 1).join(",")}`);
      }
      const out = await PDFDocument.create();
      const pages = await out.copyPages(src, order);
      pages.forEach(page => out.addPage(page));
      return download(await out.save(), "DOXTRA-urutan-baru.pdf");
    }

    if (pathname === "/api/watermark") {
      const [file] = await getFiles(form);
      const doc = await loadPdf(file);
      const text = String(form.get("text") || "DOXTRA").slice(0, 80);
      if (!text.trim()) return jsonError("Masukkan teks watermark.");
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      doc.getPages().forEach(page => {
        const { width, height } = page.getSize();
        const size = Math.max(22, Math.min(52, width / 12));
        page.drawText(text, {
          x: width * 0.12, y: height * 0.48, size, font,
          color: rgb(0.82, 0.08, 0.12), opacity: 0.22, rotate: degrees(-28)
        });
      });
      return download(await doc.save(), "DOXTRA-watermark.pdf");
    }

    if (pathname === "/api/page-numbers") {
      const [file] = await getFiles(form);
      const doc = await loadPdf(file);
      const font = await doc.embedFont(StandardFonts.Helvetica);
      doc.getPages().forEach((page, i) => {
        const { width } = page.getSize();
        const label = `${i + 1} / ${doc.getPageCount()}`;
        page.drawText(label, { x: width / 2 - 18, y: 18, size: 9, font, color: rgb(0.35, 0.35, 0.35) });
      });
      return download(await doc.save(), "DOXTRA-nomor-halaman.pdf");
    }

    if (pathname === "/api/images-to-pdf") {
      const files = await getFiles(form, "files", true);
      const doc = await PDFDocument.create();
      for (const file of files) {
        let image;
        if (/png$/i.test(file.name) || file.type === "image/png") {
          image = await doc.embedPng(await file.arrayBuffer());
        } else if (/\.(jpe?g)$/i.test(file.name) || file.type === "image/jpeg") {
          image = await doc.embedJpg(await file.arrayBuffer());
        } else {
          return jsonError("Gunakan gambar JPG atau PNG yang valid.");
        }
        const page = doc.addPage([image.width, image.height]);
        page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
      }
      return download(await doc.save(), "DOXTRA-gambar-ke-pdf.pdf");
    }

    if (pathname === "/api/optimize") {
      const [file] = await getFiles(form);
      const doc = await loadPdf(file);
      return download(await doc.save({ useObjectStreams: true, addDefaultPage: false }), "DOXTRA-optimized.pdf");
    }

    return jsonError("Endpoint tidak ditemukan.", 404);
  } catch (error) {
    const message = error?.message || "";
    if (/encrypted|password/i.test(message)) return jsonError("PDF terkunci atau terenkripsi. Buka kunci PDF terlebih dahulu.");
    if (/Nomor halaman|Masukkan semua halaman|Tidak boleh menghapus|Pilih rotasi|Masukkan teks/i.test(message)) return jsonError(message);
    if (/Format file|ukuran 50 MB|Maksimal 20 file|Pilih file/i.test(message)) return jsonError(message);
    return jsonError("Proses gagal. Periksa file PDF/gambar dan coba lagi.");
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) return handleApi(request, url.pathname);
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("DOXTRA PDF: asset website belum dikonfigurasi.", { status: 503 });
  }
};
