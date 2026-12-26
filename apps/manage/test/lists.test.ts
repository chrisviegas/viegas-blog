import { expect, test } from 'vitest'
import { nestItems, unnestItems } from '../lib/editor/lists'
import { toggleTask } from '../lib/editor/tasks'
import { edit, press } from './write'

test('Tab nests an item under the one before, by the width of its mark', () => {
  expect(edit(nestItems, '- one\n- two‸')).toBe('- one\n  - two‸')
  expect(edit(nestItems, '1. one\n2. two‸')).toBe('1. one\n   1. two‸')
  expect(edit(nestItems, '10. one\n11. two‸')).toBe('10. one\n    1. two‸')
  expect(edit(nestItems, '- one\n- ‸')).toBe('- one\n  - ‸')
  expect(edit(nestItems, '- [ ] one\n- [ ] two‸')).toBe('- [ ] one\n  - [ ] two‸')
  expect(edit(nestItems, '> - one\n> - two‸')).toBe('> - one\n>   - two‸')
})

test('the first item of a list has nowhere to go', () => {
  expect(edit(nestItems, '- one‸\n- two')).toBe('- one‸\n- two')
  expect(edit(nestItems, '- one\n  - two‸')).toBe('- one\n  - two‸')
})

test('an item joins the items already inside, takes its own along, and the numbers follow', () => {
  expect(edit(nestItems, '- one\n    - a\n- two‸')).toBe('- one\n    - a\n    - two‸')
  expect(edit(nestItems, '- one\n- two‸\n  - a\n\n  more\n- three')).toBe('- one\n  - two‸\n    - a\n\n    more\n- three')
  expect(edit(nestItems, '1. one\n2. two‸\n3. three')).toBe('1. one\n   1. two‸\n2. three')
  expect(edit(nestItems, '1. one\n   1. a\n2. two‸')).toBe('1. one\n   1. a\n   2. two‸')
  expect(edit(nestItems, '> - one\n>   - a\n> - two‸')).toBe('> - one\n>   - a\n>   - two‸')
  expect(edit(nestItems, '1. one\n   - a\n2. two‸')).toBe('1. one\n   - a\n   - two‸')
})

test('several items move together', () => {
  expect(edit(nestItems, '- one\n- «two\n- three»\n- four')).toBe('- one\n  - «two\n  - three»\n- four')
  expect(edit(unnestItems, '- one\n  - «two\n  - three»\n- four')).toBe('- one\n- «two\n- three»\n- four')
})

test('Shift-Tab takes an item out', () => {
  expect(edit(unnestItems, '- one\n  - two‸')).toBe('- one\n- two‸')
  expect(edit(unnestItems, '1. one\n   1. two‸\n2. three')).toBe('1. one\n2. two‸\n3. three')
  expect(edit(unnestItems, '1. one\n   - two‸\n2. three')).toBe('1. one\n2. two‸\n3. three')
  expect(edit(unnestItems, '- one\n  - two‸\n    - a')).toBe('- one\n- two‸\n  - a')
  expect(edit(unnestItems, '- one‸')).toBe('- one‸')
})

test('numbers with one more digit keep what is inside them', () => {
  const nine = Array.from({ length: 8 }, (_, index) => `${index + 1}. x`).join('\n')
  expect(edit(unnestItems, `${nine}\n   1. a‸\n9. b\n   - c`)).toBe(`${nine}\n9. a‸\n10. b\n    - c`)
})

test('Tab is not for other text', () => {
  expect(edit(nestItems, 'words‸')).toBeNull()
  expect(edit(unnestItems, 'words‸')).toBeNull()
  expect(press('words‸', 'Tab')).toBeNull()
  expect(edit(nestItems, '```\n- a\n- b‸\n```')).toBeNull()
})

test('Enter continues lists, tasks and quotes', () => {
  expect(press('- one‸', 'Enter')).toBe('- one\n- ‸')
  expect(press('1. one‸\n2. two', 'Enter')).toBe('1. one\n2. ‸\n3. two')
  expect(press('- [x] one‸', 'Enter')).toBe('- [x] one\n- [ ] ‸')
  expect(press('> one‸', 'Enter')).toBe('> one\n> ‸')
  expect(press('- one\n  - two‸', 'Enter')).toBe('- one\n  - two\n  - ‸')
  expect(press('words‸', 'Enter')).toBeNull()
})

test('Enter on an empty item leaves, and what comes next is a new paragraph', () => {
  expect(press('- one\n- ‸', 'Enter')).toBe('- one\n\n‸')
  expect(press('- [ ] one\n- [ ] ‸', 'Enter')).toBe('- [ ] one\n\n‸')
  expect(press('- one\n  - two\n  - ‸', 'Enter')).toBe('- one\n  - two\n- ‸')
  expect(press('1. one\n   - two\n   - ‸', 'Enter')).toBe('1. one\n   - two\n2. ‸')
  expect(press('> one\n> ‸', 'Enter')).toBe('> one\n\n‸')
  expect(press('> > one\n> > ‸', 'Enter')).toBe('> > one\n>\n> ‸')
  expect(press('> - one\n> - ‸', 'Enter')).toBe('> - one\n>\n> ‸')
  expect(press('- ‸', 'Enter')).toBe('‸')
  expect(press('1. one\n2. two‸', 'Enter', 'Enter')).toBe('1. one\n2. two\n\n‸')
})

test('Mod-Enter checks tasks', () => {
  expect(edit(toggleTask, '- [ ] on‸e')).toBe('- [x] on‸e')
  expect(edit(toggleTask, '- [X] on‸e')).toBe('- [ ] on‸e')
  expect(edit(toggleTask, '- [x] «one\n- [ ] two»')).toBe('- [x] «one\n- [x] two»')
  expect(edit(toggleTask, '1. [ ] on‸e')).toBe('1. [x] on‸e')
  expect(edit(toggleTask, '- one‸')).toBeNull()
  expect(edit(toggleTask, '```\n- [ ] one‸\n```')).toBeNull()
})
