import { expect, test } from 'vitest'
import { findFile } from './media.ts'

test('a file is found by its name, whatever its type', () => {
  expect(findFile(['song-B6.mp3', 'clip-C7.MP4'], 'song', 'B6')).toEqual({ path: 'song-B6.mp3', video: false })
  expect(findFile(['song-B6.mp3', 'clip-C7.MP4'], 'clip', 'C7')).toEqual({ path: 'clip-C7.MP4', video: true })
})
test('a song and a clip for the same rune are different files', () => {
  expect(findFile(['clip-A6.mp4'], 'song', 'A6')).toBeNull()
})
test('other files are ignored', () => {
  expect(findFile(['song-B6.txt', 'song-B66.mp3', 'my song-B6.mp3', '.DS_Store'], 'song', 'B6')).toBeNull()
})
