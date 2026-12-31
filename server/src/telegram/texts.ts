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

    apply: 'Apply',
    askMessage: (title: string) => `Write a short message to the organizer of "${title}", up to 500 characters.`,
    skip: 'Skip',
    onlyText: 'Please send text only.',
    messageTooLong: 'The message can have up to 500 characters. Please send a shorter one.',
    confirmRequest: (title: string, message: string) =>
        `Send this request?\n\nClub: ${title}\n${message ? `Message: ${message}` : 'No message'}\n\nTo change the message, type it again.`,
    send: 'Send',
    cancel: 'Cancel',
    requestSent: (title: string) => `Request sent to "${title}". The organizer will decide.`,
    withdraw: 'Withdraw request',
    withdrawn: 'You withdrew your request.',
    cannotWithdraw: 'This request cannot be withdrawn: it was already answered or withdrawn.',
    clubFull: 'This club is full.',
    myStatus: {
        host: 'You host this club.',
        pending: 'Your request is waiting for an answer.',
        approved: 'You are going to this club.',
        declined: 'The organizer declined your request.',
    },

    approve: 'Approve',
    decline: 'Decline',
    decision: { approved: '✅ Approved', declined: '❌ Declined' },
    requestGone: 'This request no longer exists.',

    // Sent by the worker
    messages: {
        request_received: (title: string) => `New request to join "${title}".`,
        request_approved: (title: string) => `You are going to "${title}"!`,
        request_declined: (title: string) => `The organizer of "${title}" declined your request.`,
        club_deleted: (title: string) => `"${title}" was cancelled. The organizer deleted the club.`,
    },

    cancelled: 'Cancelled. Press /help to see what I can do.',
    nothingToCancel: 'There is nothing to cancel.',
    oldButton: 'This button no longer works. Press /start.',
    unknown: 'Sorry, I do not understand that. Press /help to see what I can do.',
};
