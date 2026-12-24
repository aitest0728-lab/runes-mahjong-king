import { describe, expect, test } from 'vitest'
import { CHAT_COUNT } from '@rmk/protocol'
import { CHAT_LINES, hear, readMuted } from './chat.ts'

describe('chat lines', () => {
  test('the page and the server agree on how many there are', () => expect(CHAT_LINES).toHaveLength(CHAT_COUNT))
  test('every line is different, short and in both languages', () => {
    expect(new Set(CHAT_LINES.map(([zh]) => zh)).size).toBe(CHAT_LINES.length)
    for (const [zh, en] of CHAT_LINES) { expect(zh.length).toBeLessThanOrEqual(10); expect(en).not.toBe('') }
  })
  test('seats are turned so that I am at the bottom', () => {
    expect(hear([], { seat: 3, line: 2 }, 1, 7)).toEqual([{ seat: 2, line: 2, id: 7 }])
    expect(hear([], { seat: 1, line: 2 }, 1, 7)[0].seat).toBe(0)
  })
  test('a new line replaces the old one from the same seat only', () => {
    const now = hear(hear([], { seat: 0, line: 1 }, 0, 1), { seat: 1, line: 2 }, 0, 2)
    expect(hear(now, { seat: 0, line: 5 }, 0, 3)).toEqual([{ seat: 1, line: 2, id: 2 }, { seat: 0, line: 5, id: 3 }])
  })
  test('muted people are remembered, and damaged data is ignored', () => {
    expect(readMuted('["a","b"]')).toEqual(['a', 'b'])
    for (const bad of [null, '{oops', '5', '[1,2]', 'null']) expect(readMuted(bad)).toEqual([])
  })
})
