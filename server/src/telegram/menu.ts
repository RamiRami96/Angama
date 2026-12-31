import { Keyboard } from 'grammy';
import { texts } from './texts.js';

const rows = [[texts.find, texts.host], [texts.myClubs, texts.profile]];

export const menu = Keyboard.from(rows).resized().persistent();

// A menu button is never the answer to a question.
export const isMenuButton = (text?: string) => rows.flat().some((button) => button === text);
