// The link to the watch over Web Bluetooth (ADR-028, ADR-029): choose the watch, connect,
// and ask one read request at a time. Requests and replies: src/decoder/ble.ts.

import { NOTIFY, readReply, request, SERVICE, WRITE } from '../decoder/ble'

/** The few Web Bluetooth types used here (not in TypeScript's DOM library). */
interface Characteristic extends EventTarget {
  value?: DataView
  properties: { write?: boolean; writeWithoutResponse?: boolean }
  startNotifications(): Promise<unknown>
  stopNotifications(): Promise<unknown>
  writeValueWithResponse(v: Uint8Array): Promise<void>
  writeValueWithoutResponse(v: Uint8Array): Promise<void>
  readValue(): Promise<DataView>
}
interface Service {
  getCharacteristic(n: number): Promise<Characteristic>
}
interface Server {
  getPrimaryService(n: number): Promise<Service>
}
interface Device extends EventTarget {
  id: string
  name?: string
  gatt?: { connected: boolean; connect(): Promise<Server>; disconnect(): void }
}
interface Bluetooth {
  requestDevice(o: object): Promise<Device>
}

const DEVICE_INFO = 0x180a
const SYSTEM_ID = 0x2a23
/** A reply normally comes within a quarter of a second (the probe, TASK-044). */
const REPLY_MS = 5000

export class BleUnavailable extends Error {}
/** The chooser was closed without a watch. */
export class BleCancelled extends Error {}
/** The watch stopped answering or the link dropped. */
export class BleLost extends Error {}

const bluetooth = () => (navigator as Navigator & { bluetooth?: Bluetooth }).bluetooth

export const hasBluetooth = () => typeof navigator !== 'undefined' && !!bluetooth()

export interface WatchLink {
  /** The watch's Bluetooth System ID in hex (or the browser's id for it): who it is. */
  bleId: string
  /** Sends one read request and returns the reply's data. Throws BleLost or BleError. */
  ask(code: number, index?: number): Promise<Uint8Array>
  close(): void
}

const hex = (dv: DataView) => Array.from(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength), (b) => b.toString(16).padStart(2, '0')).join('')

/** Opens the browser's chooser, then connects to the chosen watch. */
export async function connectWatch(): Promise<WatchLink> {
  const bt = bluetooth()
  if (!bt) throw new BleUnavailable()
  let device: Device
  try {
    device = await bt.requestDevice({
      filters: [{ namePrefix: 'FINIS' }, { services: [SERVICE] }],
      optionalServices: [SERVICE, DEVICE_INFO],
    })
  } catch (e) {
    throw new BleCancelled((e as Error).message)
  }
  if (!device.gatt) throw new BleLost('no GATT')
  let server: Server
  try {
    server = await device.gatt.connect()
  } catch (e) {
    throw new BleLost((e as Error).message)
  }
  let bleId = `web-${device.id.replace(/[^A-Za-z0-9]/g, '').slice(0, 24)}`
  try {
    const id = await (await (await server.getPrimaryService(DEVICE_INFO)).getCharacteristic(SYSTEM_ID)).readValue()
    if (id.byteLength) bleId = hex(id)
  } catch {
    // No System ID: the browser's own id for the watch stays.
  }
  const service = await server.getPrimaryService(SERVICE)
  const notify = await service.getCharacteristic(NOTIFY)
  const write = await service.getCharacteristic(WRITE)

  let waiting: { code: number; resolve: (b: Uint8Array) => void } | null = null
  let lost = false
  notify.addEventListener('characteristicvaluechanged', () => {
    const v = notify.value
    if (!v || !waiting) return
    const bytes = new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength))
    if (bytes[0] === 0xaa && bytes[2] === waiting.code) waiting.resolve(bytes)
  })
  device.addEventListener('gattserverdisconnected', () => {
    lost = true
  })

  async function once(code: number, index?: number): Promise<Uint8Array | null> {
    // As the old app did before every request: notifications off and on again.
    await notify.stopNotifications().catch(() => {})
    await notify.startNotifications()
    const got = new Promise<Uint8Array | null>((resolve) => {
      const timer = setTimeout(() => resolve(null), REPLY_MS)
      waiting = {
        code,
        resolve: (b) => {
          clearTimeout(timer)
          resolve(b)
        },
      }
    })
    const data = request(code, index)
    if (write.properties.write) await write.writeValueWithResponse(data)
    else await write.writeValueWithoutResponse(data)
    const bytes = await got
    waiting = null
    return bytes
  }

  return {
    bleId,
    async ask(code, index) {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (lost) throw new BleLost('disconnected')
        let bytes: Uint8Array | null
        try {
          bytes = await once(code, index)
        } catch (e) {
          throw new BleLost((e as Error).message)
        }
        if (bytes) return readReply(bytes, code)
      }
      throw new BleLost(`no reply to ${code.toString(16)}`)
    },
    close() {
      try {
        if (device.gatt?.connected) device.gatt.disconnect()
      } catch {
        // already gone
      }
    },
  }
}
