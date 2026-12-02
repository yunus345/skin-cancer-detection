import { ApiError } from './types';

// Sunucu da aynı kontrolü yapar (api.md: 413 / 415); burada yalnızca kullanıcıyı boşuna bekletmemek için.
// Dermoskopi görüntüsü olup olmadığını anlayan bir algılayıcı yok: yalnızca tür ve boyut kontrol edilir.
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png'];

export function checkUpload(file: File): void {
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new ApiError('dosya_turu', 'Bu dosya yüklenemedi: yalnızca JPG veya PNG.', 415);
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new ApiError('dosya_boyutu', 'Bu dosya yüklenemedi: en fazla 10 MB.', 413);
  }
}
