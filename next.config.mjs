import withSerwistInit from '@serwist/next';

const withSerwist = withSerwistInit({
    swSrc: 'src/app/sw.ts',
    swDest: 'public/sw.js',
    // The service worker only matters in production builds; in dev it would cache stale chunks.
    disable: process.env.NODE_ENV === 'development',
});

/** @type {import('next').NextConfig} */
const nextConfig = {
    // QA builds use a separate folder so they don't clobber a running `pnpm dev`.
    distDir: process.env.NEXT_DIST_DIR || '.next',
    experimental: {
        // Supabase client and QR libs are plain JS; nothing to externalise.
    },
};

export default withSerwist(nextConfig);
