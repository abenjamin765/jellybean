// node:fs / node:path stand-ins for the browser compiler bundle (src/live.ts): fonts arrive as bytes, and
// image files can't be checked from a page, so they count as present.
export const existsSync = () => true
export const readFileSync = (p: string): never => { throw new Error(`no file system in the browser (${p})`) }
export const resolve = (...parts: string[]) => parts.at(-1) ?? ''
