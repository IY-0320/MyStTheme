// Module list. One module = one folder modules/<id>/ with index.js (and style.css if css: true).
// Only modules that are switched on for the current device are imported.
//
// Fields
//   id          folder name under modules/
//   name, desc  shown in the settings panel (Korean)
//   category    key of CATEGORIES
//   css         true: modules/<id>/style.css is loaded with the module
//   enabled     default on/off
//   devices     default per-device switches { pc, tablet, phone }
//   requires    ids of modules that must also be running
//   options     settings of the module, drawn by the panel:
//                 { key, type: 'bool'|'number'|'select', label, default, min, max, step, choices: [{value, label}] }
//
// Module file contract (modules/<id>/index.js)
//   export async function enable(ctx)      required. Start working. Register everything through ctx.
//   export async function disable(ctx)     optional. Without it the module cannot stop without a reload.
//                                          Everything registered through ctx is cleaned up automatically after it.
//   export function onOptionChange(ctx, key) optional. Without it the module is restarted when an option changes.

export const CATEGORIES = [
    { key: 'look', name: '테마·꾸미기', icon: 'fa-palette' },
    { key: 'speed', name: '최적화', icon: 'fa-gauge-high' },
    { key: 'convenience', name: '편의 기능', icon: 'fa-wand-magic-sparkles' },
    { key: 'test', name: '시험용', icon: 'fa-flask' },
];

const ALL_DEVICES = Object.freeze({ pc: true, tablet: true, phone: true });

export const MODULES = [
    {
        id: 'device-badge',
        name: '기기 표시',
        desc: '화면 구석에 지금 인식된 기기 종류와 화면 너비를 띄워요. 기기 감지와 켜고 끄기를 시험할 때 써요.',
        category: 'test',
        css: true,
        enabled: false,
        devices: ALL_DEVICES,
        options: [
            {
                key: 'position',
                type: 'select',
                label: '위치',
                default: 'bottom-left',
                choices: [
                    { value: 'bottom-left', label: '왼쪽 아래' },
                    { value: 'bottom-right', label: '오른쪽 아래' },
                    { value: 'top-left', label: '왼쪽 위' },
                    { value: 'top-right', label: '오른쪽 위' },
                ],
            },
            { key: 'showWidth', type: 'bool', label: '화면 너비도 보이기', default: true },
        ],
    },
];

/** @param {string} id */
export function getModuleMeta(id) {
    return MODULES.find((m) => m.id === id);
}
