import { expect, test } from 'vitest'
import { cellsOf } from '../lib/editor/table-text'
import { post, press } from './write'

const TABLE = '| Name | Age |\n| --- | --- |\n| Ana | 7 |'

test('Tab after the first line starts a table', () => {
  const started = '| a   | b   |\n| --- | --- |\n| ‸    |     |'
  expect(press('| a | b |‸', 'Tab')).toBe(started)
  expect(press('| a | b‸ |', 'Tab')).toBe(started)
  expect(press('| a | b‸', 'Tab')).toBe(started)
  expect(press('words\n\n| a | b |‸\n\nmore', 'Tab')).toBe(`words\n\n${started}\n\nmore`)
  expect(press('this | that‸', 'Tab')).toBeNull()
})

test('Tab and Shift-Tab go around the cells and line up the columns', () => {
  const lined = '| Name | Age |\n| ---- | --- |\n| Ana  | 7   |'
  expect(press(TABLE.replace('Name', 'Na‸me'), 'Tab')).toBe(lined.replace('Age', 'Age‸'))
  expect(press(TABLE.replace('Age', 'Age‸'), 'Tab')).toBe(lined.replace('Ana', 'Ana‸'))
  expect(press(TABLE.replace('Ana', 'A‸na'), 'Shift-Tab')).toBe(lined.replace('Age', 'Age‸'))
  expect(press(TABLE.replace('Name', 'Na‸me'), 'Shift-Tab')).toBe(lined.replace('Name', 'Na‸me'))
  expect(press(TABLE.replace('| --- | --- |', '| --- | -‸-- |'), 'Tab')).toBe(lined.replace('Ana', 'Ana‸'))
})

test('Tab in the last cell adds a row', () => {
  const longer = '| Name | Age |\n| ---- | --- |\n| Ana  | 7   |\n| ‸     |     |'
  expect(press(`${TABLE.slice(0, -2)}‸ |`, 'Tab')).toBe(longer)
  expect(press(`${TABLE}‸`, 'Tab')).toBe(longer)
})

test('Enter adds a row below', () => {
  expect(press(TABLE.replace('Name', 'Na‸me'), 'Enter')).toBe('| Name | Age |\n| ---- | --- |\n| ‸     |     |\n| Ana  | 7   |')
  expect(press(`‸${TABLE}`, 'Enter')).toBeNull()
})

test('Enter on an empty row leaves the table', () => {
  expect(press(`${TABLE}\n|  ‸ |  |`, 'Enter')).toBe(`${TABLE}\n\n‸`)
  expect(press(`${TABLE}\n|  ‸ |  |\n\nmore`, 'Enter')).toBe(`${TABLE}\n\n‸\n\nmore`)
  expect(press(`| a |\n| - |\n|  ‸ |\n| b |`, 'Enter')).toBe('| a |\n| - |\n| b |\n\n‸')
  expect(press(`> | a |\n> | - |\n> |  ‸ |`, 'Enter')).toBe('> | a |\n> | - |\n>\n> ‸')
})

test('alignment, quotes, missing cells and escaped bars survive', () => {
  expect(press('> | a | long |\n> | :-: | ---: |\n> | b‸ |', 'Tab')).toBe('> |  a  | long |\n> | :-: | ---: |\n> |  b  | ‸     |')
  expect(cellsOf('| a \\| b | `c` |').map((cell) => cell.text)).toEqual(['a \\| b', '`c`'])
})

test('a table in a code block is only code', () => {
  expect(press('```\n| a | b |‸\n```', 'Tab')).toBe('```\n| a | b | ‸\n```')
})

test('a selection does not break a table', () => {
  expect(post(TABLE.replace('Ana', '«Ana»')).selection.main.empty).toBe(false)
  expect(press(TABLE.replace('Ana', '«Ana»'), 'Enter')).toBeNull()
})
