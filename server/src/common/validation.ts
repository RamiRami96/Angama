import { length } from 'class-validator';

// Stricter than UpdateMeDto, which also takes an empty city. It is the rule of the app.
export const isValidCity = (city: string) => length(city, 2, 50);
