import { length } from 'class-validator';

export const isValidCity = (city: string) => length(city, 2, 50);

export const isValidName = (name: string) => length(name, 2, 50);
