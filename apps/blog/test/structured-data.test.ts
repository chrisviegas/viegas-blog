import { expect, test } from 'vitest'
import { postData, StructuredData } from '../lib/structured-data'

test('a title with HTML stays inside the tag and reads back the same', () => {
  const title = 'Why </script><script>alert(1)</script> & "quotes" break'
  const data = postData({ slug: 'one', title, date: new Date('2026-12-26T12:00:00Z') })
  const json: string = StructuredData({ data }).props.dangerouslySetInnerHTML.__html
  expect(json).not.toContain('<')
  expect(JSON.parse(json)).toMatchObject({ '@type': 'BlogPosting', headline: title, datePublished: '2026-12-26T12:00:00.000Z' })
})
