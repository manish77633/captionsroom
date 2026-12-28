const publicMediaCache = [{key:'Cache-Control',value:'public, max-age=3600, s-maxage=86400'}];

export default {
  agentRules: false,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  images: { unoptimized: true },
  async headers() {
    return [{source:'/:path*',headers:[
      {key:'Content-Security-Policy',value:"frame-ancestors 'none'; object-src 'none'; base-uri 'self'"},
      {key:'X-Frame-Options',value:'DENY'},
      {key:'X-Content-Type-Options',value:'nosniff'},
      {key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},
      {key:'Permissions-Policy',value:'camera=(), microphone=(self), geolocation=(), payment=(self "https://checkout.razorpay.com")'},
      ...(process.env.NODE_ENV==='production'?[{key:'Strict-Transport-Security',value:'max-age=31536000; includeSubDomains'}]:[]),
    ]},
    {source:'/:directory(videos|use-cases|auth|clipper-stock|caption-fonts)/:file*',headers:publicMediaCache},
    {source:'/:file(munnar-creator\\.jpg|mr-finance-demo\\.mp4|caption-example\\.mp4)',headers:publicMediaCache},
    ];
  },
  devIndicators: false,
  typescript: { tsconfigPath: 'tsconfig.build.json' },
  ...(process.env.NODE_ENV === 'development' ? { experimental: { proxyClientMaxBodySize: 502*1024**2, proxyTimeout: 750_000 } } : {}),
  distDir: process.env.CAPTIONROOM_NEXT_DIST || '.next',
  async rewrites() {
    return [
      ...(process.env.NODE_ENV === 'development' ? [{
        source: '/api/local-preview/:path*', destination: `http://127.0.0.1:${process.env.LOCAL_PREVIEW_PORT || 5001}/api/local-preview/:path*`,
      }] : []),
      { source: "/api/:path*", destination: `${process.env.API_ORIGIN || "http://localhost:5000"}/api/:path*` },
    ];
  },
};
