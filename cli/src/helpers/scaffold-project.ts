import { Dialect, Orm } from "@/cli/index.js"
import { buildInstallerMap, InstallerMap, Provider } from "@/installers/index.js"
import { getUserPkgManager } from "@/utils/get-user-pkg-manager.js"
import path from "path"
import { installBaseTemplate } from "./install-base-template.js"
import { installPackages } from "./install-packages.js"
import { configureWranglerDev } from "./configure-wrangler-dev.js"

interface ScaffoldProjectOptions {
  projectName: string
  orm: Orm
  dialect: Dialect
  installers: InstallerMap
  databaseProvider: Provider
  useCloudflareApi: boolean
}

export const scaffoldProject = async ({
  databaseProvider,
  projectName,
  installers,
  orm,
  useCloudflareApi,
}: ScaffoldProjectOptions) => {
  const projectDir = path.resolve(process.cwd(), projectName)
  const pkgManager = getUserPkgManager()

  await installBaseTemplate({
    projectDir,
    pkgManager,
    noInstall: false,
    installers,
    projectName,
    databaseProvider,
    useCloudflareApi,
  })

  installPackages({
    projectDir,
    pkgManager,
    noInstall: false,
    installers,
    projectName,
    databaseProvider,
    useCloudflareApi,
  })

  if (useCloudflareApi) {
    configureWranglerDev({
      projectDir,
      pkgManager,
    })
  }

  return projectDir
}
