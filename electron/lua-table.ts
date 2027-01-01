export type LuaValue = string | number | boolean | null | LuaTable
/** A map and not an object, because a key can have any name, such as `__proto__`. */
export type LuaTable = Map<string | number, LuaValue>

const SPACE = /(?:\s|--[^\n]*)*/y
const STRING = /"((?:[^"\\]|\\[\s\S])*)"/y
const NUMBER = /-?(?:\d+\.?\d*(?:e[+-]?\d+)?|inf|nan)/y
const WORD = /true|false|nil/y

const WORDS: Record<string, LuaValue> = { true: true, false: false, nil: null }

/** More than KOReader writes, and less than the stack holds. */
const MAX_DEPTH = 50

/** The bytes of a string, of which Lua writes the odd ones as `\13`. */
const unescape = (text: string): string =>
  Buffer.from(
    text.replace(/\\(\d{1,3}|[\s\S])/g, (_match, escaped: string) =>
      /^\d/.test(escaped) ? String.fromCharCode(Number(escaped)) : escaped,
    ),
    "latin1",
  ).toString("utf8")

/** Reads a table in the one way that KOReader writes it: `return { ["key"] = value, }`. A file like this is
 * a program, and it comes from outside, so it is never run. Throws for anything else. */
export const parseLuaTable = (bytes: Buffer): LuaTable => {
  // One character for each byte, because the escapes are about bytes.
  const text = bytes.toString("latin1")
  let position = 0

  const take = (pattern: RegExp): RegExpExecArray | null => {
    pattern.lastIndex = position
    const match = pattern.exec(text)
    if (match) position = pattern.lastIndex
    return match
  }
  const skipSpace = (): void => void take(SPACE)
  const takeMark = (mark: string): boolean => {
    skipSpace()
    if (!text.startsWith(mark, position)) return false
    position += mark.length
    return true
  }
  const expect = (mark: string): void => {
    if (!takeMark(mark)) throw new Error(`No ${mark} at ${position}.`)
  }

  const readValue = (depth: number): LuaValue => {
    skipSpace()
    if (text[position] === "{") return readTable(depth + 1)
    const string = take(STRING)
    if (string) return unescape(string[1] ?? "")
    const word = take(WORD)
    if (word) return WORDS[word[0]] ?? null
    const number = take(NUMBER)
    if (number) return Number(number[0])
    throw new Error(`No value at ${position}.`)
  }

  const readTable = (depth: number): LuaTable => {
    if (depth > MAX_DEPTH) throw new Error("The table is too deep.")
    expect("{")
    const table: LuaTable = new Map()
    while (!takeMark("}")) {
      expect("[")
      const key = readValue(depth)
      if (typeof key !== "string" && typeof key !== "number")
        throw new Error(`No key at ${position}.`)
      expect("]")
      expect("=")
      table.set(key, readValue(depth))
      expect(",")
    }
    return table
  }

  expect("return")
  const table = readTable(0)
  skipSpace()
  if (position < text.length) throw new Error(`More at ${position}.`)
  return table
}
