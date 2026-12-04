import { imageWidths } from './lib/image-widths.mjs';
const origin = process.env.STORE_ORIGIN || 'http://127.0.0.1:3000';
export default {
  images: {
    localPatterns: [{pathname:'/api/media/**',search:''}, {pathname:'/media/**',search:''}],
    deviceSizes: imageWidths,
    minimumCacheTTL: 86400
  },
  async headers() {
    return [
      {source:'/fonts/:file*',headers:[{key:'Cache-Control',value:'public, max-age=2592000'}]},
      {source:'/media/amazon.svg',headers:[{key:'Cache-Control',value:'public, max-age=2592000'}]}
    ];
  },
  async rewrites() {
    return { beforeFiles: [{source:'/api/:path*',destination:origin+'/api/:path*'}], afterFiles: [], fallback: [{ source: '/:path*', destination: origin + '/:path*' }] };
  },
  async redirects() {
    return ['mountain', 'road', 'city', 'electric', 'dirt'].map((type) => ({
      source: '/' + type + '-bikes',
      destination: '/bikes/' + type + '-bikes',
      permanent: true,
    }));
  },
};
