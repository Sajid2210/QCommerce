import { imageWidths } from './image-widths.mjs';

export function imageProps(src, width, height, sizes, widths = imageWidths) {
  const props = { src, width, height, decoding: 'async' };
  if (typeof src !== 'string') return props;
  const path = src.replace(/^https:\/\/(?:www\.)?quesecrides\.com\//i, '/');
  if (!/^\/(api\/media|media)\//.test(path) || /[?#]|\.svg$/i.test(path)) return props;

  const imageUrl = (w) => '/_next/image?url=' + encodeURIComponent(path) + '&w=' + w + '&q=75';
  return {
    ...props,
    sizes,
    srcSet: widths.map(w => imageUrl(w) + ' ' + w + 'w').join(', '),
    src: imageUrl(widths.find(w => w >= width) || widths.at(-1)),
  };
}
