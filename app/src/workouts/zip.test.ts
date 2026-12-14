// The ZIP of the CSV export (REQ-015, ADR-022).
import { describe, expect, it } from 'vitest'
import { crc32, zip } from './zip'

/** Reads back a stored-only ZIP through its central directory. */
function unzip(bytes: Uint8Array): Map<string, string> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const end = bytes.length - 22
  expect(v.getUint32(end, true)).toBe(0x06054b50)
  const count = v.getUint16(end + 10, true)
  let at = v.getUint32(end + 16, true)
  const out = new Map<string, string>()
  const dec = new TextDecoder('utf-8', { ignoreBOM: true })
  for (let i = 0; i < count; i++) {
    expect(v.getUint32(at, true)).toBe(0x02014b50)
    const crc = v.getUint32(at + 16, true)
    const size = v.getUint32(at + 20, true)
    const nameLen = v.getUint16(at + 28, true)
    const local = v.getUint32(at + 42, true)
    const name = dec.decode(bytes.subarray(at + 46, at + 46 + nameLen))
    expect(v.getUint32(local, true)).toBe(0x04034b50)
    const data = bytes.subarray(local + 30 + v.getUint16(local + 26, true), local + 30 + v.getUint16(local + 26, true) + size)
    expect(crc32(data)).toBe(crc)
    out.set(name, dec.decode(data))
    at += 46 + nameLen
  }
  return out
}

describe('zip', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })

  it('stores files that read back unchanged, Hebrew included', () => {
    const enc = new TextEncoder()
    const files = [
      { name: 'workouts.csv', bytes: enc.encode('\uFEFFתאריך,מרחק\r\n2019-10-15,1580\r\n') },
      { name: 'sets.csv', bytes: enc.encode('a,b\r\n') },
      { name: 'empty.csv', bytes: new Uint8Array(0) },
    ]
    const back = unzip(zip(files, new Date(2026, 11, 14, 10, 30)))
    expect([...back.keys()]).toEqual(['workouts.csv', 'sets.csv', 'empty.csv'])
    expect(back.get('workouts.csv')).toBe('\uFEFFתאריך,מרחק\r\n2019-10-15,1580\r\n')
    expect(back.get('empty.csv')).toBe('')
  })
})
