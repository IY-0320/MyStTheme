// The new sky corridor's colours: three sets, each with a day and a night.
// Text colours: ink (body), sub (small words), dlg (dialogue), th (thoughts), quo (quotes).
// accents[0] is the main button. daybreak: the day colour of the thought box "moonlit". Source: design/sky-redesign/pal.json (contrast checked there).

export const PALETTES = Object.freeze({
    dawn: {
        day: { lo: '#D7DCE5', hi: '#F7F4F0', ink: '#373A45', sub: '#565A67', dlg: '#7A3D54', th: '#34546E', quo: '#584F78' },
        night: { lo: '#2B2F3F', hi: '#525670', ink: '#ECEAE8', sub: '#C3C6D3', dlg: '#F4D0D7', th: '#C6DDEE', quo: '#D9D0EE' },
        paper: '#F8F4EE',
        daybreak: '#F8F9FF',
        accents: ['#5B6B80', '#CDA3AB', '#A9BCCC', '#BDB5CC', '#B9C6B4', '#E6D9B4', '#E5CBB8', '#B5B0AC'],
    },
    film: {
        day: { lo: '#E7DFD2', hi: '#FAF6EE', ink: '#403A38', sub: '#645A54', dlg: '#873F2D', th: '#45593F', quo: '#6B4A6B' },
        night: { lo: '#352E31', hi: '#5F5354', ink: '#F1EAE2', sub: '#D0C5BD', dlg: '#F4CCB4', th: '#D3E0C4', quo: '#E8D3E0' },
        paper: '#FBF5E9',
        daybreak: '#FFEADB',
        accents: ['#80604F', '#E3BFA6', '#E8D6A4', '#B6C0A4', '#D6AFA8', '#AEBCC2', '#C2B5BD', '#B8AFA6'],
    },
    mist: {
        day: { lo: '#D0DDDF', hi: '#F2F6F3', ink: '#2E3C43', sub: '#4B5D64', dlg: '#6B4070', th: '#1F5C61', quo: '#3F5380' },
        night: { lo: '#21303A', hi: '#455F6A', ink: '#E7EFEF', sub: '#BACBCF', dlg: '#E6CDED', th: '#B9E1DE', quo: '#CCD6F0' },
        paper: '#F3F7F4',
        daybreak: '#EEFBFF',
        accents: ['#4C6D75', '#9DB8C4', '#AFC7BA', '#B9B4CF', '#D3B4BF', '#E0DDB4', '#E2CDBD', '#AEB6B6'],
    },
});
