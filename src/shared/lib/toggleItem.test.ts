import { toggleItem } from './toggleItem';

describe('toggleItem', () => {
  it('adds a missing item', () => {
    expect(toggleItem(['a'], 'b')).toEqual(['a', 'b']);
  });

  it('removes an existing item', () => {
    expect(toggleItem(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('does not change the original list', () => {
    const list = ['a'];
    toggleItem(list, 'b');
    expect(list).toEqual(['a']);
  });
});
