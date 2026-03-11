import os from 'node:os'
import path from 'node:path'
import { execSync } from 'node:child_process'

/**
 * Constants for the MCP Server Installer (Electron).
 */

// GitHub URLs
export const GITHUB_OWNER = 'Jasuni69'
export const GITHUB_REPO = 'mcp-installer'
export const RELEASES_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`

// Local paths
export const DEFAULT_INSTALL_DIR = path.join(os.homedir(), '.mcp-servers')
export const VERSIONS_FILE = 'versions.json'

// Server definitions
export const SERVERS: Record<string, any> = {
  fabric: {
    label: 'Fabric Core (138+ tools)',
    desc: 'Workspaces, lakehouses, SQL, DAX, notebooks, pipelines, OneLake, Git, CI/CD',
    dir: 'fabric-core',
    run: ['run', 'fabric_mcp_stdio.py'],
    needs_az: true,
  },
  powerbi: {
    label: 'Power BI Modeling',
    desc: 'Live semantic model editing in Power BI Desktop — measures, translations, metadata',
    dir: 'powerbi-modeling',
    run: ['run', 'python', '-m', 'powerbi_modeling_mcp'],
    needs_az: false,
  },
  translation: {
    label: 'Translation Audit',
    desc: 'Scan Power BI reports for untranslated content, PASS/FAIL verdict',
    dir: 'translation-audit',
    run: ['run', 'python', 'server.py'],
    needs_az: false,
  },
  azure_sql: {
    label: 'Azure SQL',
    desc: 'Query, analyze, and manage Azure SQL databases',
    dir: 'azure-sql',
    run: ['run', 'python', '-m', 'azure_sql_mcp'],
    needs_az: true,
  },
}

export const FABRIC_ITEM_SUFFIXES = [
  '.Notebook', '.Lakehouse', '.SemanticModel', '.Report',
  '.DataPipeline', '.Warehouse', '.SQLEndpoint', '.Eventhouse',
  '.Environment', '.KQLDatabase', '.MLModel', '.MLExperiment',
]

export const PREREQ_FIXES: Record<string, [string | null, string | null]> = {
  uv: ['astral-sh.uv', 'https://docs.astral.sh/uv/getting-started/installation/'],
  git: ['Git.Git', 'https://git-scm.com/download/win'],
  azure_cli: ['Microsoft.AzureCLI', 'https://aka.ms/installazurecliwindows'],
  azure_auth: [null, null],
  dotnet9: ['Microsoft.DotNet.Runtime.9', 'https://aka.ms/dotnet/download'],
  odbc_driver: [null, 'https://aka.ms/odbc18'],
}
