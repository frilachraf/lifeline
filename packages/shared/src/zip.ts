// The small part of the ZIP format that a backup needs. Photographs and videos
// are already compressed, so everything is stored as it is.

const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END_RECORD = 0x06054b50;
const UTF8_NAMES = 0x0800;
const LIMIT = 0xffffffff;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let value = byte;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value;
});

function crc32(data: Uint8Array): number {
  let crc = -1;
  for (const byte of data) crc = (crc >>> 8) ^ (CRC_TABLE[(crc ^ byte) & 0xff] as number);
  return (crc ^ -1) >>> 0;
}

type Sink = (chunk: Uint8Array) => Promise<void> | void;

/** Writes one file after another, so that a large archive never has to fit in memory. */
export class ZipWriter {
  private offset = 0;
  private readonly entries: { name: Uint8Array; crc: number; size: number; offset: number }[] = [];

  constructor(private readonly sink: Sink) {}

  async add(name: string, data: Uint8Array) {
    const entry = {
      name: new TextEncoder().encode(name),
      crc: crc32(data),
      size: data.length,
      offset: this.offset,
    };
    this.entries.push(entry);
    const header = new DataView(new ArrayBuffer(30 + entry.name.length));
    header.setUint32(0, LOCAL_HEADER, true);
    writeCommon(header, 4, entry);
    new Uint8Array(header.buffer).set(entry.name, 30);
    await this.write(new Uint8Array(header.buffer));
    await this.write(data);
  }

  async finish() {
    const start = this.offset;
    for (const entry of this.entries) {
      const header = new DataView(new ArrayBuffer(46 + entry.name.length));
      header.setUint32(0, CENTRAL_HEADER, true);
      header.setUint16(4, 20, true);
      writeCommon(header, 6, entry);
      header.setUint32(42, entry.offset, true);
      new Uint8Array(header.buffer).set(entry.name, 46);
      await this.write(new Uint8Array(header.buffer));
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, END_RECORD, true);
    end.setUint16(8, this.entries.length, true);
    end.setUint16(10, this.entries.length, true);
    end.setUint32(12, this.offset - start, true);
    end.setUint32(16, start, true);
    await this.write(new Uint8Array(end.buffer));
  }

  private async write(chunk: Uint8Array) {
    this.offset += chunk.length;
    if (this.offset > LIMIT || this.entries.length > 0xffff) {
      throw new Error("This archive is too large for one backup file.");
    }
    await this.sink(chunk);
  }
}

/** The fields that both headers of a file have, in the same order. */
function writeCommon(
  view: DataView,
  at: number,
  entry: { name: Uint8Array; crc: number; size: number },
) {
  view.setUint16(at, 20, true);
  view.setUint16(at + 2, UTF8_NAMES, true);
  view.setUint16(at + 8, 0x21, true); // 1 January 1980, the earliest date there is.
  view.setUint32(at + 10, entry.crc, true);
  view.setUint32(at + 14, entry.size, true);
  view.setUint32(at + 18, entry.size, true);
  view.setUint16(at + 22, entry.name.length, true);
}

/** A file that can be read in parts. */
export interface ByteSource {
  size: number;
  read(start: number, end: number): Promise<Uint8Array>;
}

export class ZipError extends Error {
  constructor() {
    super("This file is damaged, or it isn’t a Lifeline backup.");
  }
}

const viewOf = (data: Uint8Array) => new DataView(data.buffer, data.byteOffset, data.length);

/** Lists the files, each with a way to read it. */
export async function readZip(
  source: ByteSource,
): Promise<Map<string, { size: number; read: () => Promise<Uint8Array> }>> {
  // The end record is last, but a comment of up to 64 KB may follow it.
  const tailStart = Math.max(0, source.size - 65_557);
  const tail = await source.read(tailStart, source.size);
  const view = viewOf(tail);
  let end = tail.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== END_RECORD) end--;
  if (end < 0) throw new ZipError();

  const start = view.getUint32(end + 16, true);
  const length = view.getUint32(end + 12, true);
  if (start + length > source.size) throw new ZipError();
  const directory = await source.read(start, start + length);
  const files = new Map<string, { size: number; read: () => Promise<Uint8Array> }>();
  const headers = viewOf(directory);
  for (let at = 0; at + 46 <= directory.length; ) {
    if (headers.getUint32(at, true) !== CENTRAL_HEADER) throw new ZipError();
    const method = headers.getUint16(at + 10, true);
    const crc = headers.getUint32(at + 16, true);
    const size = headers.getUint32(at + 24, true);
    const nameLength = headers.getUint16(at + 28, true);
    const extra = headers.getUint16(at + 30, true) + headers.getUint16(at + 32, true);
    const offset = headers.getUint32(at + 42, true);
    const name = new TextDecoder().decode(directory.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extra;
    files.set(name, {
      size,
      async read() {
        if (method !== 0) throw new ZipError();
        const header = viewOf(await source.read(offset, offset + 30));
        const data = offset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
        if (data + size > source.size) throw new ZipError();
        const content = await source.read(data, data + size);
        if (crc32(content) !== crc) throw new ZipError();
        return content;
      },
    });
  }
  return files;
}
