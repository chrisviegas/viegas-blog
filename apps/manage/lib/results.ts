import type { Saved } from './draft'

export const DELAYED = 'The blog did not answer. It will catch up within an hour.'

export type Published = (Saved & { slug: string; date: string; refreshed: boolean }) | { error: string }
