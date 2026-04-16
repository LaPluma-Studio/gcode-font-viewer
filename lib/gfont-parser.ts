import pako from 'pako'

const V5_META_KEY = [1, 9, 8, 9, 0, 8, 2, 6, 1, 9, 9, 2, 0, 8, 2, 8] as const
const CHARSET_NAMES = [
  'zh_cn_2500',
  'en_default',
  'zh_cn_3500',
  'none',
  'zh_cn_6900',
] as const

export type CharsetName = (typeof CHARSET_NAMES)[number]

export interface GlyphPoint {
  x: number
  y: number
  op: number
  kind: 'move' | 'line' | 'unknown'
}

export interface GlyphRecord {
  charCode: number
  char: string
  floats: number[]
  ops: number[]
  points: GlyphPoint[]
}

export interface GfontHeader {
  version: number
  engine: string
  charsetOrdinal: number
  charset: CharsetName | `unknown_${number}`
  fontName: string
  author: string
  description: string
  fontSize: number
  glyphCount: number
  extra1: string
  extra2: string
}

export interface ZipEntry {
  fileName: string
  method: number
  compressedSize: number
  uncompressedSize: number
  localHeaderOffset: number
}

export interface GfontMetadata {
  fileName?: string
  header: GfontHeader
  previewGlyphs: GlyphRecord[]
  zipEntries: ZipEntry[]
  zipStartOffset: number
}

export interface GfontFile extends GfontMetadata {
  glyphs: Map<number, GlyphRecord>
}

class DataViewReader {
  private view: DataView
  private bytes: Uint8Array
  public offset: number

  constructor(buffer: ArrayBuffer | Uint8Array, offset = 0) {
    if (buffer instanceof ArrayBuffer) {
      this.bytes = new Uint8Array(buffer)
      this.view = new DataView(buffer)
    } else {
      this.bytes = buffer
      this.view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
    }
    this.offset = offset
  }

  remaining(): number {
    return this.bytes.length - this.offset
  }

  readU8(): number {
    const value = this.view.getUint8(this.offset)
    this.offset += 1
    return value
  }

  readI32BE(): number {
    const value = this.view.getInt32(this.offset, false)
    this.offset += 4
    return value
  }

  readU16BE(): number {
    const value = this.view.getUint16(this.offset, false)
    this.offset += 2
    return value
  }

  readU16LE(): number {
    const value = this.view.getUint16(this.offset, true)
    this.offset += 2
    return value
  }

  readU32LE(): number {
    const value = this.view.getUint32(this.offset, true)
    this.offset += 4
    return value
  }

  readF32BE(): number {
    const value = this.view.getFloat32(this.offset, false)
    this.offset += 4
    return value
  }

  readBytes(length: number): Uint8Array {
    const value = this.bytes.slice(this.offset, this.offset + length)
    this.offset += length
    return value
  }

  readJavaUtf(): string {
    const length = this.readU16BE()
    return decodeModifiedUtf8(this.readBytes(length))
  }

  getBuffer(): Uint8Array {
    return this.bytes
  }
}

function decodeModifiedUtf8(bytes: Uint8Array): string {
  const codeUnits: number[] = []
  for (let i = 0; i < bytes.length; ) {
    const b0 = bytes[i]!
    if ((b0 & 0x80) === 0) {
      codeUnits.push(b0)
      i += 1
      continue
    }
    if ((b0 & 0xe0) === 0xc0) {
      const b1 = bytes[i + 1]!
      codeUnits.push(((b0 & 0x1f) << 6) | (b1 & 0x3f))
      i += 2
      continue
    }
    if ((b0 & 0xf0) === 0xe0) {
      const b1 = bytes[i + 1]!
      const b2 = bytes[i + 2]!
      codeUnits.push(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f))
      i += 3
      continue
    }
    throw new Error(`Unsupported modified UTF-8 byte 0x${b0.toString(16)}`)
  }
  return String.fromCharCode(...codeUnits)
}

function wordsFromBytes(bytes: number[]): number[] {
  const padded = bytes.slice()
  while (padded.length % 4 !== 0) padded.push(0)
  const out: number[] = []
  for (let i = 0; i < padded.length; i += 4) {
    out.push(
      ((padded[i]! << 24) | (padded[i + 1]! << 16) | (padded[i + 2]! << 8) | padded[i + 3]!) | 0,
    )
  }
  return out
}

function swap32(value: number): number {
  return (
    (((value >>> 24) & 0xff) | ((value >>> 8) & 0xff00) | ((value & 0xff00) << 8) | ((value & 0xff) << 24)) >>> 0
  )
}

function intsToBytes(ints: number[]): Uint8Array {
  return new Uint8Array(ints.map((v) => v & 0xff))
}

function decodeTeaLike(cipherInts: number[], keyInts: number[]): Uint8Array {
  let block = decryptBlock(cipherInts.slice(0, 8), keyInts)
  const padCount = block[0]! & 7
  let plainLength = cipherInts.length - 1 - padCount - 2 - 7
  let prevBlock = new Array<number>(8).fill(0)
  let currentCipherBlock = cipherInts.slice(0, 8)
  let cipherOffset = 8
  let blockOffset = padCount + 1

  for (let i = 1; i <= 2; ) {
    if (blockOffset < 8) {
      blockOffset += 1
      i += 1
    } else {
      prevBlock = currentCipherBlock.slice()
      currentCipherBlock = cipherInts.slice(cipherOffset, cipherOffset + 8)
      for (let j = 0; j < 8; j++) block[j] ^= cipherInts[cipherOffset + j]!
      block = decryptBlock(block, keyInts)
      cipherOffset += 8
      blockOffset = 0
    }
  }

  const out: number[] = []
  while (plainLength > 0) {
    if (blockOffset < 8) {
      out.push((block[blockOffset]! ^ prevBlock[blockOffset]!) & 0xff)
      blockOffset += 1
      plainLength -= 1
    } else {
      prevBlock = currentCipherBlock.slice()
      currentCipherBlock = cipherInts.slice(cipherOffset, cipherOffset + 8)
      for (let j = 0; j < 8; j++) block[j] ^= cipherInts[cipherOffset + j]!
      block = decryptBlock(block, keyInts)
      cipherOffset += 8
      blockOffset = 0
    }
  }

  return intsToBytes(out)
}

function decryptBlock(blockInts: number[], keyInts: number[]): number[] {
  const blockWords = wordsFromBytes(blockInts)
  const keyWords = wordsFromBytes(keyInts)
  let v0 = blockWords[0]! | 0
  let v1 = blockWords[1]! | 0
  let sum = (0x9e3779b9 << 4) >>> 0
  for (let i = 0; i < 16; i++) {
    v1 = (v1 - ((((v0 << 4) + keyWords[2]!) ^ ((v0 + sum) | 0)) ^ ((v0 >>> 5) + keyWords[3]!))) | 0
    v0 = (v0 - ((((v1 << 4) + keyWords[0]!) ^ ((v1 + sum) | 0)) ^ ((v1 >>> 5) + keyWords[1]!))) | 0
    sum = (sum - 0x9e3779b9) >>> 0
  }

  const out = new Uint8Array(8)
  const view = new DataView(out.buffer)
  view.setUint32(0, swap32(v1), false)
  view.setUint32(4, swap32(v0), false)
  return [...out].reverse()
}

function parseGlyph(reader: DataViewReader): GlyphRecord {
  const charCode = reader.readU16BE()
  const floatCount = reader.readI32BE()
  const floats = Array.from({ length: floatCount }, () => reader.readF32BE())
  const opCount = reader.readI32BE()
  const ops = Array.from({ length: opCount }, () => {
    const value = reader.readU8()
    return value > 127 ? value - 256 : value
  })

  const points: GlyphPoint[] = []
  for (let i = 0; i < ops.length; i++) {
    points.push({
      x: floats[i * 2] ?? NaN,
      y: floats[i * 2 + 1] ?? NaN,
      op: ops[i]!,
      kind: ops[i] === 0 ? 'move' : ops[i] === 1 ? 'line' : 'unknown',
    })
  }

  return {
    charCode,
    char: String.fromCharCode(charCode),
    floats,
    ops,
    points,
  }
}

function parseHeader(reader: DataViewReader): GfontHeader {
  const version = reader.readI32BE()
  if (version < 1 || version > 5) {
    throw new Error(`Unsupported .gfont version ${version}`)
  }

  let metaReader = reader
  if (version >= 5) {
    const encryptedLength = reader.readI32BE()
    const encrypted = reader.readBytes(encryptedLength)
    const decrypted = decodeTeaLike([...encrypted], [...V5_META_KEY])
    metaReader = new DataViewReader(decrypted)
  }

  const engine = metaReader.readJavaUtf()
  const charsetOrdinal = metaReader.readI32BE()
  const charset = CHARSET_NAMES[charsetOrdinal] ?? `unknown_${charsetOrdinal}`
  const fontName = metaReader.readJavaUtf()
  const author = metaReader.readJavaUtf()
  const description = metaReader.readJavaUtf()
  const fontSize = metaReader.readI32BE()
  const glyphCount = metaReader.readI32BE()
  const extra1 = version >= 2 ? metaReader.readJavaUtf() : ''
  const extra2 = version >= 4 ? metaReader.readJavaUtf() : ''

  return {
    version,
    engine,
    charsetOrdinal,
    charset,
    fontName,
    author,
    description,
    fontSize,
    glyphCount,
    extra1,
    extra2,
  }
}

function parseZipIndex(zipBytes: Uint8Array): ZipEntry[] {
  const entries: ZipEntry[] = []
  
  // Find EOCD signature
  let eocdOffset = -1
  for (let i = zipBytes.length - 22; i >= 0; i--) {
    if (zipBytes[i] === 0x50 && zipBytes[i + 1] === 0x4b && 
        zipBytes[i + 2] === 0x05 && zipBytes[i + 3] === 0x06) {
      eocdOffset = i
      break
    }
  }
  
  if (eocdOffset < 0) {
    throw new Error('ZIP end of central directory not found')
  }

  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength)
  const centralDirectoryOffset = view.getUint32(eocdOffset + 16, true)
  const totalEntries = view.getUint16(eocdOffset + 10, true)
  const reader = new DataViewReader(zipBytes, centralDirectoryOffset)

  for (let entryIndex = 0; entryIndex < totalEntries; entryIndex++) {
    const signature = reader.readU32LE()
    if (signature !== 0x02014b50) {
      throw new Error(`Unexpected central directory signature 0x${signature.toString(16)}`)
    }

    reader.readU16LE() // version made by
    reader.readU16LE() // version needed
    reader.readU16LE() // flags
    const method = reader.readU16LE()
    reader.readU16LE() // mod time
    reader.readU16LE() // mod date
    reader.readU32LE() // crc32
    const compressedSize = reader.readU32LE()
    const uncompressedSize = reader.readU32LE()
    const fileNameLength = reader.readU16LE()
    const extraLength = reader.readU16LE()
    const commentLength = reader.readU16LE()
    reader.readU16LE() // disk start
    reader.readU16LE() // internal attrs
    reader.readU32LE() // external attrs
    const localHeaderOffset = reader.readU32LE()

    const fileNameBytes = reader.readBytes(fileNameLength)
    const fileName = new TextDecoder().decode(fileNameBytes)
    reader.readBytes(extraLength + commentLength)

    entries.push({
      fileName,
      method,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    })
  }

  return entries
}

export function parseGlyphFromZip(
  zipBytes: Uint8Array,
  entry: ZipEntry
): GlyphRecord {
  const reader = new DataViewReader(zipBytes, entry.localHeaderOffset)
  
  if (reader.readU32LE() !== 0x04034b50) {
    throw new Error(`Local header missing for entry ${entry.fileName}`)
  }
  
  reader.readU16LE() // version needed
  reader.readU16LE() // flags
  reader.readU16LE() // method
  reader.readU16LE() // mod time
  reader.readU16LE() // mod date
  reader.readU32LE() // crc32
  reader.readU32LE() // compressed size
  reader.readU32LE() // uncompressed size
  const localNameLength = reader.readU16LE()
  const localExtraLength = reader.readU16LE()
  reader.readBytes(localNameLength + localExtraLength)
  
  const compressed = reader.readBytes(entry.compressedSize)
  
  let uncompressed: Uint8Array
  if (entry.method === 0) {
    uncompressed = compressed
  } else if (entry.method === 8) {
    uncompressed = pako.inflateRaw(compressed)
  } else {
    throw new Error(`Unsupported ZIP method ${entry.method} for entry ${entry.fileName}`)
  }
  
  if (uncompressed.length !== entry.uncompressedSize) {
    throw new Error(`ZIP size mismatch for entry ${entry.fileName}`)
  }

  return parseGlyph(new DataViewReader(uncompressed))
}

export function parseGfontMetadata(buffer: ArrayBuffer, fileName?: string): GfontMetadata {
  const reader = new DataViewReader(buffer)
  const header = parseHeader(reader)
  const previewCount = reader.readI32BE()
  const previewGlyphs = Array.from({ length: previewCount }, () => parseGlyph(reader))
  
  const zipStartOffset = reader.offset
  const zipBytes = reader.getBuffer().slice(zipStartOffset)
  const zipEntries = parseZipIndex(zipBytes)

  return {
    fileName,
    header,
    previewGlyphs,
    zipEntries,
    zipStartOffset,
  }
}

export function parseGfontFull(buffer: ArrayBuffer, fileName?: string): GfontFile {
  const metadata = parseGfontMetadata(buffer, fileName)
  const glyphs = new Map<number, GlyphRecord>()
  
  // Add preview glyphs first
  for (const glyph of metadata.previewGlyphs) {
    glyphs.set(glyph.charCode, glyph)
  }
  
  // Parse all ZIP entries
  const reader = new DataViewReader(buffer)
  const zipBytes = reader.getBuffer().slice(metadata.zipStartOffset)
  
  for (const entry of metadata.zipEntries) {
    const glyph = parseGlyphFromZip(zipBytes, entry)
    if (!glyphs.has(glyph.charCode)) {
      glyphs.set(glyph.charCode, glyph)
    }
  }

  return {
    ...metadata,
    glyphs,
  }
}

// Build char code to entry index map for on-demand loading
export function buildCharCodeToEntryMap(entries: ZipEntry[]): Map<number, number> {
  const map = new Map<number, number>()
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!
    // File names are typically the char code
    const charCode = parseInt(entry.fileName, 10)
    if (!isNaN(charCode)) {
      map.set(charCode, i)
    }
  }
  return map
}
