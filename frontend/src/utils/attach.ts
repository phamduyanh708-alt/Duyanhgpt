import type { Attachment } from '../types';

const MAX_TEXT = 200_000;

async function shrink(file: File) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
}

async function zipText(file: File) {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  let out = '';
  for (const f of Object.values(zip.files)) {
    if (f.dir || /(node_modules|\.git|dist|build)\/|(^|\/)\.env|lock\.json$|\.(png|jpe?g|gif|webp|mp3|mp4|ttf|woff2?|zip|apk|so|class|jar|pdf)$/i.test(f.name)) continue;
    const t = await f.async('string');
    if (!t.includes('\u0000')) out += `\n=== ${f.name} ===\n${t}`;
    if (out.length > MAX_TEXT) break;
  }
  return out;
}

async function pdfText(file: File) {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  let out = '';
  for (let i = 1; i <= doc.numPages && out.length < MAX_TEXT; i++) {
    const page = await (await doc.getPage(i)).getTextContent();
    out += page.items.map((x) => ('str' in x ? x.str : '')).join(' ') + '\n';
  }
  return out;
}

export async function readAttachment(file: File): Promise<Attachment> {
  if (file.size > 15_000_000) throw new Error(`${file.name}: tệp quá 15MB`);
  if (file.type.startsWith('image/')) return { name: file.name, image: await shrink(file) };
  let text: string;
  if (/\.zip$/i.test(file.name)) text = await zipText(file);
  else if (/\.pdf$/i.test(file.name)) text = await pdfText(file);
  else if (/\.docx$/i.test(file.name)) text = (await (await import('mammoth')).extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
  else text = await file.text();
  if (!text.trim() || text.includes('\u0000')) throw new Error(`${file.name}: không đọc được chữ trong tệp`);
  return { name: file.name, text: text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n[đã cắt bớt]` : text };
}
