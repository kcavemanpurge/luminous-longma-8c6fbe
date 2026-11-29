import { createServer } from "node:http";
import express from "express";
import cors from "cors";
import { WebSocketServer } from "ws";
import { db } from "../../db/index.js";
import * as schema from "../../db/schema.js";
import { eq, desc, and, sql } from "drizzle-orm";
import { initialCategories, initialMatches } from "./seed-data.mjs";

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static("public"));

// In-memory runtime mirror for instant low-latency real-time ticks & fallback
let runtimeState = {
  initialized: false,
  user: {
    id: 1,
    username: "DemoTrader",
    email: "trader@apex.exchange",
    balance: "1250.00",
    currency: "USD",
  },
  categories: JSON.parse(JSON.stringify(initialCategories)),
  matches: JSON.parse(JSON.stringify(initialMatches)).map((m, idx) => ({
    id: idx + 1,
    categoryId: m.categorySlug === "football" ? 1 : m.categorySlug === "basketball" ? 2 : m.categorySlug === "tennis" ? 3 : m.categorySlug === "american-football" ? 4 : 5,
    ...m,
    markets: m.markets.map((mk, mkIdx) => ({
      id: (idx + 1) * 100 + mkIdx + 1,
      matchId: idx + 1,
      name: mk.name,
      marketType: mk.marketType,
      status: "open",
      outcomes: mk.outcomes.map((oc, ocIdx) => ({
        id: (idx + 1) * 1000 + (mkIdx + 1) * 10 + ocIdx + 1,
        marketId: (idx + 1) * 100 + mkIdx + 1,
        label: oc.label,
        odds: oc.odds,
        outcomeKey: oc.outcomeKey,
        status: "open",
        isWinner: null,
      }))
    }))
  })),
  bets: [
    {
      id: 901,
      userId: 1,
      matchId: 1,
      matchSummary: "Arsenal vs Chelsea",
      tournament: "Premier League",
      marketName: "Full Time Result (1X2)",
      outcomeLabel: "Arsenal",
      outcomeKey: "home",
      betType: "single",
      stake: "50.00",
      odds: "1.45",
      potentialPayout: "72.50",
      status: "pending",
      cashOutOffer: "64.20",
      placedAt: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
    },
    {
      id: 902,
      userId: 1,
      matchId: 4,
      matchSummary: "Boston Celtics vs LA Lakers",
      tournament: "NBA Regular Season",
      marketName: "Moneyline (Match Winner)",
      outcomeLabel: "Boston Celtics",
      outcomeKey: "home",
      betType: "single",
      stake: "100.00",
      odds: "1.52",
      potentialPayout: "152.00",
      status: "pending",
      cashOutOffer: "115.80",
      placedAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    }
  ],
  transactions: [
    {
      id: 101,
      userId: 1,
      type: "deposit",
      amount: "1400.00",
      balanceAfter: "1400.00",
      description: "Initial Bankroll Deposit",
      createdAt: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
    },
    {
      id: 102,
      userId: 1,
      type: "bet_placed",
      amount: "-50.00",
      balanceAfter: "1350.00",
      description: "Wager on Arsenal vs Chelsea (Arsenal to Win @ 1.45)",
      createdAt: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
    },
    {
      id: 103,
      userId: 1,
      type: "bet_placed",
      amount: "-100.00",
      balanceAfter: "1250.00",
      description: "Wager on Celtics vs Lakers (Celtics to Win @ 1.52)",
      createdAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    }
  ]
};

// Try to initialize / sync with Netlify Database
async function initDatabaseIfNeeded() {
  if (runtimeState.initialized) return;
  try {
    const existingUsers = await db.select().from(schema.users).limit(1);
    if (!existingUsers || existingUsers.length === 0) {
      const [u] = await db.insert(schema.users).values({
        username: "DemoTrader",
        email: "trader@apex.exchange",
        balance: "1250.00",
        currency: "USD",
      }).returning();
      if (u) runtimeState.user.id = u.id;

      // Seed categories
      for (const cat of initialCategories) {
        await db.insert(schema.categories).values(cat).onConflictDoNothing();
      }
    } else {
      runtimeState.user.id = existingUsers[0].id;
      runtimeState.user.balance = existingUsers[0].balance.toString();
    }
    runtimeState.initialized = true;
    console.log("Database initialized and connected successfully.");
  } catch (err) {
    // Database might be provisioning on initial deploy preview
    console.log("Netlify Database init fallback mode active:", err.message);
    runtimeState.initialized = true;
  }
}

// REST Endpoints
app.get("/api/health", (req, res) => {
  res.json({
    status: "healthy",
    service: "Apex Wagering Engine API",
    version: "2.4.0",
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/user", async (req, res) => {
  await initDatabaseIfNeeded();
  try {
    const userRes = await db.select().from(schema.users).where(eq(schema.users.id, runtimeState.user.id)).limit(1);
    if (userRes && userRes.length > 0) {
      runtimeState.user.balance = userRes[0].balance.toString();
    }
  } catch (e) {
    // fallback to memory
  }

  const activeBetsCount = runtimeState.bets.filter(b => b.status === "pending").length;
  const wonBetsCount = runtimeState.bets.filter(b => b.status === "won").length;

  res.json({
    ...runtimeState.user,
    activeBetsCount,
    wonBetsCount,
  });
});

app.post("/api/user/deposit", async (req, res) => {
  const { amount } = req.body;
  const numAmount = parseFloat(amount);
  if (isNaN(numAmount) || numAmount <= 0) {
    return res.status(400).json({ error: "Invalid deposit amount" });
  }

  const newBalance = (parseFloat(runtimeState.user.balance) + numAmount).toFixed(2);
  runtimeState.user.balance = newBalance;

  const tx = {
    id: Date.now(),
    userId: runtimeState.user.id,
    type: "deposit",
    amount: numAmount.toFixed(2),
    balanceAfter: newBalance,
    description: `Instant Card/Crypto Deposit (+$${numAmount.toFixed(2)})`,
    createdAt: new Date().toISOString(),
  };
  runtimeState.transactions.unshift(tx);

  try {
    await db.update(schema.users).set({ balance: newBalance }).where(eq(schema.users.id, runtimeState.user.id));
    await db.insert(schema.transactions).values({
      userId: runtimeState.user.id,
      type: "deposit",
      amount: numAmount.toFixed(2),
      balanceAfter: newBalance,
      description: tx.description,
    });
  } catch (e) {
    // synced in runtime state
  }

  broadcast({
    type: "BALANCE_UPDATED",
    balance: newBalance,
    transaction: tx,
  });

  res.json({
    success: true,
    balance: newBalance,
    transaction: tx,
  });
});

app.post("/api/user/withdraw", async (req, res) => {
  const { amount } = req.body;
  const numAmount = parseFloat(amount);
  if (isNaN(numAmount) || numAmount <= 0) {
    return res.status(400).json({ error: "Invalid withdrawal amount" });
  }

  const currentBal = parseFloat(runtimeState.user.balance);
  if (numAmount > currentBal) {
    return res.status(400).json({ error: "Insufficient balance for withdrawal" });
  }

  const newBalance = (currentBal - numAmount).toFixed(2);
  runtimeState.user.balance = newBalance;

  const tx = {
    id: Date.now(),
    userId: runtimeState.user.id,
    type: "withdrawal",
    amount: `-${numAmount.toFixed(2)}`,
    balanceAfter: newBalance,
    description: `Express Bank Wire Payout (-$${numAmount.toFixed(2)})`,
    createdAt: new Date().toISOString(),
  };
  runtimeState.transactions.unshift(tx);

  try {
    await db.update(schema.users).set({ balance: newBalance }).where(eq(schema.users.id, runtimeState.user.id));
    await db.insert(schema.transactions).values({
      userId: runtimeState.user.id,
      type: "withdrawal",
      amount: `-${numAmount.toFixed(2)}`,
      balanceAfter: newBalance,
      description: tx.description,
    });
  } catch (e) {
    // fallback
  }

  broadcast({
    type: "BALANCE_UPDATED",
    balance: newBalance,
    transaction: tx,
  });

  res.json({
    success: true,
    balance: newBalance,
    transaction: tx,
  });
});

app.get("/api/categories", (req, res) => {
  const catsWithCounts = runtimeState.categories.map(c => {
    const categoryMatches = runtimeState.matches.filter(m => m.categorySlug === c.slug);
    const liveCount = categoryMatches.filter(m => m.status === "live").length;
    const upcomingCount = categoryMatches.filter(m => m.status === "upcoming").length;
    return {
      ...c,
      liveCount,
      upcomingCount,
      totalCount: categoryMatches.length,
    };
  });
  res.json(catsWithCounts);
});

app.get("/api/matches", (req, res) => {
  const { category, status, featured } = req.query;
  let filtered = [...runtimeState.matches];

  if (category && category !== "all") {
    filtered = filtered.filter(m => m.categorySlug === category);
  }
  if (status && status !== "all") {
    filtered = filtered.filter(m => m.status === status);
  }
  if (featured === "true") {
    filtered = filtered.filter(m => m.isFeatured);
  }

  res.json(filtered);
});

app.get("/api/matches/:id", (req, res) => {
  const matchId = parseInt(req.params.id, 10);
  const match = runtimeState.matches.find(m => m.id === matchId);
  if (!match) {
    return res.status(404).json({ error: "Match not found" });
  }
  res.json(match);
});

app.post("/api/bets/place", async (req, res) => {
  const { bets: newBetsList, betType = "single" } = req.body;
  if (!Array.isArray(newBetsList) || newBetsList.length === 0) {
    return res.status(400).json({ error: "No bets provided" });
  }

  let totalStake = 0;
  for (const b of newBetsList) {
    const stake = parseFloat(b.stake);
    if (isNaN(stake) || stake <= 0) {
      return res.status(400).json({ error: `Invalid stake: ${b.stake}` });
    }
    totalStake += stake;
  }

  const currentBal = parseFloat(runtimeState.user.balance);
  if (totalStake > currentBal) {
    return res.status(400).json({ error: `Insufficient balance ($${currentBal.toFixed(2)}) for total stake ($${totalStake.toFixed(2)})` });
  }

  const placedBets = [];
  const newBalance = (currentBal - totalStake).toFixed(2);
  runtimeState.user.balance = newBalance;

  for (const item of newBetsList) {
    const stake = parseFloat(item.stake);
    const odds = parseFloat(item.odds);
    const potentialPayout = (stake * odds).toFixed(2);
    const match = runtimeState.matches.find(m => m.id === item.matchId);

    const betRecord = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      userId: runtimeState.user.id,
      matchId: item.matchId,
      matchSummary: match ? `${match.homeTeam} vs ${match.awayTeam}` : "Sports Match",
      tournament: match ? match.tournament : "Official Fixture",
      marketName: item.marketName || "Match Outcome",
      outcomeLabel: item.outcomeLabel,
      outcomeKey: item.outcomeKey,
      betType,
      stake: stake.toFixed(2),
      odds: odds.toFixed(2),
      potentialPayout,
      status: "pending",
      cashOutOffer: (stake * 0.92).toFixed(2),
      placedAt: new Date().toISOString(),
    };

    runtimeState.bets.unshift(betRecord);
    placedBets.push(betRecord);

    const tx = {
      id: Date.now() + Math.floor(Math.random() * 5000),
      userId: runtimeState.user.id,
      type: "bet_placed",
      amount: `-${stake.toFixed(2)}`,
      balanceAfter: newBalance,
      description: `Wager on ${betRecord.matchSummary} (${item.outcomeLabel} @ ${odds.toFixed(2)})`,
      createdAt: new Date().toISOString(),
    };
    runtimeState.transactions.unshift(tx);
  }

  try {
    await db.update(schema.users).set({ balance: newBalance }).where(eq(schema.users.id, runtimeState.user.id));
  } catch (e) {
    // logged
  }

  broadcast({
    type: "BET_CONFIRMED",
    bets: placedBets,
    newBalance,
  });

  res.json({
    success: true,
    bets: placedBets,
    newBalance,
  });
});

app.get("/api/bets/my-bets", (req, res) => {
  res.json(runtimeState.bets);
});

app.post("/api/bets/:id/cashout", async (req, res) => {
  const betId = parseInt(req.params.id, 10);
  const betIndex = runtimeState.bets.findIndex(b => b.id === betId);
  if (betIndex === -1) {
    return res.status(404).json({ error: "Bet ticket not found" });
  }

  const bet = runtimeState.bets[betIndex];
  if (bet.status !== "pending") {
    return res.status(400).json({ error: `Bet is already ${bet.status}` });
  }

  const cashOutAmount = parseFloat(bet.cashOutOffer || (parseFloat(bet.stake) * 0.88).toFixed(2));
  const newBalance = (parseFloat(runtimeState.user.balance) + cashOutAmount).toFixed(2);
  runtimeState.user.balance = newBalance;

  bet.status = "cashed_out";
  bet.cashedOutAmount = cashOutAmount.toFixed(2);
  bet.settledAt = new Date().toISOString();

  const tx = {
    id: Date.now(),
    userId: runtimeState.user.id,
    type: "bet_cashout",
    amount: `+${cashOutAmount.toFixed(2)}`,
    balanceAfter: newBalance,
    description: `Early Cash Out on ${bet.matchSummary} (+$${cashOutAmount.toFixed(2)})`,
    createdAt: new Date().toISOString(),
  };
  runtimeState.transactions.unshift(tx);

  try {
    await db.update(schema.users).set({ balance: newBalance }).where(eq(schema.users.id, runtimeState.user.id));
  } catch (e) {
    // fallback
  }

  broadcast({
    type: "BET_CASHED_OUT",
    bet,
    newBalance,
  });

  res.json({
    success: true,
    bet,
    newBalance,
  });
});

app.get("/api/transactions", (req, res) => {
  res.json(runtimeState.transactions);
});

// Admin / Demo Simulation Endpoints
app.post("/api/admin/simulate-event", async (req, res) => {
  const { action, matchId, team, newHomeScore, newAwayScore } = req.body;
  const match = runtimeState.matches.find(m => m.id === parseInt(matchId, 10));
  if (!match) {
    return res.status(404).json({ error: "Match not found" });
  }

  if (action === "goal") {
    if (team === "home") match.homeScore += 1;
    else if (team === "away") match.awayScore += 1;
    else {
      match.homeScore = newHomeScore !== undefined ? newHomeScore : match.homeScore + 1;
    }

    // Adjust odds dynamically
    match.markets.forEach(mk => {
      mk.outcomes.forEach(oc => {
        const current = parseFloat(oc.odds);
        if (oc.outcomeKey === (team || "home")) {
          oc.odds = Math.max(1.05, current * 0.75).toFixed(2);
        } else if (oc.outcomeKey === "draw") {
          oc.odds = (current * 1.15).toFixed(2);
        } else {
          oc.odds = (current * 1.45).toFixed(2);
        }
      });
    });

    // Update cashout offers on affected pending bets
    runtimeState.bets.forEach(b => {
      if (b.matchId === match.id && b.status === "pending") {
        if (b.outcomeKey === (team || "home")) {
          b.cashOutOffer = (parseFloat(b.potentialPayout) * 0.85).toFixed(2);
        } else {
          b.cashOutOffer = (parseFloat(b.stake) * 0.35).toFixed(2);
        }
      }
    });

    broadcast({
      type: "MATCH_SCORE_UPDATE",
      matchId: match.id,
      homeScore: match.homeScore,
      awayScore: match.awayScore,
      matchPeriod: match.matchPeriod,
      matchClock: match.matchClock,
      markets: match.markets,
      message: `GOAL! ${team === "away" ? match.awayTeam : match.homeTeam} scores! Current score: ${match.homeScore} - ${match.awayScore}`
    });

    return res.json({ success: true, match });
  }

  if (action === "fluctuate_odds") {
    match.markets.forEach(mk => {
      mk.outcomes.forEach(oc => {
        const delta = (Math.random() * 0.16 - 0.08);
        const newOdds = Math.max(1.05, parseFloat(oc.odds) + delta).toFixed(2);
        oc.odds = newOdds;
      });
    });

    broadcast({
      type: "ODDS_DRIFT_UPDATE",
      matchId: match.id,
      markets: match.markets,
    });

    return res.json({ success: true, match });
  }

  if (action === "settle_match") {
    match.status = "settled";
    match.matchPeriod = "Full Time";

    const winningOutcome = match.homeScore > match.awayScore ? "home" : match.homeScore < match.awayScore ? "away" : "draw";
    let totalCredited = 0;

    runtimeState.bets.forEach(b => {
      if (b.matchId === match.id && b.status === "pending") {
        if (b.outcomeKey === winningOutcome) {
          b.status = "won";
          b.settledAt = new Date().toISOString();
          const payout = parseFloat(b.potentialPayout);
          totalCredited += payout;
          runtimeState.user.balance = (parseFloat(runtimeState.user.balance) + payout).toFixed(2);

          runtimeState.transactions.unshift({
            id: Date.now() + Math.random(),
            userId: runtimeState.user.id,
            type: "bet_payout",
            amount: `+${payout.toFixed(2)}`,
            balanceAfter: runtimeState.user.balance,
            description: `Wager WON on ${b.matchSummary} (+${payout.toFixed(2)})`,
            createdAt: new Date().toISOString(),
          });
        } else {
          b.status = "lost";
          b.settledAt = new Date().toISOString();
        }
      }
    });

    broadcast({
      type: "MATCH_SETTLED",
      matchId: match.id,
      winningOutcome,
      userBalance: runtimeState.user.balance,
      message: `Match Settled: ${match.homeTeam} ${match.homeScore} - ${match.awayScore} ${match.awayTeam}`
    });

    return res.json({ success: true, match, userBalance: runtimeState.user.balance });
  }

  res.status(400).json({ error: "Unknown action" });
});

// Reset demo data
app.post("/api/admin/reset-data", (req, res) => {
  runtimeState.matches = JSON.parse(JSON.stringify(initialMatches)).map((m, idx) => ({
    id: idx + 1,
    categoryId: m.categorySlug === "football" ? 1 : m.categorySlug === "basketball" ? 2 : m.categorySlug === "tennis" ? 3 : m.categorySlug === "american-football" ? 4 : 5,
    ...m,
    markets: m.markets.map((mk, mkIdx) => ({
      id: (idx + 1) * 100 + mkIdx + 1,
      matchId: idx + 1,
      name: mk.name,
      marketType: mk.marketType,
      status: "open",
      outcomes: mk.outcomes.map((oc, ocIdx) => ({
        id: (idx + 1) * 1000 + (mkIdx + 1) * 10 + ocIdx + 1,
        marketId: (idx + 1) * 100 + mkIdx + 1,
        label: oc.label,
        odds: oc.odds,
        outcomeKey: oc.outcomeKey,
        status: "open",
        isWinner: null,
      }))
    }))
  }));

  broadcast({ type: "DATA_RESET" });
  res.json({ success: true, message: "Demo data reset successfully" });
});

// Create HTTP server & attach WebSocket Server
const server = createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });

const connectedClients = new Set();

wss.on("connection", (ws) => {
  connectedClients.add(ws);
  ws.send(JSON.stringify({
    type: "CONNECTED",
    message: "Connected to Apex Live Wagering Exchange Feed",
    serverTime: new Date().toISOString(),
  }));

  ws.on("close", () => {
    connectedClients.delete(ws);
  });

  ws.on("error", () => {
    connectedClients.delete(ws);
  });
});

function broadcast(payload) {
  const data = JSON.stringify(payload);
  for (const client of connectedClients) {
    if (client.readyState === 1) { // OPEN
      try {
        client.send(data);
      } catch (err) {
        // ignore send error on closed client
      }
    }
  }
}

// Background simulation ticker for live games
let tickerInterval = setInterval(() => {
  let updatedAny = false;
  runtimeState.matches.forEach(m => {
    if (m.status === "live") {
      // Advance clock slightly
      if (m.matchClock.includes(":")) {
        const parts = m.matchClock.split(":");
        let min = parseInt(parts[0], 10);
        let sec = parseInt(parts[1], 10) + 12;
        if (sec >= 60) {
          min += 1;
          sec -= 60;
        }
        if (min >= 90 && m.categorySlug === "football") {
          m.matchClock = "90:00+";
        } else {
          m.matchClock = `${min.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
        }
      }

      // Random micro-fluctuation on odds
      if (Math.random() < 0.4) {
        m.markets.forEach(mk => {
          mk.outcomes.forEach(oc => {
            const shift = (Math.random() * 0.04 - 0.02);
            oc.odds = Math.max(1.05, parseFloat(oc.odds) + shift).toFixed(2);
          });
        });
        updatedAny = true;
      }
    }
  });

  if (updatedAny && connectedClients.size > 0) {
    broadcast({
      type: "LIVE_CLOCK_TICK",
      matches: runtimeState.matches.filter(m => m.status === "live").map(m => ({
        id: m.id,
        matchClock: m.matchClock,
        markets: m.markets,
      }))
    });
  }
}, 12000);

if (process.env.NODE_ENV !== "production" && (process.env.PORT || !process.env.NETLIFY)) {
  const port = process.env.PORT || 8889;
  server.listen(port, () => {
    console.log(`Apex Wagering Server running on http://localhost:${port}`);
  });
}

export default server;
