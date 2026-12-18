// Kaomoji for the loading screens: one is picked at random each time a screen shows.
// The server plugin keeps the same list (server-plugin/mst/index.mjs) for the start screen.
// No < > & " or backslash in them (they go into HTML and into CSS strings).
export const KAOMOJI = Object.freeze([
    '⸜( ◜࿁◝ )⸝', '(˵ ͡° ͜ʖ ͡°˵)', '( ˘ ³˘)♡', '₍ᐢ. .ᐢ₎', '(っ˘ω˘ς )', 'ʕ•ᴥ•ʔ',
    '( ˶ˆᗜˆ˵ )', '(*ˊᗜˋ*)', '(˶ᵔ ᵕ ᵔ˶)', '( ˙꒳˙ )', 'ฅ^•ﻌ•^ฅ', '(๑•̀ㅂ•́)و✧',
    '( ⁰ ▱ ⁰ )', '(｡•́︿•̀｡)', '(っ◔◡◔)っ', '(⊙_⊙)?', '( ´ ▽ ` )', '(づ｡◕‿‿◕｡)づ',
    '(ᵕ—ᴗ—)', '(・・ )?', '⊂(・▽・⊂)', '( ˘͈ ᵕ ˘͈ )', '(°ロ°) !', '(˘ᵕ˘)zZ',
]);

/** @param {string} [not] one to avoid (the last one shown) */
export function pickKaomoji(not) {
    let k;
    do k = KAOMOJI[Math.floor(Math.random() * KAOMOJI.length)]; while (k === not && KAOMOJI.length > 1);
    return k;
}
