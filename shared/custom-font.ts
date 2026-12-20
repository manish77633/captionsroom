export const MAX_CUSTOM_FONT_BYTES = 5 * 1024 * 1024;

export type ParsedCustomFont = {
  family: string;
  ext: 'ttf' | 'otf';
  assScale: number;
};

const BUILT_IN_FALLBACK_SCALE = 2384 / 2048;

export function sanitizeFontFamily(raw: string): string {
  const cleaned = raw
    .replace(/\.(ttf|otf)$/i, '')
    .replace(/[^A-Za-z0-9 _-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 56);
  return cleaned || 'Custom Brand Font';
}

function readTag(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3),
  );
}

function readUtf16Be(view: DataView, start: number, length: number): string {
  let out = '';
  for (let i = 0; i + 1 < length; i += 2) {
    out += String.fromCharCode(view.getUint16(start + i, false));
  }
  return out;
}

function readMacRoman(view: DataView, start: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    const code = view.getUint8(start + i);
    if (code >= 32 && code <= 126) out += String.fromCharCode(code);
  }
  return out;
}

/** Validates a TTF/OTF buffer and extracts family name + Windows ascender/descender ASS scale. */
export function parseCustomFont(bytes: Uint8Array, fallbackName: string): ParsedCustomFont {
  if (bytes.byteLength < 12 || bytes.byteLength > MAX_CUSTOM_FONT_BYTES) {
    throw new Error('Upload a valid .ttf or .otf font under 5 MiB.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sfnt = view.getUint32(0, false);
  const isTtf = sfnt === 0x00010000 || sfnt === 0x74727565; // 1.0 or 'true'
  const isOtf = sfnt === 0x4f54544f; // 'OTTO'
  if (!isTtf && !isOtf) {
    throw new Error('Unsupported font format. Choose a .ttf or .otf file.');
  }

  const numTables = view.getUint16(4, false);
  if (bytes.byteLength < 12 + numTables * 16) {
    throw new Error('Font table directory is truncated.');
  }

  const tables = new Map<string, { offset: number; length: number }>();
  for (let i = 0; i < numTables; i++) {
    const base = 12 + i * 16;
    const tag = readTag(view, base);
    const offset = view.getUint32(base + 8, false);
    const length = view.getUint32(base + 12, false);
    if (offset + length <= bytes.byteLength) {
      tables.set(tag, { offset, length });
    }
  }

  let unitsPerEm = 0;
  const head = tables.get('head');
  if (head && head.length >= 20) {
    unitsPerEm = view.getUint16(head.offset + 18, false);
  }

  let winAscent = 0;
  let winDescent = 0;
  const os2 = tables.get('OS/2');
  if (os2 && os2.length >= 78) {
    winAscent = view.getUint16(os2.offset + 74, false);
    winDescent = view.getUint16(os2.offset + 76, false);
  }
  if (!(winAscent + winDescent)) {
    const hhea = tables.get('hhea');
    if (hhea && hhea.length >= 8) {
      const asc = view.getInt16(hhea.offset + 4, false);
      const desc = Math.abs(view.getInt16(hhea.offset + 6, false));
      winAscent = asc;
      winDescent = desc;
    }
  }

  const rawScale = unitsPerEm > 0 && winAscent + winDescent > 0
    ? (winAscent + winDescent) / unitsPerEm
    : BUILT_IN_FALLBACK_SCALE;
  const assScale = Number(Math.max(0.6, Math.min(2.8, rawScale)).toFixed(4));

  let family = '';
  const nameTable = tables.get('name');
  if (nameTable && nameTable.length >= 6) {
    const count = view.getUint16(nameTable.offset + 2, false);
    const storageOffset = nameTable.offset + view.getUint16(nameTable.offset + 4, false);
    let preferred = '';
    let fallback = '';
    for (let i = 0; i < count; i++) {
      const rec = nameTable.offset + 6 + i * 12;
      if (rec + 12 > nameTable.offset + nameTable.length) break;
      const platformId = view.getUint16(rec, false);
      const nameId = view.getUint16(rec + 6, false);
      const length = view.getUint16(rec + 8, false);
      const strStart = storageOffset + view.getUint16(rec + 10, false);
      if (strStart + length > bytes.byteLength) continue;
      if (nameId !== 1 && nameId !== 16) continue;
      const decoded = platformId === 3 || platformId === 0
        ? readUtf16Be(view, strStart, length)
        : platformId === 1
          ? readMacRoman(view, strStart, length)
          : '';
      const candidate = sanitizeFontFamily(decoded);
      if (!candidate) continue;
      if (nameId === 16 && platformId === 3) { preferred = candidate; break; }
      if (nameId === 1 && platformId === 3 && !preferred) preferred = candidate;
      if (!fallback) fallback = candidate;
    }
    family = preferred || fallback;
  }

  return {
    family: sanitizeFontFamily(family || fallbackName),
    ext: isOtf ? 'otf' : 'ttf',
    assScale,
  };
}
