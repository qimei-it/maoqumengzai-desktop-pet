export const maxPetPhotos = 4
export const petPhotoExtensions = ['png', 'jpg', 'jpeg', 'webp', 'heic', 'heif']

export function isPetPhotoFilename(name: string): boolean {
  return petPhotoExtensions.includes(name.split('.').at(-1)?.toLowerCase() ?? '')
}
