/**
 * Manual test script for Brass: Birmingham
 * 
 * Usage:
 * FIRECRAWL_API_KEY=your-key bun run test-brass-birmingham.ts
 */

import { createFirecrawlClient, discoverGameSourcesByName } from './src/index'

async function main() {
  const apiKey = process.env.FIRECRAWL_API_KEY
  
  if (!apiKey) {
    console.error('❌ FIRECRAWL_API_KEY environment variable is required')
    console.error('Usage: FIRECRAWL_API_KEY=your-key bun run test-brass-birmingham.ts')
    process.exit(1)
  }

  console.log('🔍 Testing Firecrawl package with "Brass: Birmingham"\n')

  try {
    const client = createFirecrawlClient({ 
      apiKey,
      fetchFn: globalThis.fetch?.bind(globalThis),
    })

    console.log('⏳ Discovering sources...\n')
    
    const sources = await discoverGameSourcesByName(client, 'Brass: Birmingham')

    console.log('✅ Discovery complete!\n')
    console.log('📊 Results:')
    console.log('─'.repeat(80))
    console.log(`BGG Game URL:      ${sources.bggGameUrl || '(not found)'}`)
    console.log(`Cover Image URL:   ${sources.coverImageUrl || '(not found)'}`)
    console.log(`Publisher Site:    ${sources.publisherSiteUrl || '(not found)'}`)
    console.log(`\nRulebook Candidates: ${sources.rulebookCandidates.length} found`)
    
    if (sources.rulebookCandidates.length > 0) {
      sources.rulebookCandidates.forEach((candidate, index) => {
        console.log(`\n  ${index + 1}. ${candidate.title || 'Untitled'}`)
        console.log(`     URL:        ${candidate.url}`)
        console.log(`     Confidence: ${(candidate.confidence * 100).toFixed(0)}%`)
      })
    }
    
    console.log('\n' + '─'.repeat(80))
    console.log('\n📝 Raw JSON output:\n')
    console.log(JSON.stringify(sources, null, 2))
    
  } catch (error) {
    console.error('❌ Error during discovery:')
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  }
}

main()

