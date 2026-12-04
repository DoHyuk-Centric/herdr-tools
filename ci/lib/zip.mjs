// A zip archive written with nothing but Node: enough of the format for a
// folder of small files, and the same bytes every time for the same files
// (entries in the order given, one fixed date, no extra fields), so anyone
// can rebuild a release and compare it with the published one.

import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";

// 1980-01-01 00:00, the earliest date the format can hold.
const DOS_TIME = 0;
const DOS_DATE = (0 << 9) | (1 << 5) | 1;
const UTF8_NAMES = 0x0800;
const DEFLATE = 8;

// ==================== Write: entries, then the directory of them ====================

function localHeader(name, crc, packedSize, size) {
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(UTF8_NAMES, 6);
  header.writeUInt16LE(DEFLATE, 8);
  header.writeUInt16LE(DOS_TIME, 10);
  header.writeUInt16LE(DOS_DATE, 12);
  header.writeUInt32LE(crc, 14);
  header.writeUInt32LE(packedSize, 18);
  header.writeUInt32LE(size, 22);
  header.writeUInt16LE(name.length, 26);
  return Buffer.concat([header, name]);
}

function directoryEntry(name, crc, packedSize, size, offset) {
  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50, 0);
  entry.writeUInt16LE(20, 4);
  entry.writeUInt16LE(20, 6);
  entry.writeUInt16LE(UTF8_NAMES, 8);
  entry.writeUInt16LE(DEFLATE, 10);
  entry.writeUInt16LE(DOS_TIME, 12);
  entry.writeUInt16LE(DOS_DATE, 14);
  entry.writeUInt32LE(crc, 16);
  entry.writeUInt32LE(packedSize, 20);
  entry.writeUInt32LE(size, 24);
  entry.writeUInt16LE(name.length, 28);
  entry.writeUInt32LE(offset, 42);
  return Buffer.concat([entry, name]);
}

function endOfDirectory(count, size, offset) {
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(count, 8);
  end.writeUInt16LE(count, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);
  return end;
}

// entries: [{ name: "folder/file.txt", bytes: Buffer }], names with forward slashes.
export function writeZip(entries) {
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const { name, bytes } of entries) {
    if (name.startsWith("/") || name.split("/").includes("..") || name.includes("\\")) throw new Error(`not a path for an archive: ${name}`);
    const encodedName = Buffer.from(name, "utf8");
    const packed = deflateRawSync(bytes, { level: 9 });
    const crc = crc32(bytes);
    const header = localHeader(encodedName, crc, packed.length, bytes.length);
    parts.push(header, packed);
    directory.push(directoryEntry(encodedName, crc, packed.length, bytes.length, offset));
    offset += header.length + packed.length;
  }
  const directoryBytes = Buffer.concat(directory);
  return Buffer.concat([...parts, directoryBytes, endOfDirectory(entries.length, directoryBytes.length, offset)]);
}

// ==================== Read: what an archive written here holds ====================

// The entries of an archive made by writeZip, to check one after writing it.
export function readZip(archive) {
  const end = archive.length - 22;
  if (archive.readUInt32LE(end) !== 0x06054b50) throw new Error("not an archive written by writeZip");
  const count = archive.readUInt16LE(end + 10);
  let at = archive.readUInt32LE(end + 16);
  const entries = [];
  for (let i = 0; i < count; i++) {
    const nameLength = archive.readUInt16LE(at + 28);
    const packedSize = archive.readUInt32LE(at + 20);
    const offset = archive.readUInt32LE(at + 42);
    const name = archive.subarray(at + 46, at + 46 + nameLength).toString("utf8");
    const dataStart = offset + 30 + archive.readUInt16LE(offset + 26) + archive.readUInt16LE(offset + 28);
    const bytes = inflateRawSync(archive.subarray(dataStart, dataStart + packedSize));
    if (crc32(bytes) !== archive.readUInt32LE(at + 16)) throw new Error(`${name} is damaged`);
    entries.push({ name, bytes });
    at += 46 + nameLength;
  }
  return entries;
}
