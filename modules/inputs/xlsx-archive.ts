import { ExcelImportError } from "./excel-contract";

// Bound the inflated XML as well as the user-visible upload limit. ZIP headers
// are not sufficient by themselves, so deflated entries are streamed to check
// their real lengths before SheetJS parses the workbook.
const MAX_EXPANDED_BYTES = 32 * 1024 * 1024;
const decoder = new TextDecoder();

function format(): never {
  throw new ExcelImportError("format");
}

function inspectContentTypes(xml: string, names: Iterable<string>) {
  const overrides = new Map<string, string>();
  const defaults = new Map<string, string>();
  const attribute = (element: string, key: string) =>
    element
      .match(new RegExp(`\\b${key}\\s*=\\s*(["'])([^"']*)\\1`, "iu"))?.[2]
      .toLowerCase();
  for (const [tag, kind] of xml.matchAll(
    /<(?:[\w.-]+:)?(Override|Default)\b[^>]*>/giu,
  )) {
    const type = attribute(tag, "ContentType");
    if (!type) continue;
    if (kind.toLowerCase() === "override") {
      const part = attribute(tag, "PartName");
      if (part?.startsWith("/")) overrides.set(part.slice(1), type);
    } else {
      const extension = attribute(tag, "Extension");
      if (extension) defaults.set(extension, type);
    }
  }
  const macro = /macroenabled|vbaproject|vbadata|macrosheet/u;
  // Some writers declare a default for unused .bin parts in normal .xlsx files.
  // Reject a macro type when it actually applies to a packaged part.
  for (const name of names) {
    const type =
      overrides.get(name) ?? defaults.get(name.split(".").at(-1) ?? "");
    if (type && macro.test(type)) throw new ExcelImportError("macros");
  }
  if (
    (overrides.get("xl/workbook.xml") ?? defaults.get("xml")) !==
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"
  )
    format();
}

export async function inspectXlsxArchive(bytes: ArrayBuffer) {
  const data = new DataView(bytes);
  const u16 = (offset: number) => data.getUint16(offset, true);
  const u32 = (offset: number) => data.getUint32(offset, true);
  const slice = (offset: number, size: number) =>
    new Uint8Array(bytes, offset, size);
  function checkExtras(offset: number, length: number) {
    const limit = offset + length;
    for (let at = offset; at < limit;) {
      // No ZIP64 sizes may override the validated 32-bit sizes.
      if (at + 4 > limit || u16(at) === 1) format();
      at += 4 + u16(at + 2);
      if (at > limit) format();
    }
  }
  let end = bytes.byteLength - 22;
  const minimum = Math.max(0, end - 65_535);
  while (end >= minimum && u32(end) !== 0x06054b50) end--;
  if (end < minimum || end + 22 + u16(end + 20) !== bytes.byteLength) format();
  for (let at = end + 1; at <= bytes.byteLength - 4; at++) {
    if (u32(at) === 0x06054b50) format();
  }

  const count = u16(end + 10);
  const directory = u32(end + 16);
  if (
    u16(end + 4) ||
    u16(end + 6) ||
    u16(end + 8) !== count ||
    directory + u32(end + 12) !== end ||
    count === 0
  )
    format();
  const entries = new Map<
    string,
    {
      offset: number;
      start: number;
      packed: number;
      size: number;
      method: number;
    }
  >();
  let expanded = 0;
  let cursor = directory;
  for (let index = 0; index < count; index++) {
    if (cursor + 46 > end || u32(cursor) !== 0x02014b50) format();
    const flags = u16(cursor + 8);
    const method = u16(cursor + 10);
    const packed = u32(cursor + 20);
    const size = u32(cursor + 24);
    const nameLength = u16(cursor + 28);
    const offset = u32(cursor + 42);
    const next = cursor + 46 + nameLength + u16(cursor + 30) + u16(cursor + 32);
    if (
      !nameLength ||
      next > end ||
      flags & 0x2041 ||
      (method !== 0 && method !== 8) ||
      u16(cursor + 34)
    )
      format();
    checkExtras(cursor + 46 + nameLength, u16(cursor + 30));
    const originalName = decoder.decode(slice(cursor + 46, nameLength));
    const name = originalName.toLowerCase();
    if (/(?:vbaproject|vbadata|macrosheet)/u.test(name))
      throw new ExcelImportError("macros");
    if (
      entries.has(name) ||
      name.startsWith("/") ||
      /(?:\\|(?:^|\/)\.\.(?:\/|$))/u.test(name)
    )
      format();
    if (
      offset + 30 > directory ||
      u32(offset) !== 0x04034b50 ||
      u16(offset + 6) !== flags ||
      u16(offset + 8) !== method
    )
      format();
    const localNameLength = u16(offset + 26);
    const start = offset + 30 + localNameLength + u16(offset + 28);
    if (
      localNameLength !== nameLength ||
      start + packed > directory ||
      decoder.decode(slice(offset + 30, localNameLength)) !== originalName
    )
      format();
    checkExtras(offset + 30 + localNameLength, u16(offset + 28));
    if (
      !(flags & 8) &&
      (u32(offset + 18) !== packed || u32(offset + 22) !== size)
    )
      format();
    if (
      flags & 8 &&
      ((u32(offset + 18) !== 0 && u32(offset + 18) !== packed) ||
        (u32(offset + 22) !== 0 && u32(offset + 22) !== size))
    )
      format();
    if (
      (method === 0 && packed !== size) ||
      size > MAX_EXPANDED_BYTES ||
      (expanded += size) > MAX_EXPANDED_BYTES
    )
      format();
    entries.set(name, { offset, start, packed, size, method });
    cursor = next;
  }
  if (
    cursor !== end ||
    !entries.has("[content_types].xml") ||
    !entries.has("xl/workbook.xml")
  )
    format();

  let consumed = 0;
  const ordered = Array.from(entries).sort(
    ([, a], [, b]) => a.offset - b.offset,
  );
  for (const [name, entry] of ordered) {
    if (entry.offset < consumed) format();
    consumed = entry.start + entry.packed;
    const typeFile = name === "[content_types].xml";
    const payload = slice(entry.start, entry.packed);
    let contentTypes = "";
    if (entry.method === 0) {
      if (typeFile) contentTypes = decoder.decode(payload);
    } else {
      const stream = new Blob([payload])
        .stream()
        .pipeThrough(new DecompressionStream("deflate-raw"));
      const reader = stream.getReader();
      const xml = typeFile ? new TextDecoder() : null;
      let length = 0;
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        length += chunk.value.byteLength;
        if (length > entry.size) {
          await reader.cancel();
          format();
        }
        if (xml) contentTypes += xml.decode(chunk.value, { stream: true });
      }
      if (length !== entry.size) format();
      if (xml) contentTypes += xml.decode();
    }
    if (typeFile) inspectContentTypes(contentTypes, entries.keys());
  }
}
