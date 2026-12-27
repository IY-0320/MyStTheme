// The new sky corridor: the library. Not drawn yet: opens the MST list, or SillyTavern's own.
import { openDrawer } from '../tools.js';

export const startLibrary = () => {
    const open = () => {
        const ask = new CustomEvent('mst:char-shelf-open', { detail: { handled: false } });
        window.dispatchEvent(ask);
        if (ask.detail.handled) return;
        openDrawer('rightNavHolder');
        $('#rm_button_characters').trigger('click');
    };
    return { open, toggle: open, close() {}, isOpen: () => false };
};
