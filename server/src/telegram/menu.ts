import { Keyboard } from 'grammy';
import { texts } from './texts.js';

export const menu = new Keyboard().text(texts.find).text(texts.myClubs).row().text(texts.profile).resized().persistent();
