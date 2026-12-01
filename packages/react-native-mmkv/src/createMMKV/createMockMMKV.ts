import type { MMKV } from '../specs/MMKV.nitro'
import type { Configuration } from '../specs/MMKVFactory.nitro'

interface WrappedValue {
  v: unknown
  g: number
}

function isWrappedValue(obj: unknown): obj is WrappedValue {
  return (
    obj != null &&
    typeof obj === 'object' &&
    'v' in obj &&
    'g' in obj &&
    typeof (obj as WrappedValue).g === 'number'
  )
}

/**
 * Mock MMKV instance when used in a Jest/Test environment.
 */
export function createMockMMKV(
  config: Configuration = { id: 'mmkv.default' }
): MMKV {
  const storage = new Map<string, string>()
  const listeners = new Set<(key: string) => void>()
  let generation = 0

  const getGeneration = (): number => generation

  const bumpGeneration = (): number => {
    generation = generation + 1
    return generation
  }

  const isGenerationStale = (gen: number): boolean => {
    return gen < getGeneration()
  }

  const unwrapValue = (raw: string | null | undefined): string | undefined => {
    if (raw == null) return undefined
    try {
      const parsed = JSON.parse(raw)
      if (isWrappedValue(parsed)) {
        if (isGenerationStale(parsed.g)) return undefined
        return String(parsed.v)
      }
      return raw
    } catch {
      return raw
    }
  }

  const notifyListeners = (key: string) => {
    listeners.forEach((listener) => {
      listener(key)
    })
  }

  return {
    id: config.id,
    get length(): number {
      let count = 0
      for (const raw of storage.values()) {
        if (unwrapValue(raw) != null) count++
      }
      return count
    },
    get size(): number {
      return this.byteSize
    },
    get byteSize(): number {
      // estimate - assumes UTF8
      return JSON.stringify(Array.from(storage.entries())).length
    },
    isReadOnly: false,
    isEncrypted: false,
    clearAll: () => {
      bumpGeneration()
      const keysBefore = Array.from(storage.keys())
      for (const key of keysBefore) {
        storage.delete(key)
        notifyListeners(key)
      }
    },
    remove: (key) => {
      const deleted = storage.delete(key)
      if (deleted) {
        notifyListeners(key)
      }
      return deleted
    },
    set: (key, value) => {
      if (key === '') throw new Error('Cannot set a value for an empty key!')
      const gen = getGeneration()
      const rawValue = String(value)
      const wrapped = JSON.stringify({ v: rawValue, g: gen })
      storage.set(key, wrapped)
      notifyListeners(key)
    },
    getString: (key) => {
      return unwrapValue(storage.get(key))
    },
    getNumber: (key) => {
      const unwrapped = unwrapValue(storage.get(key))
      if (unwrapped == null) return undefined
      return Number(unwrapped)
    },
    getBoolean: (key) => {
      const unwrapped = unwrapValue(storage.get(key))
      if (unwrapped == null) return undefined
      return unwrapped === 'true'
    },
    getBuffer: (key) => {
      const unwrapped = unwrapValue(storage.get(key))
      if (unwrapped == null) return undefined
      return new TextEncoder().encode(unwrapped).buffer
    },
    getAllKeys: () => {
      return Array.from(storage.keys()).filter((key) => {
        const raw = storage.get(key)
        return unwrapValue(raw) != null
      })
    },
    contains: (key) => {
      const raw = storage.get(key)
      return unwrapValue(raw) != null
    },
    recrypt: () => {
      console.warn('Encryption is not supported in mocked MMKV instances!')
    },
    encrypt: () => {
      console.warn('Encryption is not supported in mocked MMKV instances!')
    },
    decrypt: () => {
      console.warn('Encryption is not supported in mocked MMKV instances!')
    },
    trim: () => {
      // no-op
    },
    checkContentChanged: () => {
      // no-op
    },
    name: 'MMKV',
    dispose: () => {},
    equals: () => {
      return false
    },
    addOnValueChangedListener: (listener) => {
      listeners.add(listener)
      return {
        remove: () => {
          listeners.delete(listener)
        },
      }
    },
    importAllFrom: (other) => {
      const keys = other.getAllKeys()
      let imported = 0
      for (const key of keys) {
        const data = other.getBuffer(key)
        if (data != null) {
          const gen = getGeneration()
          const wrapped = JSON.stringify({ v: String(data), g: gen })
          storage.set(key, wrapped)
          imported++
        }
      }
      return imported
    },
  }
}
