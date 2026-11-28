/** @type {import('next').NextConfig} */
const isGhPages = process.env.DEPLOY_TARGET === "gh-pages";

const nextConfig = {
  reactStrictMode: true,
  output: isGhPages ? "export" : undefined,
  basePath: isGhPages ? "/kcut-studio-pro" : "",
  assetPrefix: isGhPages ? "/kcut-studio-pro/" : undefined,
  images: { unoptimized: true },
  webpack: (config) => {
    config.resolve.fallback = { fs: false, path: false };
    return config;
  },
  async headers() {
    if (isGhPages) return [];
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
        ],
      },
    ];
  },
};

export default nextConfig;
