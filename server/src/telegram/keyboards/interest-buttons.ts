import { InlineKeyboard } from 'grammy';
import type { Interest } from '../telegram.users.js';
import { texts } from '../texts.js';

export function interestButtons(interests: Interest[], chosen: number[]) {
    const buttons = interests.map(({ id, name }) => chosen.includes(id)
        ? InlineKeyboard.text(`✅ ${name}`, `interest:off:${id}`)
        : InlineKeyboard.text(name, `interest:on:${id}`));

    return InlineKeyboard.from([buttons]).toFlowed(2).row().text(texts.done, 'interest:done');
}
