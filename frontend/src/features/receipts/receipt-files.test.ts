import { describe, expect, it } from 'vitest'

import {
  checkReceiptFile,
  formatFileSize,
  MAX_RECEIPT_BYTES,
  RECEIPT_ACCEPT,
} from './receipt-files'

describe('checkReceiptFile', () => {
  it.each([
    ['a photo', { size: 2_000, type: 'image/jpeg' }, null],
    ['a PNG', { size: 2_000, type: 'image/png' }, null],
    ['a WebP', { size: 2_000, type: 'image/webp' }, null],
    ['a PDF', { size: 2_000, type: 'application/pdf' }, null],
    ['exactly the limit', { size: MAX_RECEIPT_BYTES, type: 'image/jpeg' }, null],
    ['a file with no type', { size: 2_000, type: '' }, null],
    ['one byte over the limit', { size: MAX_RECEIPT_BYTES + 1, type: 'image/jpeg' }, 'too-large'],
    ['an empty file', { size: 0, type: 'image/jpeg' }, 'empty'],
    ['a GIF', { size: 2_000, type: 'image/gif' }, 'wrong-type'],
    ['a phone HEIC photo', { size: 2_000, type: 'image/heic' }, 'wrong-type'],
    ['a web page', { size: 2_000, type: 'text/html' }, 'wrong-type'],
  ])('%s', (_name, file, expected) => {
    expect(checkReceiptFile(file)).toBe(expected)
  })
})

describe('formatFileSize', () => {
  it.each([
    [1, '1 KB'],
    [340 * 1024, '340 KB'],
    [1024 * 1024, '1 MB'],
    [Math.round(2.25 * 1024 * 1024), '2.3 MB'],
    [MAX_RECEIPT_BYTES, '10 MB'],
  ])('%d bytes', (bytes, expected) => {
    expect(formatFileSize(bytes)).toBe(expected)
  })
})

describe('RECEIPT_ACCEPT', () => {
  it('lists the four types the server accepts', () => {
    expect(RECEIPT_ACCEPT.split(',')).toEqual([
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
    ])
  })
})
