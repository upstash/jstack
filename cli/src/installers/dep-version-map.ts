/*
 * This maps the necessary packages to a version.
 * This improves performance significantly over fetching it from the npm registry.
 */
export const dependencyVersionMap = {
  // neon
  "@neondatabase/serverless": "*",

  // vercel postgres
  "@vercel/postgres": "*",

  // Drizzle
  "drizzle-kit": "*",
  "drizzle-orm": "*",
  "eslint-plugin-drizzle": "*",
  "@planetscale/database": "*",
  postgres: "*",

  // TailwindCSS
  tailwindcss: "*",
  postcss: "*",
  prettier: "*",
  "prettier-plugin-tailwindcss": "*",

  // Prisma
  prisma: "*",
  "@prisma/client": "*",
  "@prisma/extension-accelerate": "*",
} as const
export type AvailableDependencies = keyof typeof dependencyVersionMap
