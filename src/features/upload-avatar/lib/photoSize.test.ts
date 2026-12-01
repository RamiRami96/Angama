import { isPhotoTooBig, MAX_PHOTO_BYTES } from './photoSize';

describe('isPhotoTooBig', () => {
  it('allows a photo of exactly 5 MB', () => {
    expect(isPhotoTooBig(MAX_PHOTO_BYTES)).toBe(false);
  });

  it('rejects a photo over 5 MB', () => {
    expect(isPhotoTooBig(MAX_PHOTO_BYTES + 1)).toBe(true);
  });

  it('allows an unknown size', () => {
    expect(isPhotoTooBig(undefined)).toBe(false);
  });
});
