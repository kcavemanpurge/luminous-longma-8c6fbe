CREATE TABLE "bets" (
	"id" serial PRIMARY KEY,
	"user_id" integer NOT NULL,
	"match_id" integer NOT NULL,
	"market_outcome_id" integer NOT NULL,
	"bet_type" text DEFAULT 'single' NOT NULL,
	"stake" numeric(10,2) NOT NULL,
	"odds" numeric(8,2) NOT NULL,
	"potential_payout" numeric(10,2) NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"cash_out_offer" numeric(10,2),
	"cashed_out_amount" numeric(10,2),
	"placed_at" timestamp DEFAULT now(),
	"settled_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" serial PRIMARY KEY,
	"slug" text NOT NULL UNIQUE,
	"name" text NOT NULL,
	"icon" text NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "market_outcomes" (
	"id" serial PRIMARY KEY,
	"market_id" integer NOT NULL,
	"label" text NOT NULL,
	"odds" numeric(8,2) NOT NULL,
	"outcome_key" text NOT NULL,
	"is_winner" boolean,
	"status" text DEFAULT 'open' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "markets" (
	"id" serial PRIMARY KEY,
	"match_id" integer NOT NULL,
	"name" text NOT NULL,
	"market_type" text DEFAULT '1x2' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "matches" (
	"id" serial PRIMARY KEY,
	"category_id" integer NOT NULL,
	"home_team" text NOT NULL,
	"away_team" text NOT NULL,
	"tournament" text NOT NULL,
	"status" text DEFAULT 'upcoming' NOT NULL,
	"home_score" integer DEFAULT 0 NOT NULL,
	"away_score" integer DEFAULT 0 NOT NULL,
	"match_period" text DEFAULT 'Scheduled' NOT NULL,
	"match_clock" text DEFAULT '00:00' NOT NULL,
	"is_featured" boolean DEFAULT false NOT NULL,
	"start_time" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" serial PRIMARY KEY,
	"user_id" integer NOT NULL,
	"type" text NOT NULL,
	"amount" numeric(10,2) NOT NULL,
	"balance_after" numeric(12,2) NOT NULL,
	"description" text NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY,
	"username" text NOT NULL UNIQUE,
	"email" text NOT NULL UNIQUE,
	"balance" numeric(12,2) DEFAULT '1000.00' NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "bets" ADD CONSTRAINT "bets_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "bets" ADD CONSTRAINT "bets_match_id_matches_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id");--> statement-breakpoint
ALTER TABLE "bets" ADD CONSTRAINT "bets_market_outcome_id_market_outcomes_id_fkey" FOREIGN KEY ("market_outcome_id") REFERENCES "market_outcomes"("id");--> statement-breakpoint
ALTER TABLE "market_outcomes" ADD CONSTRAINT "market_outcomes_market_id_markets_id_fkey" FOREIGN KEY ("market_id") REFERENCES "markets"("id");--> statement-breakpoint
ALTER TABLE "markets" ADD CONSTRAINT "markets_match_id_matches_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id");--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_category_id_categories_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id");