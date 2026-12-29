// All texts of the bot are here, so that languages can be added later.
// They are sent as plain text. With HTML, names from users would have to be escaped.
export const texts = {
    askName: 'Welcome to äñgämä, speaking clubs and social games.\n\nWhat is your name? Use 2 to 50 characters.',
    badName: 'The name must have 2 to 50 characters. Please send it again.',
    askInterests: 'Welcome to äñgämä, speaking clubs and social games.\n\nWhat are you interested in? Choose at least one, then press Done.',
    chooseInterest: 'Choose at least one interest',
    interestsSaved: (names: string[]) => `Your interests: ${names.join(', ')}`,
    done: 'Done',
    welcome: (name: string) => `Nice to meet you, ${name}! Your account is ready.\n\nPress Find a club to see what is coming up.`,
    welcomeBack: (name: string) => `Welcome back, ${name}!\n\nPress Find a club to see what is coming up.`,
    startFirst: 'Press /start first.',
    help: 'Find a club - see upcoming clubs\n/start - begin\n/cancel - stop the current question\n/help - show this list',

    find: 'Find a club',
    chooseFilter: 'Which clubs do you want to see?',
    changeFilter: 'Change filter',
    back: '← Back',
    next: 'Next →',
    noClubs: 'No clubs match this filter.',
    lastClub: 'That was the last club',
    clubDeleted: 'The organizer deleted this club.',
    clubStarted: 'This club has already started.',
    clubType: { speaking: 'Speaking club', game: 'Game' },
    freeSeats: (free: number, total: number) => free > 0 ? `Free seats: ${free} of ${total}` : 'No free seats',

    cancelled: 'Cancelled. Press /start to begin again.',
    nothingToCancel: 'There is nothing to cancel.',
    oldButton: 'This button no longer works. Press /start.',
    unknown: 'Sorry, I do not understand that. Press /help to see what I can do.',
};
