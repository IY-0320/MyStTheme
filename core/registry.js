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
//   internal    true if the module uses SillyTavern internal files (core/internal.js); shown in the panel
//   replaces    features of other extensions that do the same job (shown in the panel: switch those off first)
//   options     settings of the module, drawn by the panel:
//                 { key, type: 'bool'|'number'|'select'|'checks', label, default, min, max, step, choices: [{value, label}] }
//                 ('checks': several checkboxes; the value is the list of picked choice values)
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
        id: 'long-chat',
        name: '긴 채팅 가볍게',
        desc: '화면에서 먼 메시지는 브라우저가 그리지 않게 하고, 긴 답은 접어 둬요. 처음 불러올 메시지 수도 줄일 수 있어요.',
        replaces: ['바이바이 보물상자: 长聊天渲染优化 (긴 채팅 렌더링 최적화), 减少加载楼层数 (불러올 메시지 수 줄이기)', 'Performance Optimizer: 💬 채팅 가상화, 📄 DOM 최적화, 📦 메시지 콘텐츠 최적화, 🎬 프레임 최적화', 'breeze: 보이는 메시지만 그리기'],
        category: 'speed',
        css: true,
        enabled: false,
        devices: ALL_DEVICES,
        options: [
            { key: 'tail', type: 'number', label: '항상 그려 둘 최근 메시지 수', default: 5, min: 1, max: 50, step: 1 },
            { key: 'buffer', type: 'number', label: '화면 위아래로 더 그려 둘 메시지 수', default: 4, min: 0, max: 20, step: 1 },
            { key: 'collapsePx', type: 'number', label: '이보다 긴 답은 접기 (px, 0이면 안 접음)', default: 600, min: 0, max: 5000, step: 50 },
            { key: 'loadCount', type: 'number', label: '채팅을 열 때 불러올 메시지 수 (0이면 실리태번 설정 그대로)', default: 10, min: 0, max: 500, step: 1 },
        ],
    },
    {
        id: 'frame-pause',
        name: '화면 밖 상태창 멈추기',
        desc: '안 보이는 상태창(메시지 안 카드)의 움직임을 멈췄다가 다시 보이면 이어서 움직여요.',
        replaces: ['breeze: 화면 밖 상태창 멈추기'],
        category: 'speed',
        css: false,
        enabled: false,
        devices: ALL_DEVICES,
    },
    {
        id: 'lazy-media',
        name: '프로필 사진·그림 늦게 불러오기',
        desc: '캐릭터·페르소나 목록과 채팅의 사진을 화면에 가까워질 때 불러와요. 목록이 길어도 빨리 열려요.',
        replaces: ['바이바이 보물상자: 头像缩略图懒加载 (프로필 사진 늦게 불러오기)', 'Performance Optimizer: 👤 아바타 로딩 최적화', 'breeze: 보이는 프로필 사진만 불러오기'],
        category: 'speed',
        css: false,
        enabled: false,
        devices: ALL_DEVICES,
    },
    {
        id: 'search-ime',
        name: '캐릭터 검색 입력 다듬기',
        desc: '한글·일본어를 입력하는 도중에는 검색하지 않고, 글자가 완성되면 한 번만 찾아요.',
        replaces: ['바이바이 보물상자: 角色搜索输入框优化 (캐릭터 검색창 최적화)'],
        category: 'speed',
        css: false,
        enabled: false,
        devices: ALL_DEVICES,
    },
    {
        id: 'bg-shrink',
        name: '배경 이미지 줄이기',
        desc: '화면보다 훨씬 큰 배경 그림을 화면 크기로 줄여서 보여 줘요. 원래 파일은 그대로예요. 움직이는 배경은 건드리지 않아요.',
        replaces: ['Performance Optimizer: 🖼️ 배경 이미지 최적화'],
        category: 'speed',
        css: false,
        enabled: false,
        devices: ALL_DEVICES,
    },
    {
        id: 'mobile-input',
        name: '폰 입력 다듬기',
        desc: '채팅을 열거나 연필을 눌렀을 때 키보드가 저절로 뜨지 않게 해요. 입력칸을 직접 누르면 그대로 떠요. 고치는 메시지가 화면 밖으로 밀려나지 않게 잡아 줘요.',
        replaces: ['Performance Optimizer: ✏️ 모바일 입력 최적화, 📱 모바일 키보드 최적화', '바이바이 보물상자: 禁止输入法自动弹出 (키보드 자동으로 안 뜨게), 编辑楼层时禁用自动滚动 (고칠 때 자동 스크롤 끄기)', 'breeze: 키보드는 누를 때만, 고칠 때 화면 고정'],
        category: 'speed',
        css: false,
        enabled: false,
        devices: Object.freeze({ pc: false, tablet: true, phone: true }),
        options: [
            { key: 'noAutoKeyboard', type: 'bool', label: '키보드가 저절로 뜨지 않게', default: true },
            { key: 'editHold', type: 'bool', label: '고칠 때 메시지 위치 잡아 두기', default: true },
        ],
    },
    {
        id: 'chat-guard',
        name: '채팅 날아감 방지',
        desc: '정규식·페르소나를 바꾼 뒤처럼 채팅을 다시 불러올 때 실패하면, 인사말 하나로 덮어써지지 않게 보던 채팅을 그대로 지켜요.',
        replaces: ['바이바이 보물상자: 缓解酒馆丢失聊天问题 (채팅 날아감 완화)', 'breeze: 채팅 날아감 방지'],
        category: 'speed',
        css: false,
        enabled: false,
        devices: ALL_DEVICES,
    },
    {
        id: 'request-diet',
        name: '요청 줄이기',
        desc: '같은 파일을 동시에 여러 번 받으면 한 번만 받아요. 밖에서(인터넷으로) 접속할 때는 채팅 저장을 압축해서 보내요.',
        replaces: ['Performance Optimizer: 🌐 네트워크 최적화', '바이바이 보물상자: 聊天保存请求 Gzip 压缩 (채팅 저장 Gzip 압축)'],
        category: 'speed',
        css: false,
        enabled: false,
        devices: ALL_DEVICES,
        options: [
            { key: 'dedupe', type: 'bool', label: '같은 파일 동시 요청 합치기', default: true },
            { key: 'gzipSave', type: 'bool', label: '밖에서 접속할 때 채팅 저장 압축', default: true },
            { key: 'gzipLocal', type: 'bool', label: '집 안(같은 와이파이)에서도 압축', default: false },
        ],
    },
    {
        id: 'chat-files-lite',
        name: '채팅 파일 창 가볍게',
        desc: '채팅 파일이 많아도 "채팅 파일 관리" 창이 버벅이지 않게, 안 보이는 줄은 그리지 않아요. 창을 닫으면 목록을 비워서 페이지를 가볍게 해요.',
        replaces: ['바이바이 보물상자: 管理聊天文件滚动优化 (채팅 파일 창 스크롤 최적화), 管理聊天文件关闭清理 (채팅 파일 창 닫을 때 정리)', 'breeze: 보이는 채팅 파일만 그리기'],
        category: 'speed',
        css: true,
        enabled: false,
        devices: ALL_DEVICES,
    },
    {
        id: 'recent-direct',
        name: '최근 채팅 바로 열기',
        desc: '홈 화면의 최근 채팅을 누르면 그 캐릭터의 다른 채팅을 먼저 그리지 않고 누른 채팅을 바로 열어요. 지난번 최근 채팅 목록을 먼저 보여 주고, 바뀐 게 있으면 한 번 다시 그려요.',
        replaces: ['바이바이 보물상자: 主页进入聊天优化 (홈에서 채팅 들어가기 최적화)', 'breeze: 최근 채팅 목록 먼저 띄우기, 최근 채팅 바로 열기'],
        category: 'speed',
        css: false,
        enabled: false,
        devices: ALL_DEVICES,
        internal: true,
        options: [
            { key: 'direct', type: 'bool', label: '누른 채팅 바로 열기', default: true },
            { key: 'fastList', type: 'bool', label: '최근 채팅 목록 먼저 띄우기', default: true },
        ],
    },
    {
        id: 'prompt-list-lite',
        name: '프롬프트 목록 가볍게',
        desc: '프리셋의 프롬프트 목록을 가볍게 해요. 목록이 닫혀 있으면 다시 그리기를 열 때까지 미루고, 켜고 끌 때 그 줄만 바꿔요. 끌 때는 다른 줄이 밀려나지 않고 놓일 자리에 선만 보여요. 폰에서는 줄을 꾹 눌러 끌 수 있어요.',
        replaces: ['바이바이 보물상자: 预设界面滚动优化 (프리셋 화면 스크롤), 预设快速操作 (프리셋 빠른 조작), 预设条目拖拽优化 (프리셋 항목 끌기), 手机预设条目整条拖拽 (폰 항목 통째로 끌기)', 'Performance Optimizer: 📋 프롬프트 매니저 최적화', 'breeze: 프롬프트 목록 나중에 그리기'],
        category: 'speed',
        css: true,
        enabled: false,
        devices: ALL_DEVICES,
        internal: true,
        options: [
            { key: 'lazyRender', type: 'bool', label: '목록이 닫혀 있으면 다시 그리기 미루기', default: true },
            { key: 'lazyDrag', type: 'bool', label: '끌기 준비는 목록을 누를 때', default: true },
            { key: 'quickToggle', type: 'bool', label: '켜고 끌 때 그 줄만 바꾸기', default: true },
            { key: 'dragLine', type: 'bool', label: '끌 때 놓일 자리만 선으로 보이기', default: true },
            { key: 'rowDrag', type: 'bool', label: '폰·태블릿: 줄을 꾹 눌러 끌기', default: true },
        ],
    },
    {
        id: 'regex-lite',
        name: '정규식 켜고 끄기 가볍게',
        desc: '정규식을 켜고 끌 때마다 채팅 전체를 다시 불러오지 않고, 정규식 칸을 닫을 때 한 번만 다시 불러와요. AI에게 보내는 글에는 바로 반영돼요.',
        replaces: ['바이바이 보물상자: 正则快速操作 (정규식 빠른 조작)', 'breeze: 정규식 칸 닫을 때 한 번에 반영'],
        category: 'speed',
        css: false,
        enabled: false,
        devices: ALL_DEVICES,
    },
    {
        id: 'worldinfo-lite',
        name: '월드인포 창 가볍게',
        desc: '항목이 많은 월드인포 편집 창에서 안 보이는 항목은 그리지 않아요. 고치는 항목은 그대로 그려요. 굴릴 때마다 모든 항목의 자동완성 메뉴를 닫던 일을, 지금 쓰는 칸 하나만 닫게 바꿔요.',
        replaces: ['breeze: 보이는 월드인포 항목만 그리기', '바이바이 보물상자: 原版世界书优化 (기본 월드인포 최적화) — 이건 무거운 칸을 늦게 만드는 일도 해서, 꺼 보고 월드인포 창이 느려지면 다시 켜 주세요'],
        category: 'speed',
        css: true,
        enabled: false,
        devices: ALL_DEVICES,
        internal: true,
        options: [
            { key: 'autocompleteScroll', type: 'bool', label: '굴릴 때 자동완성은 쓰는 칸만 닫기', default: true },
        ],
    },
    {
        id: 'edit-helper',
        name: '메시지 고치기 편하게',
        desc: '메시지 글을 빠르게 여러 번 눌러 고치기를 열고, 고치는 칸 아래에도 확인·취소 버튼을 둬요. 지운 직후 누른 연필도 먹고, 고치는 중에 보내기를 누르면 고친 글을 먼저 넣어요.',
        replaces: ['바이바이 보물상자: 三击编辑楼层 (세 번 눌러 고치기), 双击编辑楼层 (두 번 눌러 고치기), 编辑楼层下方增加按钮 (고치는 칸 아래 버튼), 删楼后快速编辑 (지운 뒤 바로 고치기)', 'breeze: 세 번 눌러 고치기, 메시지 삭제 직후 바로 수정 가능'],
        category: 'convenience',
        css: true,
        enabled: false,
        devices: ALL_DEVICES,
        options: [
            {
                key: 'tapEdit',
                type: 'select',
                label: '메시지 글을 눌러 고치기',
                default: '3',
                choices: [
                    { value: '3', label: '세 번 누르기' },
                    { value: '2', label: '두 번 누르기' },
                    { value: '0', label: '안 씀' },
                ],
            },
            { key: 'bottomButtons', type: 'bool', label: '고치는 칸 아래에 확인·취소 버튼', default: true },
            { key: 'deleteThenEdit', type: 'bool', label: '지운 직후 누른 연필도 열기', default: true },
            { key: 'commitBeforeSend', type: 'bool', label: '고치는 중에 보내면 고친 글 먼저 넣기', default: true },
        ],
    },
    {
        id: 'reply-focus',
        name: '답 끝나면 새 메시지 보기',
        desc: '답이 다 오면 새 메시지의 첫머리가 화면에 오게 옮겨요. 답을 받기 시작할 때 맨 아래에 있었을 때만 하고, 받는 동안 직접 스크롤했으면 그대로 둬요.',
        replaces: ['바이바이 보물상자: 生成完成后定位新消息 (생성이 끝나면 새 메시지로)', 'breeze: 답 끝나면 첫 줄로'],
        category: 'convenience',
        css: false,
        enabled: false,
        devices: ALL_DEVICES,
        options: [
            {
                key: 'position',
                type: 'select',
                label: '새 메시지 첫머리를 둘 곳',
                default: 'middle',
                choices: [
                    { value: 'middle', label: '화면 가운데쯤' },
                    { value: 'top', label: '화면 맨 위' },
                ],
            },
        ],
    },
    {
        id: 'preset-stamp',
        name: '프리셋 스탬프 (답 정보)',
        desc: '답마다 어떤 모델·프리셋으로 만들었는지 적어 둬요. AI 이름을 누르면 알림으로, 메시지 버튼(도장)을 누르면 자세히 보여요. 이 기능을 켜기 전에 breeze로 받은 답의 기록도 그대로 보여요.',
        replaces: ['breeze: 프리셋 스탬프'],
        category: 'convenience',
        css: true,
        enabled: false,
        devices: ALL_DEVICES,
        options: [
            { key: 'nameToast', type: 'bool', label: 'AI 이름을 누르면 알림으로 보기', default: true },
            { key: 'chip', type: 'bool', label: '이전 답에서 토글이 바뀌면 이름 줄에 표시', default: true },
            {
                key: 'toast',
                type: 'checks',
                label: '알림에 보일 것',
                default: ['model', 'profile', 'preset', 'templates', 'toggles', 'translation'],
                choices: [
                    { value: 'model', label: '모델' },
                    { value: 'api', label: '연결 종류 (openai 등)' },
                    { value: 'profile', label: '연결 프로필' },
                    { value: 'endpoint', label: '엔드포인트 (커스텀 연결)' },
                    { value: 'preset', label: '프리셋' },
                    { value: 'templates', label: '텍스트 완성 템플릿' },
                    { value: 'time', label: '생성 시작 시각' },
                    { value: 'duration', label: '걸린 시간' },
                    { value: 'tokens', label: '토큰 수' },
                    { value: 'reasoning', label: '추론 세기' },
                    { value: 'reasoning_time', label: '추론 시간' },
                    { value: 'toggles', label: '토글' },
                    { value: 'translation', label: '번역 모델' },
                ],
            },
            {
                key: 'panel',
                type: 'checks',
                label: '자세히 보기(도장 버튼)에 보일 것',
                default: ['profile', 'endpoint', 'preset', 'templates', 'duration', 'tokens', 'reasoning', 'reasoning_time', 'toggles', 'translation'],
                choices: [
                    { value: 'model', label: '모델' },
                    { value: 'api', label: '연결 종류 (openai 등)' },
                    { value: 'profile', label: '연결 프로필' },
                    { value: 'endpoint', label: '엔드포인트 (커스텀 연결)' },
                    { value: 'preset', label: '프리셋' },
                    { value: 'templates', label: '텍스트 완성 템플릿' },
                    { value: 'time', label: '생성 시작 시각' },
                    { value: 'duration', label: '걸린 시간' },
                    { value: 'tokens', label: '토큰 수' },
                    { value: 'reasoning', label: '추론 세기' },
                    { value: 'reasoning_time', label: '추론 시간' },
                    { value: 'toggles', label: '토글' },
                    { value: 'translation', label: '번역 모델' },
                ],
            },
        ],
    },
    {
        id: 'wi-fired',
        name: '들어간 월드인포',
        desc: '답 이름 줄에 "월드인포 n"을 띄워요. 누르면 그 답을 만들 때 들어간 항목이 보이고, 항목을 누르면 월드인포 창에서 열어요. breeze로 받은 답의 기록도 보여요.',
        replaces: ['breeze: 들어간 월드인포'],
        category: 'convenience',
        css: true,
        enabled: false,
        devices: ALL_DEVICES,
        options: [],
    },
    {
        id: 'connection-list',
        name: '연결 프로필 목록',
        desc: '연결 프로필 칸을 누르면 기본 선택 창 대신 목록이 펼쳐져요. "편집"에서 끌어서 순서를 바꾸고, 구분선을 넣고, 이름 바꾸기·복사·지우기를 해요. 입력창 옆 버튼으로도 열어요. breeze에서 정한 순서는 처음 켤 때 한 번 가져와요.',
        replaces: ['breeze: 연결 프로필 목록'],
        category: 'convenience',
        css: true,
        enabled: false,
        devices: ALL_DEVICES,
        options: [
            { key: 'button', type: 'bool', label: '입력창 옆에 연결 프로필 버튼', default: true },
            {
                key: 'icon',
                type: 'select',
                label: '버튼 아이콘',
                default: 'fa-plug',
                choices: [
                    { value: 'fa-plug', label: '플러그' },
                    { value: 'fa-bolt', label: '번개' },
                    { value: 'fa-server', label: '서버' },
                    { value: 'fa-robot', label: '로봇' },
                    { value: 'fa-network-wired', label: '연결선' },
                    { value: 'fa-satellite-dish', label: '안테나' },
                    { value: 'fa-wand-magic-sparkles', label: '요술봉' },
                    { value: 'fa-star', label: '별' },
                ],
            },
        ],
    },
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
