import { InlineKeyboard } from 'grammy';
import type { Interest } from '../telegram.users.js';
import { texts } from '../texts.js';

export function interestButtons(interests: Interest[], chosen: number[], prefix = 'interest') {
    const buttons = interests.map(({ id, name }) => chosen.includes(id)
        ? InlineKeyboard.text(`✅ ${name}`, `${prefix}:off:${id}`)
        : InlineKeyboard.text(name, `${prefix}:on:${id}`));

    return InlineKeyboard.from([buttons]).toFlowed(2).row().text(texts.done, `${prefix}:done`);
}
