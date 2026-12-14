import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone',
  // PGlite ships WASM + data files it loads from its own package directory.
  serverExternalPackages: ['@electric-sql/pglite'],
  // Migrations are read from disk at runtime (embedded DB / DB_MIGRATE_ON_START).
  outputFileTracingIncludes: { '/**': ['./drizzle/**/*'] },
};

export default nextConfig;
