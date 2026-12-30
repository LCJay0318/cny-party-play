import qrcode from './qrcode-lib.mjs';

/**
 * 產生高清晰度、無外部依賴的標準 SVG QR Code
 * @param {string} text 要編碼的網址或文字
 * @param {object} [opts]
 * @returns {string} SVG markup
 */
export function createQrSvg(text, opts = {}) {
  const { margin = 2, dark = '#231917', light = '#FFFFFF' } = opts;
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();

  const count = qr.getModuleCount();
  const size = count + margin * 2;
  let path = '';

  for (let r = 0; r < count; r += 1) {
    for (let c = 0; c < count; c += 1) {
      if (qr.isDark(r, c)) {
        path += `M${c + margin},${r + margin}h1v1h-1z`;
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="房間邀請 QR Code"><rect width="${size}" height="${size}" fill="${light}" rx="1.2"/><path d="${path}" fill="${dark}"/></svg>`;
}
