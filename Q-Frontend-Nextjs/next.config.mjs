const origin = process.env.STORE_ORIGIN || 'http://127.0.0.1:3000';
export default {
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
