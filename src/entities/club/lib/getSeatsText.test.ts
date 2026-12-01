import { getSeatsLeft, getSeatsPercent, getSeatsText } from './getSeatsText';

describe('getSeatsText', () => {
  it('shows how many seats are left', () => {
    expect(getSeatsText({ seatsTotal: 10, seatsTaken: 6 })).toBe('4 seats left');
  });

  it('says Last seat for one seat', () => {
    expect(getSeatsText({ seatsTotal: 10, seatsTaken: 9 })).toBe('Last seat');
  });

  it('says Full when no seats are left', () => {
    expect(getSeatsText({ seatsTotal: 10, seatsTaken: 10 })).toBe('Full');
  });

  it('never goes below zero', () => {
    expect(getSeatsLeft({ seatsTotal: 10, seatsTaken: 12 })).toBe(0);
  });

  it('gives the seat bar percentage', () => {
    expect(getSeatsPercent({ seatsTotal: 10, seatsTaken: 6 })).toBe(60);
    expect(getSeatsPercent({ seatsTotal: 10, seatsTaken: 15 })).toBe(100);
    expect(getSeatsPercent({ seatsTotal: 0, seatsTaken: 0 })).toBe(0);
  });
});
