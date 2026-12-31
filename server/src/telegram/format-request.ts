import { InlineKeyboard } from 'grammy';
import type { RequestDetails } from '../applications/request-details.js';
import { cut } from './format-club.js';
import { texts } from './texts.js';

// The worker sends this message, and the bot changes it after a decision.
export function formatRequest(request: RequestDetails) {
    const { id, status, message, name, city, interests, clubTitle, seatsTotal, seatsTaken } = request;

    const text = [
        texts.messages.request_received(cut(clubTitle, 100)),
        '',
        cut(name, 50) + (city && `, ${cut(city, 50)}`),
        ...(interests.length ? [`Interests: ${interests.join(', ')}`] : []),
        message ? `Message: ${message}` : texts.noMessage,
        '',
        status === 'pending' ? texts.freeSeats(seatsTotal - seatsTaken, seatsTotal) : texts.decision[status],
    ].join('\n');

    const buttons = new InlineKeyboard().text(texts.approve, `request:approve:${id}`).text(texts.decline, `request:decline:${id}`);

    return { text, buttons: status === 'pending' ? buttons : undefined };
}

// The same request in the chat with the bot, with a way back to the others.
export function formatRequestForHost(request: RequestDetails) {
    const { text, buttons = new InlineKeyboard() } = formatRequest(request);

    return { text, buttons: buttons.row().text(texts.toRequests, `waiting:first:${request.clubId}`) };
}
