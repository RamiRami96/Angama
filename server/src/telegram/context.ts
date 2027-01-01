import { GrammyError, type Context, type InlineKeyboard, type SessionFlavor } from 'grammy';
import type { ClubDraft, Progress, Question } from './club-draft.js';

export type Conversation =
    | { step: 'name'; clubId?: string }
    | { step: 'interests'; name: string; interestIds: number[]; clubId?: string }
    | { step: 'edit name' }
    | { step: 'city' }
    | { step: 'edit interests'; interestIds: number[] }
    | { step: 'message'; clubId: string; title: string }
    | { step: 'confirm'; clubId: string; title: string; message: string }
    | { step: 'search' }
    | { step: 'host'; id: number; draft: ClubDraft; interestIds?: number[] }
    | ({ step: 'edit club'; clubId: string; question: Question } & Progress);

export type BotContext = Context & SessionFlavor<Conversation | undefined>;

export const botNameOf = (ctx: BotContext) => ctx.me.username as string;

export const cleanText = (text: string) => text.replaceAll('\0', '').trim();

export const cleanLine = (text: string) => cleanText(text).replace(/\s+/g, ' ');

export const BAD_REQUEST = 400;

const ignoreRefused = (error: unknown) => {
    if (!(error instanceof GrammyError) || error.error_code !== BAD_REQUEST) throw error;
};

export async function answerPress(ctx: BotContext, text?: string) {
    await ctx.answerCallbackQuery(text ? { text } : undefined).catch(ignoreRefused);
}

export async function changeMessage(ctx: BotContext, text: string, other?: Parameters<BotContext['editMessageText']>[1]) {
    await ctx.editMessageText(text, other).catch(ignoreRefused);
}

export async function showMessage(ctx: BotContext, text: string, buttons?: InlineKeyboard) {
    const other = { reply_markup: buttons, link_preview_options: { is_disabled: true } };

    if (ctx.callbackQuery) await changeMessage(ctx, text, other);
    else await ctx.reply(text, other);
}
