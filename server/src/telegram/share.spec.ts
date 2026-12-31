import { clubInLink, shareButton } from './share.js';

const club = { id: '8f14e45f-ceea-467f-a1d2-9b1c2d3e4f50', title: 'Tea & talk = 100% 😀', place: 'Abay 10 #5', startsAt: new Date('2030-01-15T18:00:00.000Z') };
const urlOf = (one: typeof club) => new URL((shareButton('test_bot', one) as { url: string }).url);

describe('shareButton', () => {
  it('opens the chats of Telegram with a link and a text that arrive unchanged', () => {
    const url = urlOf(club);

    expect(url.origin + url.pathname).toBe('https://t.me/share/url');
    expect(url.searchParams.get('url')).toBe(`https://t.me/test_bot?start=club_${club.id}`);
    expect(url.searchParams.get('text')).toBe('Tea & talk = 100% 😀\nTue 15 Jan 2030, 23:00 (Almaty time)\nAbay 10 #5');
    expect(url.search).not.toContain('+'); // Telegram would show it instead of a space
  });

  it('stays short, whatever the host wrote', () => {
    const long = '😀'.repeat(5000);

    expect(urlOf({ ...club, title: long, place: long }).href.length).toBeLessThan(2048);
  });
});

describe('clubInLink', () => {
  it('reads what shareButton wrote', () => {
    const start = new URL(urlOf(club).searchParams.get('url')!).searchParams.get('start')!;

    expect(start.length).toBeLessThanOrEqual(64); // the limit of Telegram
    expect(clubInLink(start)).toBe(club.id);
  });

  it.each(['', 'club_', 'club_a b', "club_'; DROP", 'other_1', `club_${'a'.repeat(100)}`])('ignores "%s"', (text) => {
    expect(clubInLink(text)).toBeUndefined();
  });
});
