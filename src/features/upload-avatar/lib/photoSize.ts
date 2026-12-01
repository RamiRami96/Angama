export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export function isPhotoTooBig(fileSize: number | undefined): boolean {
  return fileSize !== undefined && fileSize > MAX_PHOTO_BYTES;
}
