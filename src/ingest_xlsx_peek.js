/**
 * First-sheet OOXML headers from a local workbook.
 * Stored and deflate members only. Encrypted or data-descriptor zips stay unread.
 * Never invents cells.
 */

const LOCAL_SIG = 0x04034b50;
const CENTRAL_SIG = 0x02014b50;

function u16(buf, i) {
  return buf[i] | (buf[i + 1] << 8);
}

function u32(buf, i) {
  return (buf[i] | (buf[i + 1] << 8) | (buf[i + 2] << 16) | (buf[i + 3] << 24)) >>> 0;
}

function decodeXml(text) {
  return String(text || "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

export function listZipLocals(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const out = [];
  let i = 0;
  while (i + 30 <= u8.length) {
    const sig = u32(u8, i);
    if (sig === CENTRAL_SIG) break;
    if (sig !== LOCAL_SIG) {
      i += 1;
      continue;
    }
    const flags = u16(u8, i + 6);
    const method = u16(u8, i + 8);
    const comp = u32(u8, i + 18);
    const nameLen = u16(u8, i + 26);
    const extra = u16(u8, i + 28);
    const nameStart = i + 30;
    const nameEnd = nameStart + nameLen;
    const dataStart = nameEnd + extra;
    if (dataStart + comp > u8.length) break;
    const name = new TextDecoder().decode(u8.subarray(nameStart, nameEnd));
    out.push({
      name,
      method,
      encrypted: Boolean(flags & 0x1),
      descriptor: Boolean(flags & 0x8),
      data: u8.subarray(dataStart, dataStart + comp),
    });
    i = dataStart + comp;
  }
  return out;
}

export async function inflateMemberBytes(member) {
  if (!member || member.encrypted || member.descriptor) return new Uint8Array();
  if (member.method === 0) return member.data;
  if (member.method !== 8 || typeof DecompressionStream === "undefined") return new Uint8Array();
  try {
    const stream = new Blob([member.data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return new Uint8Array();
  }
}

async function inflateMember(member) {
  const raw = await inflateMemberBytes(member);
  return raw.length ? new TextDecoder().decode(raw) : "";
}

function sharedStrings(xml) {
  const out = [];
  const re = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m = re.exec(xml);
  while (m) {
    const texts = [...m[1].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((x) => decodeXml(x[1]));
    out.push(texts.join(""));
    m = re.exec(xml);
  }
  return out;
}

function firstRowHeaders(xml, sst) {
  const row = /<row\b[^>]*>([\s\S]*?)<\/row>/.exec(xml);
  if (!row) return [];
  const headers = [];
  const cells = row[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g);
  for (const cell of cells) {
    const kind = /(?:^|\s)t="([^"]+)"/.exec(cell[1])?.[1] || "";
    if (kind === "inlineStr") {
      const t = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/.exec(cell[2]);
      headers.push(t ? decodeXml(t[1]) : "");
      continue;
    }
    const v = /<v>([\s\S]*?)<\/v>/.exec(cell[2]);
    if (kind === "s") {
      const idx = v ? Number(v[1]) : -1;
      headers.push(idx >= 0 && sst[idx] != null ? String(sst[idx]) : "");
      continue;
    }
    headers.push(v ? decodeXml(v[1]) : "");
  }
  return headers.filter((h) => String(h || "").trim());
}

export async function peekXlsxHeadersFromBytes(blob) {
  const data = blob instanceof Uint8Array ? blob : new Uint8Array(blob || []);
  if (data.length < 4 || data[0] !== 0x50 || data[1] !== 0x4b) return [];
  try {
    const members = listZipLocals(data);
    const sheets = members
      .filter((m) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(m.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (!sheets.length) return [];
    const sstMember = members.find((m) => m.name.toLowerCase() === "xl/sharedstrings.xml");
    const sst = sstMember ? sharedStrings(await inflateMember(sstMember)) : [];
    return firstRowHeaders(await inflateMember(sheets[0]), sst);
  } catch {
    return [];
  }
}

function readFileBytes(file) {
  if (typeof file.arrayBuffer === "function") {
    return file.arrayBuffer().then((buf) => {
      if (buf && buf.byteLength) return new Uint8Array(buf);
      return readViaFileReader(file);
    }).catch(() => readViaFileReader(file));
  }
  return readViaFileReader(file);
}

function readViaFileReader(file) {
  return new Promise((resolve, reject) => {
    const Reader = globalThis.FileReader;
    if (!Reader) {
      resolve(new Uint8Array());
      return;
    }
    const reader = new Reader();
    reader.onload = () => resolve(new Uint8Array(reader.result || []));
    reader.onerror = () => reject(reader.error || new Error("read"));
    reader.readAsArrayBuffer(file);
  });
}

export async function peekXlsxHeadersFromFile(file) {
  if (!file) return [];
  try {
    return await peekXlsxHeadersFromBytes(await readFileBytes(file));
  } catch {
    return [];
  }
}
