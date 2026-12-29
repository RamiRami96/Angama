import { Keyboard } from 'grammy';
import { texts } from './texts.js';

// The keyboard at the bottom of the chat. Only features that already work.
export const menu = new Keyboard().text(texts.find).resized().persistent();
