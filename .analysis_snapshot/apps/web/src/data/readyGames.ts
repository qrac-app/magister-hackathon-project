export type ReadyGame = {
  id: string
  title: string
  editionLabel: string
  coverImage: string
  publisher: string
  synopsis: string
}

/**
 * TODO(convex): Replace this stub with a query that reads from the Convex
 * `gameEditions` + `gameTitles` collections once F001–F003 ship.
 */
export function useReadyGamesStub(): {
  games: ReadyGame[]
  defaultGame: ReadyGame
} {
  const games: ReadyGame[] = [
    {
      id: 'carcassonne-base',
      title: 'Carcassonne',
      editionLabel: 'Base Edition (2020 rules)',
      coverImage:
        'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?auto=format&fit=crop&w=900&q=80',
      publisher: 'Hans im Glück',
      synopsis:
        'Tile-placement classic where players build medieval landscapes. This edition includes river and abbot modules.',
    },
    {
      id: 'wingspan-base',
      title: 'Wingspan',
      editionLabel: 'Base Edition (Second printing)',
      coverImage:
        'https://images.unsplash.com/photo-1508614589041-895b88991e3e?auto=format&fit=crop&w=900&q=80',
      publisher: 'Stonemaier Games',
      synopsis:
        'Engine-building game about attracting birds to your wildlife preserves. Uses 2023 rules reference.',
    },
  ]

  return {
    games,
    defaultGame: games[0],
  }
}

