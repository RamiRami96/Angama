// All texts of the bot are here, so that languages can be added later.
// They are sent as plain text. With HTML, names from users would have to be escaped.
export const texts = {
    askName: 'Welcome to äñgämä, speaking clubs and social games.\n\nWhat is your name? Use 2 to 50 characters.',
    badName: 'The name must have 2 to 50 characters. Please send it again.',
    askInterests: 'Welcome to äñgämä, speaking clubs and social games.\n\nWhat are you interested in? Choose at least one, then press Done.',
    chooseInterest: 'Choose at least one interest',
    interestsSaved: (names: string[]) => `Your interests: ${names.join(', ')}`,
    done: 'Done',
    welcome: (name: string) => `Nice to meet you, ${name}! Your account is ready.\n\nSoon you can find and host clubs here.`,
    welcomeBack: (name: string) => `Welcome back, ${name}!\n\nSoon you can find and host clubs here.`,
    help: '/start - begin\n/cancel - stop the current question\n/help - show this list',
    cancelled: 'Cancelled. Press /start to begin again.',
    nothingToCancel: 'There is nothing to cancel.',
    oldButton: 'This button no longer works. Press /start.',
    unknown: 'Sorry, I do not understand that. Press /help to see what I can do.',
};
