import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Native / large server packages: load them from node_modules at runtime instead of bundling
  serverExternalPackages: ['@huggingface/transformers', 'onnxruntime-node', 'sharp'],
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
}

export default nextConfig
