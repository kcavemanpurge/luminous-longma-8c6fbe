export const initialCategories = [
  { slug: "football", name: "Football", icon: "soccer", displayOrder: 1 },
  { slug: "basketball", name: "Basketball", icon: "basketball", displayOrder: 2 },
  { slug: "tennis", name: "Tennis", icon: "tennis", displayOrder: 3 },
  { slug: "american-football", name: "American Football", icon: "football", displayOrder: 4 },
  { slug: "esports", name: "Esports", icon: "gamepad", displayOrder: 5 }
];

export const initialMatches = [
  {
    categorySlug: "football",
    homeTeam: "Arsenal",
    awayTeam: "Chelsea",
    tournament: "Premier League — Matchday 13",
    status: "live",
    homeScore: 2,
    awayScore: 1,
    matchPeriod: "2nd Half",
    matchClock: "68:14",
    isFeatured: true,
    startTime: new Date(Date.now() - 70 * 60 * 1000),
    markets: [
      {
        name: "Full Time Result (1X2)",
        marketType: "1x2",
        outcomes: [
          { label: "Arsenal", odds: "1.38", outcomeKey: "home" },
          { label: "Draw", odds: "4.50", outcomeKey: "draw" },
          { label: "Chelsea", odds: "7.80", outcomeKey: "away" }
        ]
      },
      {
        name: "Total Goals Over/Under 3.5",
        marketType: "over_under",
        outcomes: [
          { label: "Over 3.5 Goals", odds: "1.72", outcomeKey: "over" },
          { label: "Under 3.5 Goals", odds: "2.10", outcomeKey: "under" }
        ]
      },
      {
        name: "Both Teams To Score",
        marketType: "btts",
        outcomes: [
          { label: "Yes (Settled)", odds: "1.10", outcomeKey: "yes" },
          { label: "No", odds: "6.50", outcomeKey: "no" }
        ]
      }
    ]
  },
  {
    categorySlug: "football",
    homeTeam: "Real Madrid",
    awayTeam: "Barcelona",
    tournament: "La Liga — El Clásico",
    status: "live",
    homeScore: 1,
    awayScore: 1,
    matchPeriod: "1st Half",
    matchClock: "36:40",
    isFeatured: true,
    startTime: new Date(Date.now() - 38 * 60 * 1000),
    markets: [
      {
        name: "Full Time Result (1X2)",
        marketType: "1x2",
        outcomes: [
          { label: "Real Madrid", odds: "2.25", outcomeKey: "home" },
          { label: "Draw", odds: "3.20", outcomeKey: "draw" },
          { label: "Barcelona", odds: "3.10", outcomeKey: "away" }
        ]
      },
      {
        name: "Next Goal (Goal 3)",
        marketType: "next_goal",
        outcomes: [
          { label: "Real Madrid", odds: "1.90", outcomeKey: "home" },
          { label: "No Next Goal", odds: "5.50", outcomeKey: "draw" },
          { label: "Barcelona", odds: "2.30", outcomeKey: "away" }
        ]
      },
      {
        name: "Total Goals Over/Under 3.5",
        marketType: "over_under",
        outcomes: [
          { label: "Over 3.5 Goals", odds: "1.85", outcomeKey: "over" },
          { label: "Under 3.5 Goals", odds: "1.95", outcomeKey: "under" }
        ]
      }
    ]
  },
  {
    categorySlug: "football",
    homeTeam: "Manchester City",
    awayTeam: "Liverpool",
    tournament: "Premier League — Super Sunday",
    status: "upcoming",
    homeScore: 0,
    awayScore: 0,
    matchPeriod: "Scheduled",
    matchClock: "16:30 GMT",
    isFeatured: false,
    startTime: new Date(Date.now() + 2 * 3600 * 1000),
    markets: [
      {
        name: "Match Winner (1X2)",
        marketType: "1x2",
        outcomes: [
          { label: "Manchester City", odds: "2.10", outcomeKey: "home" },
          { label: "Draw", odds: "3.60", outcomeKey: "draw" },
          { label: "Liverpool", odds: "3.40", outcomeKey: "away" }
        ]
      },
      {
        name: "Total Goals Over/Under 2.5",
        marketType: "over_under",
        outcomes: [
          { label: "Over 2.5 Goals", odds: "1.65", outcomeKey: "over" },
          { label: "Under 2.5 Goals", odds: "2.25", outcomeKey: "under" }
        ]
      }
    ]
  },
  {
    categorySlug: "basketball",
    homeTeam: "Boston Celtics",
    awayTeam: "Los Angeles Lakers",
    tournament: "NBA Regular Season",
    status: "live",
    homeScore: 88,
    awayScore: 82,
    matchPeriod: "Q3",
    matchClock: "03:45",
    isFeatured: true,
    startTime: new Date(Date.now() - 95 * 60 * 1000),
    markets: [
      {
        name: "Moneyline (Match Winner)",
        marketType: "moneyline",
        outcomes: [
          { label: "Boston Celtics", odds: "1.45", outcomeKey: "home" },
          { label: "LA Lakers", odds: "2.80", outcomeKey: "away" }
        ]
      },
      {
        name: "Spread (-5.5 / +5.5)",
        marketType: "spread",
        outcomes: [
          { label: "Celtics -5.5", odds: "1.90", outcomeKey: "home" },
          { label: "Lakers +5.5", odds: "1.90", outcomeKey: "away" }
        ]
      },
      {
        name: "Total Points Over/Under 224.5",
        marketType: "over_under",
        outcomes: [
          { label: "Over 224.5", odds: "1.88", outcomeKey: "over" },
          { label: "Under 224.5", odds: "1.92", outcomeKey: "under" }
        ]
      }
    ]
  },
  {
    categorySlug: "basketball",
    homeTeam: "Golden State Warriors",
    awayTeam: "Miami Heat",
    tournament: "NBA Regular Season",
    status: "upcoming",
    homeScore: 0,
    awayScore: 0,
    matchPeriod: "Scheduled",
    matchClock: "20:00 EST",
    isFeatured: false,
    startTime: new Date(Date.now() + 5 * 3600 * 1000),
    markets: [
      {
        name: "Moneyline",
        marketType: "moneyline",
        outcomes: [
          { label: "Golden State Warriors", odds: "1.75", outcomeKey: "home" },
          { label: "Miami Heat", odds: "2.15", outcomeKey: "away" }
        ]
      },
      {
        name: "Spread (-3.5 / +3.5)",
        marketType: "spread",
        outcomes: [
          { label: "Warriors -3.5", odds: "1.91", outcomeKey: "home" },
          { label: "Heat +3.5", odds: "1.89", outcomeKey: "away" }
        ]
      }
    ]
  },
  {
    categorySlug: "tennis",
    homeTeam: "Carlos Alcaraz",
    awayTeam: "Jannik Sinner",
    tournament: "ATP Tour Championship — Final",
    status: "live",
    homeScore: 1, // sets
    awayScore: 1, // sets
    matchPeriod: "Set 3 (4-3)",
    matchClock: "Game 8 (30-15)",
    isFeatured: true,
    startTime: new Date(Date.now() - 140 * 60 * 1000),
    markets: [
      {
        name: "Match Winner",
        marketType: "moneyline",
        outcomes: [
          { label: "Carlos Alcaraz", odds: "1.70", outcomeKey: "home" },
          { label: "Jannik Sinner", odds: "2.15", outcomeKey: "away" }
        ]
      },
      {
        name: "Set 3 Winner",
        marketType: "set_winner",
        outcomes: [
          { label: "Carlos Alcaraz", odds: "1.60", outcomeKey: "home" },
          { label: "Jannik Sinner", odds: "2.35", outcomeKey: "away" }
        ]
      }
    ]
  },
  {
    categorySlug: "american-football",
    homeTeam: "Kansas City Chiefs",
    awayTeam: "San Francisco 49ers",
    tournament: "NFL — Week 12 Headline",
    status: "upcoming",
    homeScore: 0,
    awayScore: 0,
    matchPeriod: "Scheduled",
    matchClock: "Sunday 20:20 EST",
    isFeatured: false,
    startTime: new Date(Date.now() + 18 * 3600 * 1000),
    markets: [
      {
        name: "Moneyline",
        marketType: "moneyline",
        outcomes: [
          { label: "Kansas City Chiefs", odds: "1.80", outcomeKey: "home" },
          { label: "San Francisco 49ers", odds: "2.05", outcomeKey: "away" }
        ]
      },
      {
        name: "Point Spread (-2.5 / +2.5)",
        marketType: "spread",
        outcomes: [
          { label: "Chiefs -2.5", odds: "1.92", outcomeKey: "home" },
          { label: "49ers +2.5", odds: "1.88", outcomeKey: "away" }
        ]
      }
    ]
  },
  {
    categorySlug: "esports",
    homeTeam: "FaZe Clan",
    awayTeam: "Natus Vincere",
    tournament: "CS2 Major Championship",
    status: "live",
    homeScore: 1, // maps
    awayScore: 0, // maps
    matchPeriod: "Map 2 (Inferno)",
    matchClock: "Round 21 (11-9)",
    isFeatured: false,
    startTime: new Date(Date.now() - 55 * 60 * 1000),
    markets: [
      {
        name: "Match Winner (Series)",
        marketType: "moneyline",
        outcomes: [
          { label: "FaZe Clan", odds: "1.28", outcomeKey: "home" },
          { label: "Natus Vincere", odds: "3.75", outcomeKey: "away" }
        ]
      },
      {
        name: "Map 2 Winner",
        marketType: "map_winner",
        outcomes: [
          { label: "FaZe Clan", odds: "1.55", outcomeKey: "home" },
          { label: "Natus Vincere", odds: "2.45", outcomeKey: "away" }
        ]
      }
    ]
  }
];
