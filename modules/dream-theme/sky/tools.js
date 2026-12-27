import { startDial } from '../dial.js';
export const startTools = (ctx) => { const d = startDial(ctx, null); return { ...d, toggle: () => (d.isOpen() ? d.close() : d.openTools()), open: d.openTools }; };
