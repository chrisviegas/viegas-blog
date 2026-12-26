import { expect, test } from 'vitest'
import { barColors, isTheme } from '../src/theme.ts'

test('the bars of the browser follow the device only when nothing is picked', () => {
  expect(barColors('system').map(({ color }) => color)).toEqual(['#ffffff', '#121212'])
  expect(barColors('dark').map(({ color }) => color)).toEqual(['#121212', '#121212'])
  expect(barColors('light').map(({ color }) => color)).toEqual(['#ffffff', '#ffffff'])
})

test('only the three themes are themes', () => {
  expect(['system', 'dark', 'light', 'pink', null].map(isTheme)).toEqual([true, true, true, false, false])
})
