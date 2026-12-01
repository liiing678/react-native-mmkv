import { useCallback, useRef, useSyncExternalStore } from 'react'
import { getDefaultMMKVInstance } from '../createMMKV/getDefaultMMKVInstance'
import type { MMKV } from '../specs/MMKV.nitro'

const getServerSnapshot = () => undefined

export function createMMKVHook<
  T extends (boolean | number | string | ArrayBufferLike) | undefined,
  TSet extends T | undefined,
  TSetAction extends TSet | ((current: T) => TSet),
>(getter: (instance: MMKV, key: string) => T) {
  return (
    key: string,
    instance?: MMKV
  ): [value: T, setValue: (value: TSetAction) => void] => {
    const mmkv = instance ?? getDefaultMMKVInstance()
    const listenerRef = useRef<{ remove: () => void } | null>(null)

    const value = useSyncExternalStore(
      useCallback(
        (onStoreChange: () => void) => {
          // Always clean up any previous listener before subscribing,
          // guarding against edge cases where React calls subscribe
          // without first calling the previous cleanup.
          if (listenerRef.current != null) {
            listenerRef.current.remove()
            listenerRef.current = null
          }
          const listener = mmkv.addOnValueChangedListener((changedKey) => {
            if (changedKey === key) {
              onStoreChange()
            }
          })
          listenerRef.current = listener
          return () => {
            listenerRef.current = null
            listener.remove()
          }
        },
        [key, mmkv]
      ),
      useCallback(() => getter(mmkv, key), [key, mmkv]),
      // There's no storage on the server, so a value is unset there, and while
      // the browser hydrates the server's HTML. React only calls this then, so
      // it never runs on native. Every getter returns `undefined` for an unset
      // value, so `T` always includes it.
      getServerSnapshot as () => T
    )

    // update value by user set
    const set = useCallback(
      (v: TSetAction) => {
        const newValue = typeof v === 'function' ? v(getter(mmkv, key)) : v
        switch (typeof newValue) {
          case 'number':
          case 'string':
          case 'boolean':
            mmkv.set(key, newValue)
            break
          case 'undefined':
            mmkv.remove(key)
            break
          case 'object':
            if (newValue instanceof ArrayBuffer) {
              mmkv.set(key, newValue)
              break
            } else {
              throw new Error(
                `MMKV: Type object (${newValue}) is not supported!`
              )
            }
          default:
            throw new Error(`MMKV: Type ${typeof newValue} is not supported!`)
        }
      },
      [key, mmkv]
    )

    return [value, set]
  }
}
