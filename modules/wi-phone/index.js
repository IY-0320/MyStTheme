// World book editor laid out for a phone (style.css only).
//
// SillyTavern stacks every control of a closed entry in its own row with its
// own label, so one entry takes most of a phone screen. Here a closed entry is
// two short lines:
//   1. ▾  on/off  title …………………  state
//   2. position  depth  order  %   ⇄ ⧉ 🗑
// with small labels above the numbers. The open part (keywords, content,
// options) is tightened too. Nothing is moved in the page: the wrappers in
// between are laid out as if they were not there (display: contents), so
// SillyTavern's own handlers keep working and turning this off restores the
// original at once.

export async function enable() {}
export async function disable() {}
