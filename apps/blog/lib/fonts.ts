import { Hanken_Grotesk, IBM_Plex_Mono, Literata } from 'next/font/google'

const sans = Hanken_Grotesk({ subsets: ['latin'], variable: '--font-sans' })
const serif = Literata({ subsets: ['latin'], style: 'italic', axes: ['opsz'], variable: '--font-serif' })
const mono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '600'], variable: '--font-mono', preload: false })

/** Classes that make the three fonts available to the CSS. */
export const fonts = `${sans.variable} ${serif.variable} ${mono.variable}`
