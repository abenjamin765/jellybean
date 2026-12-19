// Design tokens for the prop library.
/** Default theme. Props paint with `theme.*` tokens (`{{accent}}`…), which `production()` exposes as color
 *  parameters with these defaults, so any production can be re-themed without touching its source. */
export const THEME = {
  ink: '#0f1222', body: '#1b1d29', muted: '#8a8fa3', line: '#dfe1ea', accent: '#6d5dfc', accentSoft: '#eeebff', onAccent: '#ffffff',
  surface: '#ffffff', well: '#f6f7fb', shadow: '#0b1020', canvas: '#eceef4', highlight: '#ffd9a8',
  success: '#1f9d55', successSoft: '#dcf5e3', warn: '#a86a00', warnSoft: '#fff1cc',
  pane: '#fbfbfd', chrome: '#f2f3f7', chromeText: '#5b5f73', frame: '#e3e5ec', divider: '#e6e8ef', device: '#17181f', screen: '#e4e8f3',
}
export type Theme = typeof THEME
export const theme = Object.fromEntries(Object.keys(THEME).map((k) => [k, `{{${k}}}`])) as Theme
