import type { NextConfig } from "next";

// Cache Components is left off on purpose: every page here is per-user and per-workspace,
// rendered on request behind auth, so there is no static shell worth prerendering.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
