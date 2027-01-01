import type { RequestDetails } from '../applications/request-details.js';
import { formatRequest } from './format-request.js';

const request: RequestDetails = {
  id: 'a1', clubId: 'c1', appliedAt: new Date('2030-01-15T18:00:00.000Z'), status: 'pending', message: 'Hi, I am new here', name: 'Dana', city: 'Almaty', interests: ['English', 'Mafia'],
  clubTitle: 'Zebra', seatsTotal: 5, seatsTaken: 2, hasStarted: false,
};

describe('formatRequest', () => {
  it('shows everything the organizer needs to decide', () => {
    expect(formatRequest(request).text).toBe([
      'New request to join "Zebra".', '',
      'Dana, Almaty',
      'Interests: English, Mafia',
      'Message: Hi, I am new here', '',
      'Free seats: 3 of 5',
    ].join('\n'));
  });

  it('leaves out what the applicant did not fill in', () => {
    expect(formatRequest({ ...request, city: '', interests: [], message: '' }).text).toContain('\n\nDana\nNo message\n\n');
  });

  it('shows the decision, without buttons', () => {
    const { text, buttons } = formatRequest({ ...request, status: 'approved' });

    expect(text).toMatch(/Approved$/);
    expect(buttons).toBeUndefined();
  });

  it('stays below the limit of Telegram', () => {
    const long = '😀'.repeat(5000);

    expect(formatRequest({ ...request, clubTitle: long, name: long, city: long, message: '😀'.repeat(500) }).text.length).toBeLessThan(4096);
  });
});
