import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['@electric-sql/pglite', 'pg', 'bcryptjs'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
