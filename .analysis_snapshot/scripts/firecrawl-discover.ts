#!/usr/bin/env bun

import fs from 'fs'
import path from 'path'

import { createFirecrawlClient, discoverGameSourcesByName } from '@magister/firecrawl'

function loadApiKey(): string {
  if (process.env.FIRECRAWL_API_KEY) {
    return process.env.FIRECRAWL_API_KEY
  }

  const envPath = path.join(process.cwd(), '.env.local')
  if (!fs.existsSync(envPath)) {
    throw new Error('FIRECRAWL_API_KEY not set and .env.local not found')
  }

  const content = fs.readFileSync(envPath, 'utf8')
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const [key, ...rest] = trimmed.split('=')
    if (key === 'FIRECRAWL_API_KEY') {
      const value = rest.join('=').trim()
      if (value) {
        process.env.FIRECRAWL_API_KEY = value
        return value
      }
    }
  }

  throw new Error('FIRECRAWL_API_KEY not set; add it to .env.local')
}

async function main() {
  const name = process.argv.slice(2).join(' ').trim()
  if (!name) {
    console.error('Usage: bun scripts/firecrawl-discover.ts "<game name>"')
    process.exit(1)
  }

  const apiKey = loadApiKey()
  const client = createFirecrawlClient({ apiKey, fetchFn: fetch })

  const result = await discoverGameSourcesByName(client, name)
  console.log(JSON.stringify({ input: name, result }, null, 2))
}

main().catch((error) => {
  console.error('Firecrawl discovery failed:')
  console.error(error)
  process.exit(1)
})
