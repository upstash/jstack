import fs from "fs-extra"
import path from "path"
import sortPackageJson from "sort-package-json"
import { type PackageJson } from "type-fest"

import { type PackageManager } from "@/utils/get-user-pkg-manager.js"

const MPROCS_VERSION = "^0.6.3"

type ConfigureWranglerDevOptions = {
  projectDir: string
  pkgManager: PackageManager
}

const getScriptCommand = (pkgManager: PackageManager, script: string) => {
  switch (pkgManager) {
    case "npm":
      return `npm run ${script}`
    case "pnpm":
      return `pnpm run ${script}`
    case "bun":
      return `bun run ${script}`
    case "yarn":
      return `yarn ${script}`
    default:
      return `npm run ${script}`
  }
}

export const configureWranglerDev = ({ projectDir, pkgManager }: ConfigureWranglerDevOptions) => {
  const packageJsonPath = path.join(projectDir, "package.json")
  const packageJson = fs.readJSONSync(packageJsonPath) as PackageJson

  const scripts = packageJson.scripts ?? {}

  if (!scripts["dev:next"]) {
    scripts["dev:next"] = "next dev"
  }

  scripts["dev:worker"] = "wrangler dev"
  scripts.dev = "mprocs"

  packageJson.scripts = scripts

  const devDependencies = packageJson.devDependencies ?? {}
  if (!devDependencies.mprocs) {
    devDependencies.mprocs = MPROCS_VERSION
  }

  packageJson.devDependencies = devDependencies

  const sortedPackageJson = sortPackageJson(packageJson)

  fs.writeJSONSync(packageJsonPath, sortedPackageJson, {
    spaces: 2,
  })

  const mprocsFileContent = [
    "procs:",
    "  next:",
    `    shell: \"${getScriptCommand(pkgManager, "dev:next")}\"`,
    "  worker:",
    `    shell: \"${getScriptCommand(pkgManager, "dev:worker")}\"`,
    "",
  ].join("\n")

  const mprocsPath = path.join(projectDir, "mprocs.yaml")
  fs.writeFileSync(mprocsPath, `${mprocsFileContent}\n`)
}
