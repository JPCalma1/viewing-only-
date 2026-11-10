/**
 * Leftover catalog zip members — stored and deflate only.
 * Encrypted, nested, and unread archives stay unread. Never invents cells.
 */

import { inflateMemberBytes, listZipLocals } from "./ingest_xlsx_peek.js";

const MAX_ZIP_MEMBERS = 32;
const MAX_CATALOG_FILES = 8;
const MAX_MEMBER_BYTES = 4 * 1024 * 1024;
const TABLE_EXT = /\.(csv|xlsx|xls|xlsm)$/i;
const XLSX_EXT = /\.(xlsx|xlsm)$/i;

function basename(name) {
  const parts = String(name || "").replace(/\\/g, "/").split("/");
  return String(parts[parts.length - 1] || "").trim();
}

function skipMember(name) {
  const raw = String(name || "").replace(/\\/g, "/").replace(/^\/+/, "");
  const lower = raw.toLowerCase();
  if (!raw || raw.endsWith("/")) return true;
  if (raw.split("/").includes("..")) return true;
  if (lower.startsWith("__macosx/")) return true;
  const base = basename(raw);
  return !base || base.startsWith(".");
}

export async function readZipCatalogMembersFromBytes(blob) {
  const data = blob instanceof Uint8Array ? blob : new Uint8Array(blob || []);
  if (data.length < 4 || data[0] !== 0x50 || data[1] !== 0x4b) return [];
  const locals = listZipLocals(data);
  if (locals.some((m) => m.encrypted)) return [];
  const kept = [];
  for (const member of locals) {
    if (skipMember(member.name)) continue;
    kept.push(member);
    if (kept.length > MAX_ZIP_MEMBERS) return [];
  }
  const out = [];
  for (const member of kept) {
    const base = basename(member.name);
    const raw = await inflateMemberBytes(member);
    if (!raw.length || raw.length > MAX_MEMBER_BYTES) continue;
    if (raw[0] === 0x50 && raw[1] === 0x4b && !XLSX_EXT.test(base)) continue;
    if (!TABLE_EXT.test(base)) continue;
    out.push({ name: base, bytes: raw });
    if (out.length >= MAX_CATALOG_FILES) break;
  }
  return out;
}

function readFileBytes(file) {
  if (typeof file?.arrayBuffer === "function") {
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

export async function readZipCatalogMembersFromFile(file) {
  if (!file) return [];
  try {
    return await readZipCatalogMembersFromBytes(await readFileBytes(file));
  } catch {
    return [];
  }
}
