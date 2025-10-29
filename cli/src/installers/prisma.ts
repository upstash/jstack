import fs from "fs-extra"
import path from "path"
import { type PackageJson } from "type-fest"

import { PKG_ROOT } from "@/constants.js"
import { addPackageDependency } from "@/utils/add-package-dep.js"
import { Installer } from "./index.js"

export const prismaInstaller: Installer = ({ projectDir }) => {
  // Add Prisma CLI as a dev dependency and Prisma Client as a dependency
  addPackageDependency({
    projectDir,
    dependencies: ["prisma"],
    devDependencies: true,
  })
  // Add Prisma Accelerate for Edge support
  addPackageDependency({
    projectDir,
    dependencies: ["@prisma/extension-accelerate"],
    devDependencies: false,
  })
  addPackageDependency({
    projectDir,
    dependencies: ["@prisma/client"],
    devDependencies: false,
  })

  const extrasDir = path.join(PKG_ROOT, "template/extras")

  // Copy .env template
  const envSrc = path.join(extrasDir, "config/_env-prisma")
  const envDest = path.join(projectDir, ".env")

  // Copy Prisma schema
  const schemaSrc = path.join(extrasDir, "config/schema.prisma")
  const schemaDest = path.join(projectDir, "prisma/schema.prisma")

  // Copy Prisma client helper
  const clientSrc = path.join(extrasDir, "src/lib/prisma.ts")
  const clientDest = path.join(projectDir, "src/lib/prisma.ts")

  fs.ensureDirSync(path.dirname(envDest))
  fs.ensureDirSync(path.dirname(schemaDest))
  fs.ensureDirSync(path.dirname(clientDest))

  fs.copySync(envSrc, envDest)
  fs.copySync(schemaSrc, schemaDest)
  fs.copySync(clientSrc, clientDest)
  // Copy JStack middleware for Prisma
  const jstackSrc = path.join(extrasDir, "src/server/jstack/prisma.ts")
  const jstackDest = path.join(projectDir, "src/server/jstack.ts")
  fs.ensureDirSync(path.dirname(jstackDest))
  fs.copySync(jstackSrc, jstackDest)

  // Update package.json scripts
  const pkgJsonPath = path.join(projectDir, "package.json")
  const pkgJson = fs.readJSONSync(pkgJsonPath) as PackageJson
  pkgJson.scripts = {
    ...pkgJson.scripts,
    "prisma:migrate": "prisma migrate dev",
    "prisma:generate": "prisma generate --no-engine",
  }
  fs.writeJSONSync(pkgJsonPath, pkgJson, { spaces: 2 })
}
