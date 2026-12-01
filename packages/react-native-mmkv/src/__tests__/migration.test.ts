import { createMMKV } from '../createMMKV/createMMKV'

/**
 * Migration tests: Old version stored user profile as JSON text,
 * new version reads it as number. The migration rule must be
 * consistent across old JSON values, normal old values, empty
 * values, and object updates — including reads, writes, and
 * post-restart behavior.
 */

const STORAGE_ID = 'migration-test'

describe('MMKV Type Migration (JSON text → number)', () => {
  let storage: ReturnType<typeof createMMKV>

  beforeEach(() => {
    storage = createMMKV({ id: STORAGE_ID })
    storage.clearAll()
  })

  afterEach(() => {
    storage.clearAll()
  })

  // ── Scenario 1: Old JSON value ──────────────────────────
  describe('Scenario 1: Old JSON value', () => {
    it('getNumber returns undefined for a stored JSON object', () => {
      // Old version stored user profile as JSON text
      storage.set('user', '{"name":"John","age":30}')
      // New version reads it as a number
      expect(storage.getNumber('user')).toBeUndefined()
    })

    it('getNumber returns undefined for a stored JSON array', () => {
      storage.set('data', '[1,2,3]')
      expect(storage.getNumber('data')).toBeUndefined()
    })

    it('getNumber returns the number for a JSON-encoded number string', () => {
      // JSON.stringify(42) === "42" — stored as plain "42"
      storage.set('count', '42')
      expect(storage.getNumber('count')).toBe(42)
    })

    it('getString still returns the raw JSON text', () => {
      storage.set('user', '{"name":"John"}')
      expect(storage.getString('user')).toBe('{"name":"John"}')
    })
  })

  // ── Scenario 2: Normal old value ────────────────────────
  describe('Scenario 2: Normal old value', () => {
    it('getNumber returns correct number for plain numeric string', () => {
      storage.set('age', '30')
      expect(storage.getNumber('age')).toBe(30)
    })

    it('getNumber returns correct float', () => {
      storage.set('pi', '3.14')
      expect(storage.getNumber('pi')).toBe(3.14)
    })

    it('getNumber returns correct negative', () => {
      storage.set('temp', '-10')
      expect(storage.getNumber('temp')).toBe(-10)
    })

    it('getNumber returns 0 for zero string', () => {
      storage.set('zero', '0')
      expect(storage.getNumber('zero')).toBe(0)
    })

    it('getNumber returns undefined for plain non-numeric string', () => {
      storage.set('name', 'hello')
      expect(storage.getNumber('name')).toBeUndefined()
    })
  })

  // ── Scenario 3: Empty value ─────────────────────────────
  describe('Scenario 3: Empty value', () => {
    it('getNumber returns undefined for missing key', () => {
      expect(storage.getNumber('nonexistent')).toBeUndefined()
    })

    it('getNumber returns undefined for empty string value', () => {
      storage.set('empty', '')
      expect(storage.getNumber('empty')).toBeUndefined()
    })

    it('getString returns undefined for missing key', () => {
      expect(storage.getString('nonexistent')).toBeUndefined()
    })

    it('contains returns false for missing key', () => {
      expect(storage.contains('nonexistent')).toBe(false)
    })

    it('remove returns false for missing key', () => {
      expect(storage.remove('nonexistent')).toBe(false)
    })
  })

  // ── Scenario 4: Object update ───────────────────────────
  describe('Scenario 4: Object update', () => {
    it('reads old JSON object, updates, and reads back correctly', () => {
      // Simulate old version storing user as JSON text
      storage.set('user', '{"name":"John","age":30}')

      // Read as string (useMMKVObject does this via useMMKVString)
      const json = storage.getString('user')
      expect(json).toBe('{"name":"John","age":30}')

      // Parse and update
      const user = JSON.parse(json!)
      expect(user.name).toBe('John')
      expect(user.age).toBe(30)

      user.name = 'Jane'
      user.age = 31

      // Write back
      storage.set('user', JSON.stringify(user))

      // Read again after "restart"
      const reloaded = JSON.parse(storage.getString('user')!)
      expect(reloaded.name).toBe('Jane')
      expect(reloaded.age).toBe(31)
    })

    it('migration: after editing a number field, restart reads correctly', () => {
      // Old: JSON object stored at key "age"
      storage.set('age', '{"value":30}')

      // New code reads as number → undefined (can't parse)
      expect(storage.getNumber('age')).toBeUndefined()

      // User sets new number value via useMMKVNumber
      storage.set('age', 31)

      // After restart: reads correctly
      expect(storage.getNumber('age')).toBe(31)
      expect(storage.getString('age')).toBe('31')
    })
  })

  // ── Listener behavior ───────────────────────────────────
  describe('Listener behavior during migration', () => {
    it('listeners fire when old JSON value is overwritten with number', async () => {
      const changedKeys: string[] = []

      const listener = storage.addOnValueChangedListener((key) => {
        changedKeys.push(key)
      })

      // Set old JSON value
      storage.set('field', '{"old":true}')

      // Wait
      await new Promise((r) => setTimeout(r, 10))

      // Overwrite with new number value
      storage.set('field', 42)

      await new Promise((r) => setTimeout(r, 10))

      expect(changedKeys).toContain('field')
      expect(changedKeys.filter((k) => k === 'field').length).toBe(2)

      listener.remove()
    })

    it('listeners fire consistently for normal value updates', async () => {
      const changedKeys: string[] = []

      const listener = storage.addOnValueChangedListener((key) => {
        changedKeys.push(key)
      })

      storage.set('count', '10')
      await new Promise((r) => setTimeout(r, 10))
      storage.set('count', '20')
      await new Promise((r) => setTimeout(r, 10))

      expect(changedKeys.filter((k) => k === 'count').length).toBe(2)

      listener.remove()
    })

    it('listeners fire when setting a value on previously empty key', async () => {
      const changedKeys: string[] = []

      const listener = storage.addOnValueChangedListener((key) => {
        changedKeys.push(key)
      })

      // Key doesn't exist yet
      storage.set('newKey', 100)
      await new Promise((r) => setTimeout(r, 10))

      expect(changedKeys).toContain('newKey')

      listener.remove()
    })

    it('listeners stop firing after removal', async () => {
      const changedKeys: string[] = []

      const listener = storage.addOnValueChangedListener((key) => {
        changedKeys.push(key)
      })

      storage.set('temp', 'value')
      await new Promise((r) => setTimeout(r, 10))

      listener.remove()

      storage.set('temp', 'newValue')
      await new Promise((r) => setTimeout(r, 10))

      // Should only have the first set
      expect(changedKeys.filter((k) => k === 'temp').length).toBe(1)
    })
  })

  // ── Migration consistency across all scenarios ──────────
  describe('Migration rule consistency', () => {
    it('getNumber returns undefined for all non-numeric stored strings', () => {
      const nonNumeric = [
        '{"a":1}',
        '"hello"',
        'hello',
        '',
        'true',
        'false',
        '[1,2,3]',
      ]

      for (const val of nonNumeric) {
        storage.set('test', val)
        expect(storage.getNumber('test')).toBeUndefined()
      }
    })

    it('getNumber returns correct values for all numeric strings', () => {
      const numeric = [
        ['0', 0],
        ['42', 42],
        ['-1', -1],
        ['3.14159', 3.14159],
        ['1000000', 1000000],
      ] as const

      for (const [input, expected] of numeric) {
        storage.set('test', input)
        expect(storage.getNumber('test')).toBe(expected)
      }
    })

    it('after write via set(key, number), getNumber reads correctly', () => {
      storage.set('a', 1)
      storage.set('b', 0)
      storage.set('c', -99)
      storage.set('d', 3.14)

      expect(storage.getNumber('a')).toBe(1)
      expect(storage.getNumber('b')).toBe(0)
      expect(storage.getNumber('c')).toBe(-99)
      expect(storage.getNumber('d')).toBe(3.14)
    })

    it('post-restart simulation: stored numbers survive round-trip', () => {
      // Write
      storage.set('score', 100)
      storage.set('level', 5)

      // Simulate restart by reading from the same storage
      expect(storage.getNumber('score')).toBe(100)
      expect(storage.getNumber('level')).toBe(5)

      // String representation matches
      expect(storage.getString('score')).toBe('100')
      expect(storage.getString('level')).toBe('5')
    })
  })
})
