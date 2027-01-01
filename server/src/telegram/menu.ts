import { Keyboard } from 'grammy';
import { texts } from './texts.js';

const rows = [[texts.find, texts.host], [texts.myClubs, texts.profile]];

export const menu = Keyboard.from(rows).resized().persistent();

export const isMenuButton = (text?: string) => rows.flat().some((button) => button === text);
