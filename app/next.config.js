/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  webpack: (config) => {
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false, path: false, os: false, crypto: false,
    };
    return config;
  },

  // Security + Actions CORS headers
  async headers() {
    return [
      // Solana Actions endpoint — must allow all origins for Blinks
      {
        source: "/api/action/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin",  value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET,POST,OPTIONS" },
          { key: "Access-Control-Allow-Headers", value: "Content-Type,Authorization,Accept-Encoding" },
          { key: "X-Action-Version",             value: "1" },
          { key: "X-Blockchain-Ids",             value: "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1" },
        ],
      },
      // Rest of app — tighter security
      {
        source: "/((?!api/action).*)",
        headers: [
          { key: "X-Frame-Options",       value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy",        value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },

  // Proxy /api/yields to helius listener (avoids CORS in browser)
  async rewrites() {
    return [
      {
        source:      "/api/listener/:path*",
        destination: `${process.env.LISTENER_URL ?? "http://localhost:3001"}/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;
