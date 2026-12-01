import {
  getLocalStorage,
  LOCAL_STORAGE_KEY_WILDCARD,
} from '../web/getLocalStorage'

const GENERATION_KEY = '__gen'

export function deleteMMKV(id: string): boolean {
  const storage = getLocalStorage()
  const prefix = id + LOCAL_STORAGE_KEY_WILDCARD
  const generationKey = prefix + GENERATION_KEY
  let wasRemoved = false

  const keys = Object.keys(storage)
  for (const key of keys) {
    if (key.startsWith(prefix)) {
      storage.removeItem(key)
      wasRemoved = true
    }
  }

  // Also remove generation key (it should have been removed in loop, but be defensive)
  storage.removeItem(generationKey)

  return wasRemoved
}
