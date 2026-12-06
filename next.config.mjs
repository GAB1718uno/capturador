import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["sharp", "@libsql/client"],
  allowedDevOrigins: ["192.168.100.118"],
  turbopack: {
    root: projectRoot,
  },
};

export default nextConfig;
