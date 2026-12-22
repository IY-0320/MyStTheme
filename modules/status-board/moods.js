// Moods for the "Y2K 창" look: the status request asks for one word per person, and the thought window
// shows its picture. img/mood.webp is one row of 128px cells; `big` and `small` are names in CELLS.

export const CELLS = ['A11', 'D42', 'D34', 'B11', 'C12', 'B42', 'C11', 'C13', 'B13', 'C22', 'C43', 'A42', 'C34', 'A44', 'A22', 'B44', 'B52', 'C14', 'A24', 'A34', 'C51', 'B32', 'D24', 'A53', 'A13', 'B34', 'B41', 'C21', 'D51', 'D43', 'D44', 'A12', 'B12', 'C23', 'C24', 'C41', 'A14', 'B31', 'A54', 'C42', 'A51', 'B53', 'B54', 'B33', 'C52', 'C44', 'A41', 'D22', 'D11', 'B21', 'A21', 'E11', 'E41', 'E51', 'E52', 'E54', 'E13', 'E14', 'E21', 'E22', 'E23', 'E33', 'E34', 'E42', 'E43', 'E44', 'E53'];

/** [word, big picture (two names: either one, fixed per status), small picture beside it, hint for the AI] */
const LIST = [
    ['기쁨', 'D11 E52', 'E53'],
    ['신남', 'D42', 'E14'],
    ['설렘', 'D34', 'E33'],
    ['부끄러움', 'B11', 'C41'],
    ['귀여워함', 'C12', 'E22'],
    ['사랑', 'B42', 'C24'],
    ['만족', 'C11', 'E21'],
    ['감동', 'B44', 'E23', '감탄하거나 감동함'],
    ['멋짐', 'C13', 'B31', '이 사람이 지금 멋있는 순간임'],
    ['자신만만', 'B13', 'B31'],
    ['장난', 'A11', 'C23'],
    ['나쁜 짓', 'C22', 'A54', '가스라이팅, 회유, 꿍꿍이'],
    ['화남', 'C43', 'B53'],
    ['짜증', 'A42', 'C42'],
    ['폭발', 'C34', 'C42', '화가 터짐'],
    ['살의', 'D51', 'A41', '죽이고 싶을 만큼의 분노'],
    ['언짢음', 'E54', 'B33', '못마땅하고 기분이 상함'],
    ['슬픔', 'A44', 'E34'],
    ['울컥', 'A22', 'C41'],
    ['놀람', 'E41', 'B53'],
    ['당황', 'E41', 'C41'],
    ['의아함', 'B52', 'B54', '궁금하거나 이해가 안 감'],
    ['곤란', 'C14', 'C41', '도움이 필요함'],
    ['걱정', 'E11', 'A51'],
    ['불안', 'A24', 'E44'],
    ['큰일 남', 'A34', 'C41', '망했다, 좆됐다'],
    ['지침', 'B21', 'B33'],
    ['졸림', 'C51', 'C52'],
    ['한심', 'B32', 'C44', '상대가 한심함'],
    ['삐짐', 'D24', 'B33'],
    ['무덤덤', 'A21', 'B33'],
    ['혼란', 'A53', 'B54'],
    ['아픔', 'E51', 'A41'],
    ['간호', 'A13', 'A14', '다치거나 아픈 사람을 돌보고 치료함'],
    ['찬성', 'B34', 'B53'],
    ['거절', 'B41', 'B53'],
    ['평온', 'C21', 'E13'],
    ['휴식 중', 'E42', 'D22', '집 등에서 편히 쉼'],
    ['이동 중', 'E43', 'E13', '차·걸음 등으로 어딘가 가는 중'],
    ['일하는 중', 'D43', 'D22'],
    ['씻는 중', 'D44', 'C41'],
    // asked for grown-ups only (see ADULT_RULE)
    ['흥분', 'A12', 'C41', '성적으로 흥분한 성인 남자만'],
    ['NSFW', 'B12', '', '성인끼리의 성적인 상황'],
];
const ADULT = ['흥분', 'NSFW'];

export const MOODS = LIST.map(([word, big, small]) => ({ word, big, small }));
export const MOOD_LABEL = '표정 낱말';
export const MOOD_FORM = `${MOOD_LABEL}: (속마음에 가장 가까운 낱말 하나만: ${LIST.map(([w, , , hint]) => (hint ? `${w}(${hint})` : w)).join(' / ')})`;
export const ADULT_RULE = `${ADULT.join(', ')}는 성인 인물에게만 써. 미성년자나 학생, 나이를 알 수 없는 인물에게는 절대 쓰지 말고 다른 낱말을 골라.`;

/** The mood word in an answer, or '' when it is not one of the list. */
export function readMood(text) {
    const t = String(text ?? '').replace(/\s+/g, '').toLowerCase();
    if (!t) return '';
    const words = LIST.map(([w]) => [w, w.replace(/\s+/g, '').toLowerCase()]);
    return (words.find(([, k]) => t === k) || words.find(([, k]) => t.startsWith(k)) || [''])[0];
}
export const moodOf = (word) => MOODS.find((m) => m.word === word) || null;
