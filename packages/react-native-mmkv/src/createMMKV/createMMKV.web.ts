import type { MMKV } from '../specs/MMKV.nitro'
import type { Configuration } from '../specs/MMKVFactory.nitro'
import { createTextDecoder } from '../web/createTextDecoder'
import { createTextEncoder } from '../web/createTextEncoder'
import {
  getLocalStorage,
  LOCAL_STORAGE_KEY_WILDCARD,
} from '../web/getLocalStorage'

const GENERATION_KEY = '__gen'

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

export function createMMKV(
  config: Configuration = { id: 'mmkv.default' }
): MMKV {
  if (config.encryptionKey != null) {
    throw new Error("MMKV: 'encryptionKey' is not supported on Web!")
  }
  if (config.path != null) {
    throw new Error("MMKV: 'path' is not supported on Web!")
  }

  const textDecoder = createTextDecoder()
  const textEncoder = createTextEncoder()
  const listeners = new Set<(key: string) => void>()

  if (config.id.includes(LOCAL_STORAGE_KEY_WILDCARD)) {
    throw new Error('MMKV: `id` cannot contain the backslash character (`\\`)!')
  }

  const keyPrefix = `${config.id}${LOCAL_STORAGE_KEY_WILDCARD}` // mmkv.default\\
  const generationKey = `${keyPrefix}${GENERATION_KEY}`
  const prefixedKey = (key: string) => {
    if (key.includes('\\')) {
      throw new Error(
        'MMKV: `key` cannot contain the backslash character (`\\`)!'
      )
    }
    return `${keyPrefix}${key}`
  }

  const getGeneration = (): number => {
    const storage = getLocalStorage()
    const raw = storage.getItem(generationKey)
    if (raw == null) return 0
    const parsed = Number(raw)
    return Number.isFinite(parsed) ? parsed : 0
  }

  const bumpGeneration = (): number => {
    const storage = getLocalStorage()
    const next = getGeneration() + 1
    storage.setItem(generationKey, String(next))
    return next
  }

  const isGenerationStale = (gen: number): boolean => {
    return gen < getGeneration()
  }

  const unwrapValue = (raw: string | null): string | undefined => {
    if (raw == null) return undefined
    try {
      const parsed = JSON.parse(raw)
      if (isWrappedValue(parsed)) {
        if (isGenerationStale(parsed.g)) return undefined
        return String(parsed.v)
      }
      // Backward compat: raw value without generation wrapper
      return raw
    } catch {
      // Backward compat: raw value (not JSON)
      return raw
    }
  }

  const callListeners = (key: string) => {
    listeners.forEach((l) => l(key))
  }

  // Capture `this` equivalent for use inside object literal methods
  const mmkv: MMKV = {
    id: config.id,
    get length(): number {
      return mmkv.getAllKeys().length
    },
    get size(): number {
      return mmkv.byteSize
    },
    get byteSize(): number {
      // estimate - assumes UTF8
      return JSON.stringify(getLocalStorage()).length
    },
    isReadOnly: false,
    isEncrypted: false,
    clearAll: () => {
      bumpGeneration()
      const storage = getLocalStorage()
      const keys = Object.keys(storage)
      for (const key of keys) {
        if (key.startsWith(keyPrefix) && key !== generationKey) {
          const userKey = key.slice(keyPrefix.length)
          storage.removeItem(key)
          callListeners(userKey)
        }
      }
    },
    remove: (key) => {
      const storage = getLocalStorage()
      storage.removeItem(prefixedKey(key))
      const wasRemoved = storage.getItem(prefixedKey(key)) === null
      if (wasRemoved) callListeners(key)
      return wasRemoved
    },
    set: (key, value) => {
      const storage = getLocalStorage()
      if (key === '') throw new Error('Cannot set a value for an empty key!')
      const gen = getGeneration()
      let rawValue: string
      if (value instanceof ArrayBuffer) {
        rawValue = textDecoder.decode(value)
      } else {
        rawValue = String(value)
      }
      const wrapped = JSON.stringify({ v: rawValue, g: gen })
      storage.setItem(prefixedKey(key), wrapped)
      callListeners(key)
    },
    getString: (key) => {
      const storage = getLocalStorage()
      const raw = storage.getItem(prefixedKey(key))
      return unwrapValue(raw) ?? undefined
    },
    getNumber: (key) => {
      const storage = getLocalStorage()
      const raw = storage.getItem(prefixedKey(key))
      const unwrapped = unwrapValue(raw)
      if (unwrapped == null) return undefined
      return Number(unwrapped)
    },
    getBoolean: (key) => {
      const storage = getLocalStorage()
      const raw = storage.getItem(prefixedKey(key))
      const unwrapped = unwrapValue(raw)
      if (unwrapped == null) return undefined
      return unwrapped === 'true'
    },
    getBuffer: (key) => {
      const storage = getLocalStorage()
      const raw = storage.getItem(prefixedKey(key))
      const unwrapped = unwrapValue(raw)
      if (unwrapped == null) return undefined
      return textEncoder.encode(unwrapped).buffer
    },
    getAllKeys: () => {
      const storage = getLocalStorage()
      const keys = Object.keys(storage)
      return keys
        .filter((key) => key.startsWith(keyPrefix))
        .filter((key) => key !== generationKey)
        .map((key) => key.slice(keyPrefix.length))
        .filter((key) => mmkv.contains(key))
    },
    contains: (key) => {
      const storage = getLocalStorage()
      const raw = storage.getItem(prefixedKey(key))
      return unwrapValue(raw) != null
    },
    recrypt: () => {
      throw new Error('`recrypt(..)` is not supported on Web!')
    },
    encrypt: () => {
      throw new Error('`encrypt(..)` is not supported on Web!')
    },
    decrypt: () => {
      throw new Error('`decrypt(..)` is not supported on Web!')
    },
    trim: () => {
      // no-op
    },
    checkContentChanged: () => {
      // no-op
    },
    dispose: () => {},
    equals: () => false,
    name: 'MMKV',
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
        const string = other.getString(key)
        if (string != null) {
          mmkv.set(key, string)
          imported++
        }
      }
      return imported
    },
  }

  return mmkv
}
