import { GrammyError, type Context, type InlineKeyboard, type SessionFlavor } from 'grammy';
import type { ClubDraft, Progress, Question } from './club-draft.js';

// The question the bot is waiting for. Kept in Redis, so any server can continue.
export type Conversation =
    | { step: 'name'; clubId?: string } // clubId: the user came from a link to this club
    | { step: 'interests'; name: string; interestIds: number[]; clubId?: string }
    | { step: 'edit name' }
    | { step: 'city' }
    | { step: 'edit interests'; interestIds: number[] }
    | { step: 'message'; clubId: string; title: string }
    | { step: 'confirm'; clubId: string; title: string; message: string }
    | { step: 'search' } // a text to search clubs for
    | { step: 'host'; id: number; draft: ClubDraft; interestIds?: number[] } // interestIds: chosen so far
    | ({ step: 'edit club'; clubId: string; question: Question } & Progress); // day: already chosen, the time is next

export type BotContext = Context & SessionFlavor<Conversation | undefined>;

// The type says it may be missing, but every bot has one.
export const botNameOf = (ctx: BotContext) => ctx.me.username as string;

export const cleanText = (text: string) => text.replaceAll('\0', '').trim(); // PostgreSQL cannot store \0

// For names and cities. With more lines, a name could look like other parts of a message.
export const cleanLine = (text: string) => cleanText(text).replace(/\s+/g, ' ');

export const BAD_REQUEST = 400;

// The message already looks like this, was deleted, or the press is too old to answer.
// Sending the update again would not help, and the user's choice is what matters.
const ignoreRefused = (error: unknown) => {
    if (!(error instanceof GrammyError) || error.error_code !== BAD_REQUEST) throw error;
};

// Without an answer the button keeps showing that it is loading.
export async function answerPress(ctx: BotContext, text?: string) {
    await ctx.answerCallbackQuery(text ? { text } : undefined).catch(ignoreRefused);
}

export async function changeMessage(ctx: BotContext, text: string, other?: Parameters<BotContext['editMessageText']>[1]) {
    await ctx.editMessageText(text, other).catch(ignoreRefused);
}

// A press changes its own message, a typed answer gets a new one.
export async function showMessage(ctx: BotContext, text: string, buttons?: InlineKeyboard) {
    const other = { reply_markup: buttons, link_preview_options: { is_disabled: true } };

    if (ctx.callbackQuery) await changeMessage(ctx, text, other);
    else await ctx.reply(text, other);
}
