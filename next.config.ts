import type { NextConfig } from "next";

// The GitHub Actions staging deploy rsyncs `.next/standalone` to a server and
// runs it with node, so it needs standalone output. Vercel builds its own
// output and fails on the standalone trace (missing next-server.js.nft.json),
// so the option is left off there. Vercel sets VERCEL=1 during its builds.
const nextConfig: NextConfig = {
  // On Vercel the image optimiser is metered, and once the plan's quota is used
  // every /_next/image request answers 402, which leaves each photo blank. The
  // pictures are already sized for the web, so there they are served straight
  // from /public. The self-hosted build keeps the optimiser.
  ...(process.env.VERCEL ? { images: { unoptimized: true } } : {}),
  // The firm's dashboard used to live at /dashboard. Old bookmarks and emailed links
  // keep working.
  async redirects() {
    return [
      { source: "/dashboard", destination: "/admin", permanent: true },
      { source: "/dashboard/:path*", destination: "/admin/:path*", permanent: true },
    ];
  },
  ...(process.env.VERCEL ? {} : { output: "standalone" as const }),
};

export default nextConfig;
