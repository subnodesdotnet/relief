/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Static export: `next build` writes plain HTML/JS/CSS to ./out.
  // Nginx serves that directory directly — no Node process on the server.
  output: "export",
  images: { unoptimized: true },
  // Security headers are set by Nginx (snippets/security-headers.conf),
  // because next.config headers() has no effect on a static export.
};

export default nextConfig;
