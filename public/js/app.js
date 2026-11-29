// Apex Wagering Exchange Client Engine
(function () {
  const state = {
    matches: [],
    categories: [],
    selectedCategory: "all",
    statusFilter: "all",
    searchQuery: "",
    user: { id: 1, username: "DemoTrader", balance: "1250.00", currency: "USD" },
    betSlip: [],
    myBets: [],
    transactions: [],
    activeSlipTab: "single", // 'single', 'parlay', 'active'
    parlayStake: "20.00",
    ws: null,
    previousOdds: new Map(),
    oddsFlashTimers: new Map(),
  };

  // DOM Elements
  const el = {
    walletAmount: document.getElementById("walletAmount"),
    topLeaguesContainer: document.getElementById("topLeaguesContainer"),
    categoriesList: document.getElementById("categoriesList"),
    searchInput: document.getElementById("searchInput"),
    featuredContainer: document.getElementById("featuredContainer"),
    inPlayContainer: document.getElementById("inPlayContainer"),
    upcomingContainer: document.getElementById("upcomingContainer"),
    slipBadge: document.getElementById("slipBadge"),
    activeBetsBadge: document.getElementById("activeBetsBadge"),
    slipContentBody: document.getElementById("slipContentBody"),
    slipSummaryFooter: document.getElementById("slipSummaryFooter"),
    soundToggleBtn: document.getElementById("soundToggleBtn"),
    toastContainer: document.getElementById("toastContainer"),
    // Modals
    depositModal: document.getElementById("depositModal"),
    simulatorModal: document.getElementById("simulatorModal"),
    historyModal: document.getElementById("historyModal"),
  };

  // Initialize Application
  async function init() {
    setupEventListeners();
    initWebSocket();
    await fetchInitialData();
  }

  // Fetch initial API endpoints
  async function fetchInitialData() {
    try {
      const [userRes, catsRes, matchesRes, betsRes] = await Promise.all([
        fetch("/api/user").then(r => r.json()),
        fetch("/api/categories").then(r => r.json()),
        fetch("/api/matches").then(r => r.json()),
        fetch("/api/bets/my-bets").then(r => r.json()),
      ]);

      state.user = userRes;
      state.categories = catsRes;
      state.matches = matchesRes;
      state.myBets = betsRes;

      renderWallet();
      renderCategories();
      renderMatches();
      renderBetSlip();
    } catch (err) {
      console.warn("Could not fetch remote API data, using loaded fallback:", err);
    }
  }

  // WebSocket with automatic reconnection and backoff
  function initWebSocket() {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    try {
      state.ws = new WebSocket(wsUrl);

      state.ws.onopen = () => {
        console.log("WebSocket connected to Apex Exchange feed");
      };

      state.ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          handleWebSocketMessage(msg);
        } catch (e) {
          console.error("Malformed WS message", e);
        }
      };

      state.ws.onclose = () => {
        console.log("WebSocket disconnected, reconnecting in 3s...");
        setTimeout(initWebSocket, 3000);
      };

      state.ws.onerror = (err) => {
        // Socket closed
      };
    } catch (e) {
      console.warn("WebSocket not supported in this context, polling instead.");
    }
  }

  function handleWebSocketMessage(msg) {
    if (msg.type === "LIVE_CLOCK_TICK") {
      msg.matches.forEach(updated => {
        const match = state.matches.find(m => m.id === updated.id);
        if (match) {
          match.matchClock = updated.matchClock;
          updateMatchOdds(match, updated.markets);
        }
      });
      renderMatches(false); // fast re-render without layout shift
    } else if (msg.type === "MATCH_SCORE_UPDATE") {
      const match = state.matches.find(m => m.id === msg.matchId);
      if (match) {
        match.homeScore = msg.homeScore;
        match.awayScore = msg.awayScore;
        match.matchPeriod = msg.matchPeriod;
        match.matchClock = msg.matchClock;
        updateMatchOdds(match, msg.markets);
      }
      if (window.soundFX) window.soundFX.playGoal();
      showToast(msg.message);
      renderMatches();
      fetchBets();
    } else if (msg.type === "ODDS_DRIFT_UPDATE") {
      const match = state.matches.find(m => m.id === msg.matchId);
      if (match) {
        updateMatchOdds(match, msg.markets);
        renderMatches(false);
      }
    } else if (msg.type === "MATCH_SETTLED") {
      const match = state.matches.find(m => m.id === msg.matchId);
      if (match) {
        match.status = "settled";
        match.matchPeriod = "Full Time";
      }
      if (msg.userBalance) {
        state.user.balance = msg.userBalance;
        renderWallet();
      }
      if (window.soundFX) window.soundFX.playCashout();
      showToast(msg.message);
      renderMatches();
      fetchBets();
    } else if (msg.type === "BALANCE_UPDATED") {
      state.user.balance = msg.balance;
      renderWallet();
    } else if (msg.type === "DATA_RESET") {
      fetchInitialData();
    }
  }

  function updateMatchOdds(match, updatedMarkets) {
    if (!updatedMarkets) return;
    updatedMarkets.forEach(um => {
      const currentMarket = match.markets.find(m => m.id === um.id || m.name === um.name);
      if (currentMarket) {
        um.outcomes.forEach(uo => {
          const currentOutcome = currentMarket.outcomes.find(o => o.id === uo.id || o.outcomeKey === uo.outcomeKey);
          if (currentOutcome) {
            const oldVal = parseFloat(currentOutcome.odds);
            const newVal = parseFloat(uo.odds);
            if (newVal !== oldVal) {
              const diffKey = `${match.id}-${currentMarket.id}-${currentOutcome.id}`;
              state.previousOdds.set(diffKey, newVal > oldVal ? "up" : "down");
              currentOutcome.odds = uo.odds;
              clearTimeout(state.oddsFlashTimers.get(diffKey));
              state.oddsFlashTimers.set(diffKey, setTimeout(() => {
                state.previousOdds.delete(diffKey);
                renderMatches(false);
              }, 1200));
            }
          }
        });
      }
    });
  }

  async function fetchBets() {
    try {
      const res = await fetch("/api/bets/my-bets");
      state.myBets = await res.json();
      renderBetSlip();
    } catch (e) {}
  }

  // Setup Event Handlers
  function setupEventListeners() {
    // League bar clicks
    if (el.topLeaguesContainer) {
      el.topLeaguesContainer.addEventListener("click", (e) => {
        const btn = e.target.closest(".league-btn");
        if (!btn) return;
        document.querySelectorAll(".league-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        state.selectedCategory = btn.dataset.slug;
        renderMatches();
      });
    }

    // Search filter
    if (el.searchInput) {
      el.searchInput.addEventListener("input", (e) => {
        state.searchQuery = e.target.value.toLowerCase().trim();
        renderMatches();
      });
    }

    // Sound toggle
    if (el.soundToggleBtn) {
      el.soundToggleBtn.addEventListener("click", () => {
        if (window.soundFX) {
          const isEnabled = window.soundFX.toggle();
          el.soundToggleBtn.classList.toggle("active", isEnabled);
          showToast(isEnabled ? "Sound FX Enabled" : "Sound FX Muted");
        }
      });
    }

    // Bet slip tabs
    document.querySelectorAll(".slip-tab-btn").forEach(tab => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".slip-tab-btn").forEach(t => t.classList.remove("active"));
        tab.classList.add("active");
        state.activeSlipTab = tab.dataset.tab;
        renderBetSlip();
      });
    });

    // Mobile slide-up tap
    const slipPanel = document.getElementById("betSlipPanel");
    if (slipPanel) {
      const tabs = slipPanel.querySelector(".bet-slip-tabs");
      if (tabs && window.innerWidth <= 960) {
        tabs.addEventListener("click", () => {
          slipPanel.classList.toggle("expanded");
        });
      }
    }
  }

  // Render Wallet
  function renderWallet() {
    if (el.walletAmount) {
      el.walletAmount.textContent = `$${parseFloat(state.user.balance).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
  }

  // Render Sidebar Sports Categories
  function renderCategories() {
    if (!el.categoriesList) return;

    let html = `
      <li>
        <button class="nav-item-btn ${state.selectedCategory === 'all' ? 'active' : ''}" data-slug="all">
          <span class="item-left">
            <svg width="16" height="16" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
            All Sports & Leagues
          </span>
          <span class="badge-live-count">${state.matches.filter(m => m.status === 'live').length} LIVE</span>
        </button>
      </li>
    `;

    state.categories.forEach(cat => {
      const active = state.selectedCategory === cat.slug ? "active" : "";
      html += `
        <li>
          <button class="nav-item-btn ${active}" data-slug="${cat.slug}">
            <span class="item-left">
              ${getSportIcon(cat.icon)}
              ${cat.name}
            </span>
            ${cat.liveCount > 0 ? `<span class="badge-live-count">${cat.liveCount} LIVE</span>` : `<span style="font-size:0.75rem; color:var(--text-dim); font-family:var(--font-mono);">${cat.totalCount}</span>`}
          </button>
        </li>
      `;
    });

    el.categoriesList.innerHTML = html;

    el.categoriesList.querySelectorAll(".nav-item-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        state.selectedCategory = btn.dataset.slug;
        renderCategories();
        renderMatches();
      });
    });
  }

  function getSportIcon(type) {
    if (type === "soccer") {
      return `<svg width="16" height="16" fill="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2" fill="none"/><polygon points="12,7 15,9 14,13 10,13 9,9" fill="currentColor"/></svg>`;
    } else if (type === "basketball") {
      return `<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M4.93 4.93l14.14 14.14M4.93 19.07L19.07 4.93M2 12h20M12 2v20"/></svg>`;
    } else if (type === "tennis") {
      return `<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20M12 2a14.5 14.5 0 0 1 0 20"/></svg>`;
    } else if (type === "football") {
      return `<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="10" ry="6" transform="rotate(45 12 12)"/></svg>`;
    } else {
      return `<svg width="16" height="16" fill="currentColor" viewBox="0 0 24 24"><path d="M21 6H3c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-10 7H8v3H6v-3H3v-2h3V8h2v3h3v2zm4.5 2c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm4-3c-.83 0-1.5-.67-1.5-1.5S18.67 9 19.5 9s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/></svg>`;
    }
  }

  // Render Main Match Arena
  function renderMatches(rebuildLayout = true) {
    let filtered = state.matches;

    if (state.selectedCategory !== "all") {
      filtered = filtered.filter(m => m.categorySlug === state.selectedCategory);
    }

    if (state.searchQuery) {
      filtered = filtered.filter(m =>
        m.homeTeam.toLowerCase().includes(state.searchQuery) ||
        m.awayTeam.toLowerCase().includes(state.searchQuery) ||
        m.tournament.toLowerCase().includes(state.searchQuery)
      );
    }

    // Featured Match Billboard
    const featured = filtered.find(m => m.isFeatured && m.status === "live") || filtered[0];
    if (el.featuredContainer && featured) {
      renderFeaturedBillboard(featured);
    }

    // In-Play Live Matches
    const liveMatches = filtered.filter(m => m.status === "live");
    if (el.inPlayContainer) {
      if (liveMatches.length === 0) {
        el.inPlayContainer.innerHTML = `<div class="empty-slip-state">No live in-play matches right now for this filter.</div>`;
      } else {
        el.inPlayContainer.innerHTML = liveMatches.map(m => createMatchCardHTML(m)).join("");
      }
    }

    // Upcoming Matches
    const upcomingMatches = filtered.filter(m => m.status === "upcoming");
    if (el.upcomingContainer) {
      if (upcomingMatches.length === 0) {
        el.upcomingContainer.innerHTML = `<div class="empty-slip-state">No scheduled upcoming matches found.</div>`;
      } else {
        el.upcomingContainer.innerHTML = upcomingMatches.map(m => createMatchCardHTML(m)).join("");
      }
    }

    attachOddsListeners();
  }

  function renderFeaturedBillboard(match) {
    const mainMarket = match.markets && match.markets[0];
    const isLive = match.status === "live";

    let oddsButtonsHTML = "";
    if (mainMarket) {
      oddsButtonsHTML = mainMarket.outcomes.map(oc => {
        const isSelected = state.betSlip.some(b => b.outcomeId === oc.id);
        const flashClass = getFlashClass(match.id, mainMarket.id, oc.id);
        return `
          <button class="odds-btn ${isSelected ? 'selected' : ''} ${flashClass}"
            data-match-id="${match.id}"
            data-market-id="${mainMarket.id}"
            data-outcome-id="${oc.id}"
            data-label="${oc.label}"
            data-odds="${oc.odds}"
            data-market-name="${mainMarket.name}"
            data-match-summary="${match.homeTeam} vs ${match.awayTeam}">
            <span class="odds-label">${oc.label}</span>
            <span class="odds-value">${parseFloat(oc.odds).toFixed(2)}</span>
          </button>
        `;
      }).join("");
    }

    el.featuredContainer.innerHTML = `
      <div class="featured-billboard">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div class="billboard-tag">
            <span class="pulse-dot"></span>
            ${isLive ? 'FEATURED IN-PLAY DERBY' : 'HEADLINE FIXTURE'}
          </div>
          <button class="icon-action-btn" onclick="openSimulationModalForMatch(${match.id})" title="Quick Simulator">
            ⚡
          </button>
        </div>
        <div class="billboard-tournament">${match.tournament}</div>
        <div class="billboard-matchup">
          <div class="team-display" style="text-align: left;">
            <span class="team-name">${match.homeTeam}</span>
            <span style="font-size:0.8rem; color:var(--text-dim);">Home</span>
          </div>
          <div class="score-display">
            <span class="live-score">${match.homeScore} - ${match.awayScore}</span>
            <span class="match-clock-badge">${match.matchPeriod} • ${match.matchClock}</span>
          </div>
          <div class="team-display" style="text-align: right;">
            <span class="team-name">${match.awayTeam}</span>
            <span style="font-size:0.8rem; color:var(--text-dim);">Away</span>
          </div>
        </div>
        <div class="billboard-odds-row">
          ${oddsButtonsHTML}
        </div>
      </div>
    `;
  }

  function createMatchCardHTML(match) {
    const isLive = match.status === "live";
    const mainMarket = match.markets[0];
    const secondaryMarkets = match.markets.slice(1);

    let mainOddsHTML = "";
    if (mainMarket) {
      mainOddsHTML = mainMarket.outcomes.map(oc => {
        const isSelected = state.betSlip.some(b => b.outcomeId === oc.id);
        const flashClass = getFlashClass(match.id, mainMarket.id, oc.id);
        return `
          <button class="odds-btn ${isSelected ? 'selected' : ''} ${flashClass}"
            data-match-id="${match.id}"
            data-market-id="${mainMarket.id}"
            data-outcome-id="${oc.id}"
            data-label="${oc.label}"
            data-odds="${oc.odds}"
            data-market-name="${mainMarket.name}"
            data-match-summary="${match.homeTeam} vs ${match.awayTeam}">
            <span class="odds-label">${oc.label}</span>
            <span class="odds-value">${parseFloat(oc.odds).toFixed(2)}</span>
          </button>
        `;
      }).join("");
    }

    let secondaryHTML = "";
    if (secondaryMarkets.length > 0) {
      secondaryHTML = secondaryMarkets.map(sm => `
        <div style="margin-bottom: 8px;">
          <div class="market-group-title" style="margin-bottom:6px;">${sm.name}</div>
          <div class="market-group-grid">
            ${sm.outcomes.map(oc => {
              const isSelected = state.betSlip.some(b => b.outcomeId === oc.id);
              const flashClass = getFlashClass(match.id, sm.id, oc.id);
              return `
                <button class="odds-btn ${isSelected ? 'selected' : ''} ${flashClass}"
                  data-match-id="${match.id}"
                  data-market-id="${sm.id}"
                  data-outcome-id="${oc.id}"
                  data-label="${oc.label}"
                  data-odds="${oc.odds}"
                  data-market-name="${sm.name}"
                  data-match-summary="${match.homeTeam} vs ${match.awayTeam}">
                  <span class="odds-label">${oc.label}</span>
                  <span class="odds-value">${parseFloat(oc.odds).toFixed(2)}</span>
                </button>
              `;
            }).join("")}
          </div>
        </div>
      `).join("");
    }

    return `
      <div class="match-card">
        <div class="match-card-header">
          <span>${match.tournament}</span>
          ${isLive ? `<span class="match-meta-pill"><span class="pulse-dot"></span> ${match.matchPeriod} • ${match.matchClock}</span>` : `<span style="font-family:var(--font-mono);">${match.matchClock}</span>`}
        </div>
        <div class="match-card-body">
          <div class="match-info-column">
            <div class="team-row">
              <span>${match.homeTeam}</span>
              <span class="team-score">${isLive ? match.homeScore : '-'}</span>
            </div>
            <div class="team-row">
              <span>${match.awayTeam}</span>
              <span class="team-score">${isLive ? match.awayScore : '-'}</span>
            </div>
          </div>
          <div class="match-odds-grid">
            ${mainOddsHTML}
          </div>
        </div>
        ${secondaryMarkets.length > 0 ? `
          <button class="more-markets-btn" onclick="toggleSecondaryMarkets(this)">
            +${secondaryMarkets.length} More Markets ▾
          </button>
          <div class="more-markets-drawer">
            ${secondaryHTML}
          </div>
        ` : ''}
      </div>
    `;
  }

  function getFlashClass(matchId, marketId, outcomeId) {
    const key = `${matchId}-${marketId}-${outcomeId}`;
    const dir = state.previousOdds.get(key);
    if (dir === "up") return "odds-flash-up";
    if (dir === "down") return "odds-flash-down";
    return "";
  }

  // Attach odds button click events
  function attachOddsListeners() {
    document.querySelectorAll(".odds-btn").forEach(btn => {
      btn.onclick = () => {
        const item = {
          matchId: parseInt(btn.dataset.matchId, 10),
          marketId: parseInt(btn.dataset.marketId, 10),
          outcomeId: parseInt(btn.dataset.outcomeId, 10),
          label: btn.dataset.label,
          odds: btn.dataset.odds,
          marketName: btn.dataset.marketName,
          matchSummary: btn.dataset.matchSummary,
          stake: "25.00",
        };
        toggleBetSelection(item);
      };
    });
  }

  window.toggleSecondaryMarkets = function (btn) {
    const drawer = btn.nextElementSibling;
    drawer.classList.toggle("open");
    btn.textContent = drawer.classList.contains("open") ? "Hide Extra Markets ▴" : "+ More Markets ▾";
  };

  // Bet Selection & Bet Slip Logic
  function toggleBetSelection(item) {
    if (window.soundFX) window.soundFX.playTick();

    const existingIndex = state.betSlip.findIndex(b => b.outcomeId === item.outcomeId);
    if (existingIndex > -1) {
      state.betSlip.splice(existingIndex, 1);
    } else {
      // Remove any conflicting outcome from the same market
      const sameMarketIdx = state.betSlip.findIndex(b => b.marketId === item.marketId);
      if (sameMarketIdx > -1) {
        state.betSlip.splice(sameMarketIdx, 1);
      }
      state.betSlip.push(item);
    }

    renderBetSlip();
    renderMatches(false);
  }

  function renderBetSlip() {
    if (el.slipBadge) el.slipBadge.textContent = state.betSlip.length;
    const pendingBets = state.myBets.filter(b => b.status === "pending");
    if (el.activeBetsBadge) el.activeBetsBadge.textContent = pendingBets.length;

    if (!el.slipContentBody || !el.slipSummaryFooter) return;

    if (state.activeSlipTab === "active") {
      renderActiveBetsTab();
      return;
    }

    // Single or Parlay Mode
    if (state.betSlip.length === 0) {
      el.slipContentBody.innerHTML = `
        <div class="empty-slip-state">
          <div class="empty-slip-icon">📋</div>
          <div style="font-weight:700; color:#fff; margin-bottom:4px;">Wager Slip Empty</div>
          <div>Select odds from any live or upcoming fixture to build your wager ticket.</div>
        </div>
      `;
      el.slipSummaryFooter.style.display = "none";
      return;
    }

    el.slipSummaryFooter.style.display = "flex";

    if (state.activeSlipTab === "single") {
      let ticketsHTML = "";
      let totalStake = 0;
      let totalPotentialPayout = 0;

      state.betSlip.forEach((ticket, idx) => {
        const stakeNum = parseFloat(ticket.stake) || 0;
        const oddsNum = parseFloat(ticket.odds);
        const payout = (stakeNum * oddsNum).toFixed(2);
        totalStake += stakeNum;
        totalPotentialPayout += parseFloat(payout);

        ticketsHTML += `
          <div class="ticket-item">
            <button class="ticket-remove-btn" onclick="removeTicket(${ticket.outcomeId})">×</button>
            <div class="ticket-pick-title">${ticket.label}</div>
            <div class="ticket-market-name">${ticket.marketName} • ${ticket.matchSummary}</div>
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-size:0.75rem; color:var(--text-dim);">Odds:</span>
              <span class="ticket-odds-badge">@ ${oddsNum.toFixed(2)}</span>
            </div>
            <div class="stake-input-group">
              <span class="currency-sym">$</span>
              <input type="number" step="5" min="1" class="stake-number-input" value="${ticket.stake}"
                oninput="updateTicketStake(${ticket.outcomeId}, this.value)">
            </div>
            <div class="quick-stake-row">
              <button class="chip-btn" onclick="setQuickStake(${ticket.outcomeId}, 10)">+10</button>
              <button class="chip-btn" onclick="setQuickStake(${ticket.outcomeId}, 25)">+25</button>
              <button class="chip-btn" onclick="setQuickStake(${ticket.outcomeId}, 50)">+50</button>
              <button class="chip-btn" onclick="setQuickStake(${ticket.outcomeId}, 100)">+100</button>
            </div>
            <div style="display:flex; justify-content:space-between; font-size:0.78rem; margin-top:4px;">
              <span style="color:var(--text-dim);">Est. Return:</span>
              <span style="font-family:var(--font-mono); color:var(--color-green); font-weight:700;">$${payout}</span>
            </div>
          </div>
        `;
      });

      el.slipContentBody.innerHTML = ticketsHTML;

      el.slipSummaryFooter.innerHTML = `
        <div class="summary-row">
          <span class="summary-label">Total Stake:</span>
          <span class="summary-value">$${totalStake.toFixed(2)}</span>
        </div>
        <div class="summary-row">
          <span class="summary-label">Potential Return:</span>
          <span class="summary-value highlight">$${totalPotentialPayout.toFixed(2)}</span>
        </div>
        <button class="btn-place-bet" id="btnPlaceBet" onclick="submitWagers('single')">
          PLACE WAGER ($${totalStake.toFixed(2)})
        </button>
      `;
    } else {
      // Parlay Accumulator Mode
      let parlayMultiplier = 1.0;
      state.betSlip.forEach(t => {
        parlayMultiplier *= parseFloat(t.odds);
      });

      const parlayStakeNum = parseFloat(state.parlayStake) || 0;
      const potentialParlayPayout = (parlayStakeNum * parlayMultiplier).toFixed(2);

      let ticketsListHTML = state.betSlip.map(t => `
        <div style="display:flex; justify-content:space-between; font-size:0.82rem; padding:6px 0; border-bottom:1px solid var(--border-subtle);">
          <div>
            <span style="font-weight:700; color:#fff;">${t.label}</span>
            <span style="font-size:0.7rem; color:var(--text-dim); display:block;">${t.matchSummary}</span>
          </div>
          <span style="font-family:var(--font-mono); color:var(--color-green); font-weight:700;">@ ${parseFloat(t.odds).toFixed(2)}</span>
        </div>
      `).join("");

      el.slipContentBody.innerHTML = `
        <div class="ticket-item">
          <div style="font-weight:800; font-size:0.95rem; color:#fff; margin-bottom:8px;">
            ${state.betSlip.length}-Fold Accumulator Parlay
          </div>
          ${ticketsListHTML}
          <div style="margin-top:12px;">
            <div style="font-size:0.75rem; color:var(--text-dim); margin-bottom:4px;">Parlay Stake Amount:</div>
            <div class="stake-input-group">
              <span class="currency-sym">$</span>
              <input type="number" step="5" min="1" class="stake-number-input" value="${state.parlayStake}"
                oninput="updateParlayStake(this.value)">
            </div>
            <div class="quick-stake-row">
              <button class="chip-btn" onclick="setQuickParlay(20)">$20</button>
              <button class="chip-btn" onclick="setQuickParlay(50)">$50</button>
              <button class="chip-btn" onclick="setQuickParlay(100)">$100</button>
              <button class="chip-btn" onclick="setQuickParlay(250)">$250</button>
            </div>
          </div>
        </div>
      `;

      el.slipSummaryFooter.innerHTML = `
        <div class="summary-row">
          <span class="summary-label">Cumulative Odds:</span>
          <span class="summary-value" style="color:var(--color-cyan);">x${parlayMultiplier.toFixed(2)}</span>
        </div>
        <div class="summary-row">
          <span class="summary-label">Total Stake:</span>
          <span class="summary-value">$${parlayStakeNum.toFixed(2)}</span>
        </div>
        <div class="summary-row">
          <span class="summary-label">Potential Win:</span>
          <span class="summary-value highlight">$${potentialParlayPayout}</span>
        </div>
        <button class="btn-place-bet" id="btnPlaceBet" onclick="submitWagers('parlay')">
          CONFIRM PARLAY ($${parlayStakeNum.toFixed(2)})
        </button>
      `;
    }
  }

  // Active Bets & Cash Out View
  function renderActiveBetsTab() {
    el.slipSummaryFooter.style.display = "none";
    if (state.myBets.length === 0) {
      el.slipContentBody.innerHTML = `
        <div class="empty-slip-state">
          <div class="empty-slip-icon">🎟️</div>
          <div style="font-weight:700; color:#fff; margin-bottom:4px;">No Active Wagers</div>
          <div>Your placed bet tickets and early cash-out options will appear right here.</div>
        </div>
      `;
      return;
    }

    let betsHTML = state.myBets.map(bet => {
      const isPending = bet.status === "pending";
      const isWon = bet.status === "won";
      const isLost = bet.status === "lost";
      const isCashedOut = bet.status === "cashed_out";

      let statusBadge = "";
      if (isPending) {
        statusBadge = `<span class="match-meta-pill" style="color:var(--color-amber);"><span class="pulse-dot"></span> LIVE OPEN</span>`;
      } else if (isWon) {
        statusBadge = `<span class="match-meta-pill" style="color:var(--color-green); background:rgba(0,230,118,0.1);">WON ✓</span>`;
      } else if (isCashedOut) {
        statusBadge = `<span class="match-meta-pill" style="color:var(--color-cyan); background:rgba(56,189,248,0.1);">CASHED OUT</span>`;
      } else {
        statusBadge = `<span class="match-meta-pill" style="color:var(--color-red); background:rgba(239,68,68,0.1);">SETTLED (LOST)</span>`;
      }

      return `
        <div class="active-bet-card ${bet.status}">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:0.75rem; color:var(--text-dim); font-family:var(--font-mono);">Ticket #${bet.id}</span>
            ${statusBadge}
          </div>
          <div style="font-weight:800; font-size:0.95rem; color:#fff;">${bet.outcomeLabel}</div>
          <div style="font-size:0.75rem; color:var(--text-muted);">${bet.marketName} • ${bet.matchSummary}</div>
          <div style="display:flex; justify-content:space-between; font-size:0.8rem; border-top:1px solid var(--border-subtle); padding-top:6px;">
            <span style="color:var(--text-dim);">Stake: <strong style="color:#fff;">$${parseFloat(bet.stake).toFixed(2)}</strong> @ ${parseFloat(bet.odds).toFixed(2)}</span>
            <span style="color:var(--text-dim);">Est. Payout: <strong style="color:var(--color-green);">$${parseFloat(bet.potentialPayout).toFixed(2)}</strong></span>
          </div>
          ${isPending ? `
            <button class="btn-cash-out" onclick="triggerCashOut(${bet.id})">
              <span>CASH OUT NOW</span>
              <span>$${parseFloat(bet.cashOutOffer || bet.stake).toFixed(2)}</span>
            </button>
          ` : ''}
          ${isCashedOut ? `
            <div style="font-size:0.75rem; color:var(--color-cyan); font-family:var(--font-mono);">
              Cashed out for: +$${parseFloat(bet.cashedOutAmount).toFixed(2)}
            </div>
          ` : ''}
        </div>
      `;
    }).join("");

    el.slipContentBody.innerHTML = betsHTML;
  }

  // Wager Ticket Operations
  window.removeTicket = function (outcomeId) {
    const idx = state.betSlip.findIndex(b => b.outcomeId === outcomeId);
    if (idx > -1) {
      state.betSlip.splice(idx, 1);
      renderBetSlip();
      renderMatches(false);
    }
  };

  window.updateTicketStake = function (outcomeId, val) {
    const ticket = state.betSlip.find(b => b.outcomeId === outcomeId);
    if (ticket) {
      ticket.stake = val;
      renderBetSlip();
    }
  };

  window.setQuickStake = function (outcomeId, addAmount) {
    const ticket = state.betSlip.find(b => b.outcomeId === outcomeId);
    if (ticket) {
      const current = parseFloat(ticket.stake) || 0;
      ticket.stake = (current + addAmount).toFixed(2);
      renderBetSlip();
    }
  };

  window.updateParlayStake = function (val) {
    state.parlayStake = val;
    renderBetSlip();
  };

  window.setQuickParlay = function (amt) {
    state.parlayStake = amt.toFixed(2);
    renderBetSlip();
  };

  // Submit Wager to API
  window.submitWagers = async function (type) {
    const btn = document.getElementById("btnPlaceBet");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "VERIFYING LEDGER...";
    }

    try {
      let betsPayload = [];
      if (type === "single") {
        betsPayload = state.betSlip.map(t => ({
          matchId: t.matchId,
          marketOutcomeId: t.outcomeId,
          outcomeLabel: t.label,
          outcomeKey: "home",
          marketName: t.marketName,
          stake: t.stake,
          odds: t.odds,
        }));
      } else {
        // Parlay payload
        let cumulativeOdds = 1.0;
        state.betSlip.forEach(t => cumulativeOdds *= parseFloat(t.odds));
        betsPayload = [{
          matchId: state.betSlip[0].matchId,
          marketOutcomeId: state.betSlip[0].outcomeId,
          outcomeLabel: `${state.betSlip.length}-Fold Parlay Multi`,
          outcomeKey: "parlay",
          marketName: "Accumulator Parlay",
          stake: state.parlayStake,
          odds: cumulativeOdds.toFixed(2),
        }];
      }

      const res = await fetch("/api/bets/place", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bets: betsPayload, betType: type }),
      });

      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to place bet");
        if (btn) {
          btn.disabled = false;
          btn.textContent = "RETRY WAGER";
        }
        return;
      }

      if (window.soundFX) window.soundFX.playBetPlaced();
      showToast(`Wager Confirmed! New Balance: $${data.newBalance}`);

      state.betSlip = [];
      state.user.balance = data.newBalance;
      renderWallet();
      await fetchBets();

      // Switch to active tab to show new ticket
      state.activeSlipTab = "active";
      document.querySelectorAll(".slip-tab-btn").forEach(t => {
        t.classList.toggle("active", t.dataset.tab === "active");
      });
      renderBetSlip();
      renderMatches(false);
    } catch (e) {
      showToast("Network error submitting wager.");
      if (btn) {
        btn.disabled = false;
        btn.textContent = "PLACE WAGER";
      }
    }
  };

  // Cash Out Wager
  window.triggerCashOut = async function (betId) {
    try {
      const res = await fetch(`/api/bets/${betId}/cashout`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to cash out");
        return;
      }

      if (window.soundFX) window.soundFX.playCashout();
      showToast(`Early Cash Out Accepted! +$${data.bet.cashedOutAmount}`);

      state.user.balance = data.newBalance;
      renderWallet();
      await fetchBets();
      renderBetSlip();
    } catch (e) {
      showToast("Error processing cash out.");
    }
  };

  // Modals & Simulators
  window.openDepositModal = function () {
    if (el.depositModal) el.depositModal.classList.add("open");
  };

  window.closeDepositModal = function () {
    if (el.depositModal) el.depositModal.classList.remove("open");
  };

  window.submitDeposit = async function (amount) {
    try {
      const res = await fetch("/api/user/deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount }),
      });
      const data = await res.json();
      if (data.success) {
        if (window.soundFX) window.soundFX.playCashout();
        showToast(`Bankroll Funded: +$${amount}.00`);
        state.user.balance = data.balance;
        renderWallet();
        closeDepositModal();
      }
    } catch (e) {
      showToast("Deposit transaction failed");
    }
  };

  window.openSimulationModal = function () {
    if (el.simulatorModal) el.simulatorModal.classList.add("open");
  };

  window.openSimulationModalForMatch = function (matchId) {
    const sel = document.getElementById("simMatchSelect");
    if (sel) sel.value = matchId;
    openSimulationModal();
  };

  window.closeSimulationModal = function () {
    if (el.simulatorModal) el.simulatorModal.classList.remove("open");
  };

  window.triggerSimGoal = async function (team) {
    const matchId = document.getElementById("simMatchSelect").value;
    try {
      const res = await fetch("/api/admin/simulate-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "goal", matchId, team }),
      });
      const data = await res.json();
      if (data.success) {
        closeSimulationModal();
      }
    } catch (e) {}
  };

  window.triggerSimFluctuate = async function () {
    const matchId = document.getElementById("simMatchSelect").value;
    try {
      await fetch("/api/admin/simulate-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "fluctuate_odds", matchId }),
      });
      showToast("Market odds drifted dynamically.");
      closeSimulationModal();
    } catch (e) {}
  };

  window.triggerSimSettle = async function () {
    const matchId = document.getElementById("simMatchSelect").value;
    try {
      await fetch("/api/admin/simulate-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "settle_match", matchId }),
      });
      closeSimulationModal();
    } catch (e) {}
  };

  window.triggerResetData = async function () {
    try {
      await fetch("/api/admin/reset-data", { method: "POST" });
      showToast("Market state reset to initial demo parameters.");
      closeSimulationModal();
      await fetchInitialData();
    } catch (e) {}
  };

  // Toast System
  function showToast(message) {
    if (!el.toastContainer) return;
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    el.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateX(-20px)";
      toast.style.transition = "all 0.3s ease";
      setTimeout(() => toast.remove(), 300);
    }, 3800);
  }

  // Run app on DOM load
  document.addEventListener("DOMContentLoaded", init);
})();
