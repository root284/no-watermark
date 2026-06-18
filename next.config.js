/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allow larger image uploads to the server action / route handler.
  experimental: {
    serverActions: { bodySizeLimit: "25mb" },
  },
};

module.exports = nextConfig;
