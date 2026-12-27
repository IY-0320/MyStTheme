// The outline grows with the rows, leaving the star at the threshold.
import { action, chosen, edgeStar, overview, row, toggle } from './drawers-kit.js';

export function dressFormat(ctx, content) {
    overview(ctx, content, 'format', at => `
        <div class="mst-sk-door"><div class="mst-sk-bigword">서식</div><small>글을 어떤 모양으로 보낼지</small>
        ${row('context_presets', '문맥 틀', chosen(at('context_presets')))}
        ${toggle('instruct_enabled', '지시문 틀')}${toggle('sysprompt_enabled', '시스템 글')}
        ${toggle('reasoning_auto_parse', '생각 모양')}
        ${row('start_reply_with', '답을 시작하는 글', at('start_reply_with')?.value || '없음')}
        ${row('custom_stopping_strings', '여기서 멈추기')}
        ${row('tokenizer', '토큰 세는 법', chosen(at('tokenizer')))}
        <div class="mst-sk-centerline">${action('af_master_import', '모두 가져오기')}${action('af_master_export', '모두 내보내기')}</div>
        <svg width="48" height="30" aria-hidden="true">${edgeStar(24, 15, 13)}</svg></div>`);
}
