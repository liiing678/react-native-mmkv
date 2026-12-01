import {
  getLocalStorage,
  LOCAL_STORAGE_KEY_WILDCARD,
} from '../web/getLocalStorage'

const GENERATION_KEY = '__gen'

export function existsMMKV(id: string): boolean {
  const storage = getLocalStorage()
  const prefix = id + LOCAL_STORAGE_KEY_WILDCARD
  const generationKey = prefix + GENERATION_KEY
  const keys = Object.keys(storage)
  return keys.some((k) => k.startsWith(prefix) && k !== generationKey)
}
