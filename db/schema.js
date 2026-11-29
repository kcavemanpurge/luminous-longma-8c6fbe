import { pgTable, serial, text, timestamp, integer, numeric, boolean } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial().primaryKey(),
  username: text().notNull().unique(),
  email: text().notNull().unique(),
  balance: numeric({ precision: 12, scale: 2 }).notNull().default("1000.00"),
  currency: text().notNull().default("USD"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const categories = pgTable("categories", {
  id: serial().primaryKey(),
  slug: text().notNull().unique(),
  name: text().notNull(),
  icon: text().notNull(),
  displayOrder: integer("display_order").notNull().default(0),
});

export const matches = pgTable("matches", {
  id: serial().primaryKey(),
  categoryId: integer("category_id").notNull().references(() => categories.id),
  homeTeam: text("home_team").notNull(),
  awayTeam: text("away_team").notNull(),
  tournament: text().notNull(),
  status: text().notNull().default("upcoming"), // 'upcoming', 'live', 'settled', 'cancelled'
  homeScore: integer("home_score").notNull().default(0),
  awayScore: integer("away_score").notNull().default(0),
  matchPeriod: text("match_period").notNull().default("Scheduled"), // '1st Half', '2nd Half', 'Q3', 'Full Time', etc.
  matchClock: text("match_clock").notNull().default("00:00"),
  isFeatured: boolean("is_featured").notNull().default(false),
  startTime: timestamp("start_time").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const markets = pgTable("markets", {
  id: serial().primaryKey(),
  matchId: integer("match_id").notNull().references(() => matches.id),
  name: text().notNull(), // 'Full Time Result', 'Total Goals Over/Under', 'Both Teams to Score', 'Spread'
  marketType: text("market_type").notNull().default("1x2"), // '1x2', 'over_under', 'btts', 'spread'
  status: text().notNull().default("open"), // 'open', 'suspended', 'closed'
});

export const marketOutcomes = pgTable("market_outcomes", {
  id: serial().primaryKey(),
  marketId: integer("market_id").notNull().references(() => markets.id),
  label: text().notNull(), // e.g. "Arsenal", "Draw", "Chelsea", "Over 2.5", "Under 2.5"
  odds: numeric({ precision: 8, scale: 2 }).notNull(), // e.g. "1.95"
  outcomeKey: text("outcome_key").notNull(), // 'home', 'draw', 'away', 'over', 'under', 'yes', 'no'
  isWinner: boolean("is_winner"),
  status: text().notNull().default("open"), // 'open', 'won', 'lost', 'void'
});

export const bets = pgTable("bets", {
  id: serial().primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  matchId: integer("match_id").notNull().references(() => matches.id),
  marketOutcomeId: integer("market_outcome_id").notNull().references(() => marketOutcomes.id),
  betType: text("bet_type").notNull().default("single"), // 'single', 'parlay'
  stake: numeric({ precision: 10, scale: 2 }).notNull(),
  odds: numeric({ precision: 8, scale: 2 }).notNull(),
  potentialPayout: numeric("potential_payout", { precision: 10, scale: 2 }).notNull(),
  status: text().notNull().default("pending"), // 'pending', 'won', 'lost', 'cashed_out', 'cancelled'
  cashOutOffer: numeric("cash_out_offer", { precision: 10, scale: 2 }),
  cashedOutAmount: numeric("cashed_out_amount", { precision: 10, scale: 2 }),
  placedAt: timestamp("placed_at").defaultNow(),
  settledAt: timestamp("settled_at"),
});

export const transactions = pgTable("transactions", {
  id: serial().primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  type: text().notNull(), // 'deposit', 'withdrawal', 'bet_placed', 'bet_payout', 'bet_cashout'
  amount: numeric({ precision: 10, scale: 2 }).notNull(),
  balanceAfter: numeric("balance_after", { precision: 12, scale: 2 }).notNull(),
  description: text().notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});
