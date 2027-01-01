/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: false,
  },
  output: 'standalone',
  compress: true,
  poweredByHeader: false,
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      { protocol: 'https', hostname: 'i.ytimg.com' },
      { protocol: 'https', hostname: '*.ytimg.com' },
      { protocol: 'https', hostname: 'www.starcast.online' },
      { protocol: 'https', hostname: 'starcast.online' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'cdn.shopify.com' },
      { protocol: 'https', hostname: '*.shopify.com' },
    ],
  },
  // Disable trailing slash redirects so webhooks work
  skipTrailingSlashRedirect: true,
  // Always render OpenGraph & Twitter <meta> tags inside <head> (never streamed into <body>) so Facebook, Meta, iMessage, Discord, and all crawlers always read og:image/og:description reliably even behind CDN proxies
  htmlLimitedBots: /.*/,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
        ],
      },
      {
        source: '/:all*(svg|jpg|jpeg|png|webp|avif|ico|woff|woff2)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ]
  },
  async redirects() {
    return [
      {
        source: '/account-deletion',
        destination: '/delete-account',
        permanent: true,
      },
      {
        source: '/account/delete',
        destination: '/delete-account',
        permanent: true,
      },
      {
        source: '/privacy/delete-account',
        destination: '/delete-account',
        permanent: true,
      },
      {
        source: '/delete',
        destination: '/delete-account',
        permanent: true,
      },
      {
        source: '/data-deletion',
        destination: '/delete-account',
        permanent: true,
      },
      {
        source: '/merch/returns',
        destination: '/return-policy',
        permanent: true,
      },
      {
        source: '/refund-policy',
        destination: '/return-policy',
        permanent: true,
      },
    ]
  },
  async rewrites() {
    return [
      {
        source: '/google-merchant-feed.xml',
        destination: '/api/merchant-center/feed',
      },
      {
        source: '/products.xml',
        destination: '/api/merchant-center/feed',
      },
      {
        source: '/google:hash([a-zA-Z0-9]+).html',
        destination: '/api/merchant-center/verify?code=:hash',
      },
    ]
  },
}

export default nextConfig
