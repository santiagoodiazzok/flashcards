/**
 * BrainFlip - Flashcards Study Application Logic
 * Pure Vanilla JavaScript implementation with LocalStorage persistence.
 */

document.addEventListener("DOMContentLoaded", () => {
  // ==========================================================================
  // 1. Application State & Storage
  // ==========================================================================
  let decks = [];
  let stats = {
    totalCardsStudied: 0,
    sessionsCompleted: 0,
    bestQuizAccuracy: 0,
    bestMatchTime: null, // in seconds
  };

  // State trackers for active views
  let currentDeck = null;
  let activeSection = "dashboard";
  
  // Study session state
  let studyState = {
    cards: [],
    currentIndex: 0,
    history: [], // tracks ratings
  };

  // Quiz session state
  let quizState = {
    deck: null,
    cards: [],
    currentIndex: 0,
    score: 0,
    selectedOption: null,
    answers: [], // holds shuffled options
  };

  // Match game session state
  let matchState = {
    deck: null,
    cards: [],
    timerId: null,
    startTime: null,
    elapsedTime: 0,
    selectedCardNode: null,
    matchedPairs: 0,
  };

  // Initialize application
  function init() {
    loadData();
    setupNavigation();
    setupTheme();
    setupEventListeners();
    renderDecks();
    updateDashboardStats();
  }

  // Load decks and stats from localStorage or initial bundle
  function loadData() {
    // Load Stats
    const savedStats = localStorage.getItem("brainflip_stats");
    if (savedStats) {
      try {
        stats = { ...stats, ...JSON.parse(savedStats) };
      } catch (e) {
        console.error("Error parsing stats, resetting", e);
      }
    }

    // Load Decks
    const savedDecks = localStorage.getItem("brainflip_decks");
    const initialDecks = window.INITIAL_DECKS || [];
    if (savedDecks) {
      try {
        decks = JSON.parse(savedDecks);
        // Auto-update if initial decks have been expanded (e.g. from 10 to 25 cards)
        const savedCardCount = decks.reduce((acc, d) => acc + d.cards.length, 0);
        const initialCardCount = initialDecks.reduce((acc, d) => acc + d.cards.length, 0);
        if (initialCardCount > savedCardCount) {
          decks = initialDecks;
          saveDecks();
        }
      } catch (e) {
        console.error("Error parsing decks from local storage, loading default", e);
        decks = initialDecks;
        saveDecks();
      }
    } else {
      // Use preloaded decks from decks-data.js
      decks = initialDecks;
      saveDecks();
    }
  }

  function saveDecks() {
    localStorage.setItem("brainflip_decks", JSON.stringify(decks));
  }

  function saveStats() {
    localStorage.setItem("brainflip_stats", JSON.stringify(stats));
    updateDashboardStats();
  }

  // ==========================================================================
  // 2. Theme & Responsive Menu Configuration
  // ==========================================================================
  function setupTheme() {
    const themeToggle = document.getElementById("theme-toggle");
    const themeText = document.getElementById("theme-text");
    const themeIcon = themeToggle.querySelector("use");

    // Check system preference or localStorage
    const savedTheme = localStorage.getItem("brainflip_theme") || "dark";
    document.documentElement.setAttribute("data-theme", savedTheme);
    updateThemeUI(savedTheme);

    themeToggle.addEventListener("click", () => {
      const currentTheme = document.documentElement.getAttribute("data-theme");
      const newTheme = currentTheme === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", newTheme);
      localStorage.setItem("brainflip_theme", newTheme);
      updateThemeUI(newTheme);
    });

    function updateThemeUI(theme) {
      if (theme === "dark") {
        themeText.textContent = "Modo Claro";
        themeIcon.setAttribute("href", "#icon-sun");
      } else {
        themeText.textContent = "Modo Oscuro";
        themeIcon.setAttribute("href", "#icon-moon");
      }
    }
  }

  function setupNavigation() {
    const menuItems = document.querySelectorAll(".sidebar-menu .menu-item");
    const menuToggle = document.getElementById("sidebar-toggle");
    const sidebar = document.getElementById("app-sidebar");

    // Desktop/Mobile sidebar navigation clicks
    menuItems.forEach(item => {
      item.addEventListener("click", () => {
        const target = item.getAttribute("data-target");
        switchSection(target);
        
        // Active visual state
        menuItems.forEach(i => i.classList.remove("active"));
        item.classList.add("active");
        
        // Hide mobile menu after click
        sidebar.classList.remove("active");
      });
    });

    // Mobile Hamburger Toggle
    menuToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      sidebar.classList.toggle("active");
    });

    // Close mobile menu clicking outside
    document.addEventListener("click", (e) => {
      if (sidebar.classList.contains("active") && !sidebar.contains(e.target) && e.target !== menuToggle) {
        sidebar.classList.remove("active");
      }
    });

    // Dashboard "Start studying" CTA button
    document.getElementById("dashboard-start-btn").addEventListener("click", () => {
      switchSection("decks");
      // Highlight "Mis Barajas" in sidebar
      menuItems.forEach(i => i.classList.remove("active"));
      document.querySelector('[data-target="decks"]').classList.add("active");
    });
  }

  function switchSection(sectionId) {
    activeSection = sectionId;
    
    // Hide Editor tab if not active
    const menuEditor = document.getElementById("menu-deck-manager");
    if (sectionId !== "deck-manager") {
      menuEditor.style.display = "none";
    }

    // Toggle active classes on DOM sections
    document.querySelectorAll(".app-section").forEach(sec => {
      sec.classList.remove("active");
    });
    
    const targetSection = document.getElementById(`section-${sectionId}`);
    if (targetSection) {
      targetSection.classList.add("active");
    }

    // Update Header Text
    const headerTitle = document.getElementById("current-page-header");
    switch (sectionId) {
      case "dashboard":
        headerTitle.textContent = "Panel Principal";
        break;
      case "decks":
        headerTitle.textContent = "Mis Barajas";
        break;
      case "epidemiologia":
        headerTitle.textContent = "Epidemiología";
        break;
      case "salud-publica":
        headerTitle.textContent = "Salud Pública";
        break;
      case "study":
        headerTitle.textContent = "Estudiando Flashcards";
        break;
      case "quiz":
        headerTitle.textContent = "Modo Cuestionario (Quiz)";
        break;
      case "match":
        headerTitle.textContent = "Juego de Emparejar";
        break;
      case "deck-manager":
        headerTitle.textContent = "Editor de Baraja";
        break;
    }
    
    // Clean up active running game sessions if navigating away
    if (sectionId !== "match" && matchState.timerId) {
      clearInterval(matchState.timerId);
      matchState.timerId = null;
    }
  }

  // ==========================================================================
  // 3. Render Decks & Update Dashboard Metrics
  // ==========================================================================
  function updateDashboardStats() {
    document.getElementById("stat-total-cards").textContent = decks.reduce((acc, d) => acc + d.cards.length, 0);
    document.getElementById("stat-total-sessions").textContent = stats.sessionsCompleted;
    document.getElementById("stat-best-accuracy").textContent = `${Math.round(stats.bestQuizAccuracy)}%`;
    document.getElementById("stat-match-record").textContent = stats.bestMatchTime 
      ? `${stats.bestMatchTime.toFixed(2)}s` 
      : "--";
  }

  function renderDecks() {
    const dashboardGrid = document.getElementById("dashboard-decks-grid");
    const dashboardEpiGrid = document.getElementById("dashboard-epidemiologia-decks-grid");
    const dashboardSaludGrid = document.getElementById("dashboard-salud-publica-decks-grid");
    const libraryGrid = document.getElementById("library-decks-grid");
    const epidemiologiaGrid = document.getElementById("epidemiologia-decks-grid");
    const saludPublicaGrid = document.getElementById("salud-publica-decks-grid");

    if (dashboardGrid) dashboardGrid.innerHTML = "";
    if (dashboardEpiGrid) dashboardEpiGrid.innerHTML = "";
    if (dashboardSaludGrid) dashboardSaludGrid.innerHTML = "";
    if (libraryGrid) libraryGrid.innerHTML = "";
    if (epidemiologiaGrid) epidemiologiaGrid.innerHTML = "";
    if (saludPublicaGrid) saludPublicaGrid.innerHTML = "";

    if (decks.length === 0) {
      const emptyHTML = `
        <div class="empty-state" style="grid-column: 1 / -1; width:100%">
          <div class="empty-icon">📂</div>
          <h3>No hay barajas de estudio</h3>
          <p>Crea una nueva baraja o importa una baraja en formato JSON para comenzar.</p>
        </div>`;
      if (dashboardGrid) dashboardGrid.innerHTML = emptyHTML;
      if (libraryGrid) libraryGrid.innerHTML = emptyHTML;
      if (epidemiologiaGrid) epidemiologiaGrid.innerHTML = emptyHTML;
      if (saludPublicaGrid) saludPublicaGrid.innerHTML = emptyHTML;
      return;
    }

    decks.forEach(deck => {
      // Build Deck Card HTML
      const cardHTML = `
        <div class="deck-card" data-deck-id="${deck.id}">
          <div class="deck-header">
            <div class="deck-icon-wrapper">
              <svg width="24" height="24"><use href="#icon-${deck.icon || 'book-open'}"></use></svg>
            </div>
            <span class="deck-card-count">${deck.cards.length} tarjetas</span>
          </div>
          <h3>${escapeHTML(deck.title)}</h3>
          <p>${escapeHTML(deck.description || 'Sin descripción.')}</p>
          <div class="deck-actions">
            <button class="btn btn-primary btn-study-now" style="flex: 1;">
              <svg width="14" height="14"><use href="#icon-play"></use></svg> Estudiar
            </button>
            <button class="btn btn-secondary btn-quiz-now" title="Cuestionario de opción múltiple">
              Quiz
            </button>
            <button class="btn btn-secondary btn-match-now" title="Juego de emparejar contra reloj">
              Match
            </button>
            <button class="btn btn-icon-only btn-edit-deck" title="Administrar cartas de la baraja">
              <svg width="14" height="14"><use href="#icon-edit"></use></svg>
            </button>
          </div>
        </div>
      `;

      const category = deck.category || "administracion";

      if (category === "epidemiologia") {
        if (dashboardEpiGrid) dashboardEpiGrid.insertAdjacentHTML("beforeend", cardHTML);
        if (epidemiologiaGrid) epidemiologiaGrid.insertAdjacentHTML("beforeend", cardHTML);
      } else if (category === "salud-publica") {
        if (dashboardSaludGrid) dashboardSaludGrid.insertAdjacentHTML("beforeend", cardHTML);
        if (saludPublicaGrid) saludPublicaGrid.insertAdjacentHTML("beforeend", cardHTML);
      } else {
        if (dashboardGrid) dashboardGrid.insertAdjacentHTML("beforeend", cardHTML);
        if (libraryGrid) libraryGrid.insertAdjacentHTML("beforeend", cardHTML);
      }
    });

    // Check if any grid is empty and insert empty state if so
    const emptyStateHTML = (title, desc) => `
      <div class="empty-state" style="grid-column: 1 / -1; width:100%; padding: 20px;">
        <div class="empty-icon">📂</div>
        <h3>${title}</h3>
        <p>${desc}</p>
      </div>`;

    if (dashboardGrid && dashboardGrid.children.length === 0) {
      dashboardGrid.innerHTML = emptyStateHTML("No hay barajas de administración", "Crea una baraja desde la biblioteca.");
    }
    if (dashboardEpiGrid && dashboardEpiGrid.children.length === 0) {
      dashboardEpiGrid.innerHTML = emptyStateHTML("No hay barajas de epidemiología", "Pronto se cargarán nuevos contenidos.");
    }
    if (libraryGrid && libraryGrid.children.length === 0) {
      libraryGrid.innerHTML = emptyStateHTML("No hay barajas de administración", "Crea una nueva baraja usando el botón de arriba.");
    }
    if (epidemiologiaGrid && epidemiologiaGrid.children.length === 0) {
      epidemiologiaGrid.innerHTML = emptyStateHTML("No hay barajas de epidemiología", "No se encontraron barajas registradas en esta categoría.");
    }
    if (dashboardSaludGrid && dashboardSaludGrid.children.length === 0) {
      dashboardSaludGrid.innerHTML = emptyStateHTML("No hay barajas de salud pública", "Pronto se cargarán nuevos contenidos.");
    }
    if (saludPublicaGrid && saludPublicaGrid.children.length === 0) {
      saludPublicaGrid.innerHTML = emptyStateHTML("No hay barajas de salud pública", "No se encontraron barajas registradas en esta categoría.");
    }

    // Attach click listeners to all dynamically created buttons
    document.querySelectorAll(".deck-card").forEach(card => {
      const deckId = card.getAttribute("data-deck-id");
      
      card.querySelector(".btn-study-now").addEventListener("click", () => startStudy(deckId));
      card.querySelector(".btn-quiz-now").addEventListener("click", () => startQuiz(deckId));
      card.querySelector(".btn-match-now").addEventListener("click", () => startMatch(deckId));
      card.querySelector(".btn-edit-deck").addEventListener("click", () => openDeckManager(deckId));
    });
  }

  // Helper utility to safely escape HTML tags
  function escapeHTML(str) {
    if (!str) return '';
    return str.replace(/[&<>'"]/g, 
      tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
    );
  }

  // Helper utility to shuffle arrays (Fisher-Yates algorithm)
  function shuffle(array) {
    let currentIndex = array.length, randomIndex;
    while (currentIndex !== 0) {
      randomIndex = Math.floor(Math.random() * currentIndex);
      currentIndex--;
      [array[currentIndex], array[randomIndex]] = [array[randomIndex], array[currentIndex]];
    }
    return array;
  }

  // ==========================================================================
  // 4. Study Mode (Flashcards) Operations
  // ==========================================================================
  function startStudy(deckId) {
    const deck = decks.find(d => d.id === deckId);
    if (!deck) return;
    if (deck.cards.length === 0) {
      alert("Esta baraja no tiene tarjetas. Agrega tarjetas antes de estudiar.");
      openDeckManager(deckId);
      return;
    }

    currentDeck = deck;
    studyState.cards = shuffle([...deck.cards]); // Study in randomized order
    studyState.currentIndex = 0;
    studyState.history = [];

    // Set UI
    document.getElementById("study-deck-name").textContent = deck.title;
    switchSection("study");
    showCard(0);
  }

  function showCard(index) {
    studyState.currentIndex = index;
    const card = studyState.cards[index];
    
    // UI elements
    const cardEl = document.getElementById("flashcard");
    const qText = document.getElementById("card-question-text");
    const aText = document.getElementById("card-answer-text");
    const progressText = document.getElementById("study-progress-text");
    const progressPercent = document.getElementById("study-progress-percent");
    const progressFill = document.getElementById("study-progress-fill");
    const evalControls = document.getElementById("evaluation-controls");

    // Make sure card is not flipped initially
    cardEl.classList.remove("flipped");
    evalControls.style.visibility = "hidden";

    // Set texts
    qText.innerHTML = formatMarkdownText(card.question);
    aText.innerHTML = formatMarkdownText(card.answer);

    // Progress bar calculation
    const currentNum = index + 1;
    const total = studyState.cards.length;
    const pct = Math.round((index / total) * 100);
    
    progressText.textContent = `Tarjeta ${currentNum} de ${total}`;
    progressPercent.textContent = `${pct}%`;
    progressFill.style.width = `${pct}%`;
  }

  function flipCard() {
    const cardEl = document.getElementById("flashcard");
    const evalControls = document.getElementById("evaluation-controls");
    
    cardEl.classList.toggle("flipped");
    
    // Toggle evaluation buttons visibility
    if (cardEl.classList.contains("flipped")) {
      evalControls.style.visibility = "visible";
    } else {
      evalControls.style.visibility = "hidden";
    }
  }

  function rateCard(rating) {
    studyState.history.push({
      cardId: studyState.cards[studyState.currentIndex].id,
      rating: rating
    });

    stats.totalCardsStudied++;
    
    const nextIndex = studyState.currentIndex + 1;
    if (nextIndex < studyState.cards.length) {
      showCard(nextIndex);
    } else {
      // Completed last card
      finishStudySession();
    }
  }

  function finishStudySession() {
    stats.sessionsCompleted++;
    saveStats();
    
    // Update progress bar to 100%
    const progressPercent = document.getElementById("study-progress-percent");
    const progressFill = document.getElementById("study-progress-fill");
    progressPercent.textContent = "100%";
    progressFill.style.width = "100%";

    alert("¡Felicidades! Completaste esta sesión de estudio de barajas.");
    switchSection("dashboard");
  }

  // Simple Markdown styling subset parser (supports bold and list/line breaks)
  function formatMarkdownText(text) {
    if (!text) return '';
    let html = escapeHTML(text);
    // Bold: **text**
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    // Bullets: \n- or \n•
    html = html.replace(/\n[-•]\s*(.*?)(?=\n|$)/g, '<br>• $1');
    // Raw breaks
    html = html.replace(/\n/g, '<br>');
    return html;
  }

  // ==========================================================================
  // 5. Quiz Mode Operations
  // ==========================================================================
  function startQuiz(deckId) {
    const deck = decks.find(d => d.id === deckId);
    if (!deck || deck.cards.length < 4) {
      alert("Necesitas al menos 4 tarjetas en esta baraja para poder jugar el modo Quiz.");
      return;
    }

    quizState.deck = deck;
    quizState.cards = shuffle([...deck.cards]); // Shuffle questions
    quizState.currentIndex = 0;
    quizState.score = 0;

    document.getElementById("quiz-deck-name").textContent = deck.title;
    document.getElementById("quiz-question-screen").style.display = "block";
    document.getElementById("quiz-results-screen").style.display = "none";
    
    switchSection("quiz");
    showQuizQuestion(0);
  }

  function showQuizQuestion(index) {
    quizState.currentIndex = index;
    quizState.selectedOption = null;
    
    const card = quizState.cards[index];
    const total = quizState.cards.length;
    
    // Update Question Info
    document.getElementById("quiz-card-number").textContent = `PREGUNTA ${index + 1} DE ${total}`;
    document.getElementById("quiz-question-text").textContent = card.question;
    document.getElementById("quiz-next-btn").style.display = "none";

    // Progress Bar
    const progressPct = (index / total) * 100;
    document.getElementById("quiz-progress-fill").style.width = `${progressPct}%`;

    // Generate Multiple-Choice Answers
    // Correct answer: card.answer
    // Distractors: Select 3 unique random answers from other cards in the deck
    const distractors = [];
    const pool = quizState.deck.cards.filter(c => c.id !== card.id);
    const shuffledPool = shuffle([...pool]);
    
    for (let i = 0; i < Math.min(3, shuffledPool.length); i++) {
      distractors.push(shuffledPool[i].answer);
    }
    
    // In case the deck has fewer unique answers (which is rare but possible), add fallbacks
    while (distractors.length < 3) {
      distractors.push("Definición alternativa no relacionada.");
    }

    // Combine correct answer and distractors, then shuffle
    const options = [card.answer, ...distractors];
    quizState.answers = shuffle(options);

    // Render Options
    const optionsContainer = document.getElementById("quiz-options-container");
    optionsContainer.innerHTML = "";
    
    const letters = ["A", "B", "C", "D"];
    quizState.answers.forEach((ans, i) => {
      const isCorrect = ans === card.answer;
      
      const optionEl = document.createElement("button");
      optionEl.className = "quiz-option";
      optionEl.innerHTML = `
        <span class="quiz-option-letter">${letters[i]}</span>
        <span class="quiz-option-text">${escapeHTML(ans)}</span>
      `;
      
      optionEl.addEventListener("click", () => handleQuizOptionClick(optionEl, isCorrect));
      optionsContainer.appendChild(optionEl);
    });
  }

  function handleQuizOptionClick(optionNode, isCorrect) {
    // Prevent clicking multiple times
    if (quizState.selectedOption !== null) return;
    
    quizState.selectedOption = optionNode;
    const nextBtn = document.getElementById("quiz-next-btn");
    
    if (isCorrect) {
      optionNode.classList.add("correct");
      quizState.score++;
    } else {
      optionNode.classList.add("wrong");
      // Find the correct option node and highlight it green
      const options = document.querySelectorAll(".quiz-option");
      options.forEach((opt, idx) => {
        if (quizState.answers[idx] === quizState.cards[quizState.currentIndex].answer) {
          opt.classList.add("correct");
        }
      });
    }

    // Show Next Button
    nextBtn.style.display = "block";
  }

  function nextQuizQuestion() {
    const nextIndex = quizState.currentIndex + 1;
    if (nextIndex < quizState.cards.length) {
      showQuizQuestion(nextIndex);
    } else {
      showQuizResults();
    }
  }

  function showQuizResults() {
    document.getElementById("quiz-question-screen").style.display = "none";
    document.getElementById("quiz-results-screen").style.display = "block";
    
    const scoreVal = document.getElementById("results-score-text");
    const verdict = document.getElementById("results-verdict");
    const desc = document.getElementById("results-desc");
    
    const total = quizState.cards.length;
    const accuracy = (quizState.score / total) * 100;
    
    scoreVal.textContent = `${quizState.score}/${total}`;
    
    // Verdict messaging
    if (accuracy === 100) {
      verdict.textContent = "¡Perfecto! 🌟";
      desc.textContent = "¡Excelente! Has dominado por completo todos los conceptos de esta baraja.";
    } else if (accuracy >= 80) {
      verdict.textContent = "¡Excelente Trabajo! 🎉";
      desc.textContent = "Tienes un gran entendimiento de la materia. Solo afina unos detalles.";
    } else if (accuracy >= 50) {
      verdict.textContent = "Buen Intento 👍";
      desc.textContent = "Vas por buen camino, pero te recomendamos dar otro repaso con las flashcards.";
    } else {
      verdict.textContent = "A Repasar Más 📚";
      desc.textContent = "El material requiere más estudio. ¡Inténtalo de nuevo, tú puedes!";
    }

    // Update global Stats & session counter
    stats.sessionsCompleted++;
    if (accuracy > stats.bestQuizAccuracy) {
      stats.bestQuizAccuracy = accuracy;
    }
    saveStats();
  }

  // ==========================================================================
  // 6. Match Game Mode Operations
  // ==========================================================================
  function startMatch(deckId) {
    const deck = decks.find(d => d.id === deckId);
    if (!deck || deck.cards.length < 3) {
      alert("Necesitas al menos 3 tarjetas en la baraja para jugar a emparejar.");
      return;
    }

    matchState.deck = deck;
    // Get up to 6 cards (max board size of 12 items is optimal for mobile/desktop layouts)
    const selectCount = Math.min(6, deck.cards.length);
    matchState.cards = shuffle([...deck.cards]).slice(0, selectCount);
    matchState.matchedPairs = 0;
    matchState.selectedCardNode = null;
    matchState.elapsedTime = 0;

    // Reset UI state
    document.getElementById("match-deck-name").textContent = deck.title;
    document.getElementById("match-cards-grid").style.display = "grid";
    document.getElementById("match-victory-screen").style.display = "none";
    document.getElementById("match-timer").textContent = "00.00s";
    
    // Set record display
    const bestRecord = stats.bestMatchTime;
    document.getElementById("match-best-time").textContent = bestRecord ? `${bestRecord.toFixed(2)}s` : "--";

    switchSection("match");
    buildMatchBoard();
    
    // Start Clock
    matchState.startTime = Date.now();
    if (matchState.timerId) clearInterval(matchState.timerId);
    
    matchState.timerId = setInterval(() => {
      const diffMs = Date.now() - matchState.startTime;
      matchState.elapsedTime = diffMs / 1000;
      document.getElementById("match-timer").textContent = `${matchState.elapsedTime.toFixed(2)}s`;
    }, 40);
  }

  function buildMatchBoard() {
    const grid = document.getElementById("match-cards-grid");
    grid.innerHTML = "";

    // Generate 2 items for each card: a Question and an Answer
    const items = [];
    matchState.cards.forEach(card => {
      items.push({
        cardId: card.id,
        text: card.question,
        type: "question"
      });
      items.push({
        cardId: card.id,
        text: card.answer,
        type: "answer"
      });
    });

    // Shuffle board items
    shuffle(items);

    items.forEach(item => {
      const cardEl = document.createElement("div");
      cardEl.className = "match-item-card";
      cardEl.setAttribute("data-card-id", item.cardId);
      cardEl.setAttribute("data-type", item.type);
      
      // Limit text length to prevent breaking cards structure
      let displayText = item.text;
      if (displayText.length > 90) {
        displayText = displayText.substring(0, 85) + "...";
      }
      cardEl.textContent = displayText;

      cardEl.addEventListener("click", () => handleMatchCardClick(cardEl));
      grid.appendChild(cardEl);
    });
  }

  function handleMatchCardClick(cardNode) {
    // Ignore clicked matched cards or double-clicks on active selection
    if (cardNode.classList.contains("matched") || cardNode.classList.contains("incorrect")) return;
    
    const prevNode = matchState.selectedCardNode;
    
    if (prevNode === null) {
      // First selection
      matchState.selectedCardNode = cardNode;
      cardNode.classList.add("selected");
    } else if (prevNode === cardNode) {
      // De-select clicking the same card
      cardNode.classList.remove("selected");
      matchState.selectedCardNode = null;
    } else {
      // Second selection - evaluate match
      const prevId = prevNode.getAttribute("data-card-id");
      const prevType = prevNode.getAttribute("data-type");
      const currId = cardNode.getAttribute("data-card-id");
      const currType = cardNode.getAttribute("data-type");

      // Check if it's the same card ID but different parts (Q&A match)
      if (prevId === currId && prevType !== currType) {
        // MATCH!
        prevNode.classList.remove("selected");
        prevNode.classList.add("matched");
        cardNode.classList.add("matched");
        
        matchState.matchedPairs++;
        matchState.selectedCardNode = null;

        // Win check
        if (matchState.matchedPairs === matchState.cards.length) {
          finishMatchGame();
        }
      } else {
        // MISMATCH - Show temporary red glow, flash shake and then reset
        prevNode.classList.remove("selected");
        prevNode.classList.add("incorrect");
        cardNode.classList.add("incorrect");
        
        matchState.selectedCardNode = null;

        setTimeout(() => {
          prevNode.classList.remove("incorrect");
          cardNode.classList.remove("incorrect");
        }, 600);
      }
    }
  }

  function finishMatchGame() {
    // Stop Timer
    clearInterval(matchState.timerId);
    matchState.timerId = null;
    
    const finalTime = matchState.elapsedTime;
    document.getElementById("match-victory-time").textContent = `${finalTime.toFixed(2)}s`;
    
    // Hide board, show victory panel
    document.getElementById("match-cards-grid").style.display = "none";
    document.getElementById("match-victory-screen").style.display = "block";

    // Update Stats
    stats.sessionsCompleted++;
    if (stats.bestMatchTime === null || finalTime < stats.bestMatchTime) {
      stats.bestMatchTime = finalTime;
    }
    saveStats();
  }

  // ==========================================================================
  // 7. Deck Manager & Editor Operations (CRUD)
  // ==========================================================================
  function openDeckManager(deckId) {
    const deck = decks.find(d => d.id === deckId);
    if (!deck) return;

    currentDeck = deck;
    
    document.getElementById("manager-deck-title").textContent = deck.title;
    document.getElementById("manager-deck-desc").textContent = deck.description || "Sin descripción.";
    document.getElementById("cards-search-input").value = "";
    
    // Open Editor Section & display active editor side-nav item
    document.querySelectorAll(".sidebar-menu .menu-item").forEach(i => i.classList.remove("active"));
    const menuEditor = document.getElementById("menu-deck-manager");
    menuEditor.style.display = "block";
    menuEditor.classList.add("active");

    switchSection("deck-manager");
    renderManagerCards();
  }

  function renderManagerCards(filterText = "") {
    const tbody = document.getElementById("manager-cards-tbody");
    const emptyState = document.getElementById("manager-empty-state");
    const searchVal = filterText.toLowerCase().trim();

    tbody.innerHTML = "";

    const filteredCards = currentDeck.cards.filter(c => 
      c.question.toLowerCase().includes(searchVal) || 
      c.answer.toLowerCase().includes(searchVal)
    );

    if (filteredCards.length === 0) {
      emptyState.style.display = "flex";
      return;
    }
    emptyState.style.display = "none";

    filteredCards.forEach(card => {
      const row = document.createElement("tr");
      row.innerHTML = `
        <td class="card-cell-q">${escapeHTML(card.question)}</td>
        <td class="card-cell-a">${escapeHTML(card.answer)}</td>
        <td class="card-cell-actions">
          <div class="actions-cell-wrapper">
            <button class="btn-icon-only btn-card-edit" title="Editar tarjeta">
              <svg width="12" height="12"><use href="#icon-edit"></use></svg>
            </button>
            <button class="btn-icon-only btn-card-delete" title="Eliminar tarjeta" style="border-color: rgba(244,63,94,0.2); color: hsl(var(--error));">
              <svg width="12" height="12"><use href="#icon-trash"></use></svg>
            </button>
          </div>
        </td>
      `;

      row.querySelector(".btn-card-edit").addEventListener("click", () => openCardModal(card));
      row.querySelector(".btn-card-delete").addEventListener("click", () => deleteCard(card.id));
      
      tbody.appendChild(row);
    });
  }

  // CRUD Deck
  function createDeck(title, description, icon) {
    const newId = "deck-" + Date.now();
    const newDeck = {
      id: newId,
      title: title,
      description: description,
      icon: icon || "book-open",
      cards: []
    };
    decks.push(newDeck);
    saveDecks();
    renderDecks();
    openDeckManager(newId);
  }

  function deleteDeck(deckId) {
    if (!confirm("¿Estás seguro de que quieres eliminar esta baraja por completo? Esta acción no se puede deshacer.")) return;
    
    decks = decks.filter(d => d.id !== deckId);
    saveDecks();
    renderDecks();
    switchSection("decks");
    
    // Highlight Mis Barajas
    document.querySelectorAll(".sidebar-menu .menu-item").forEach(i => i.classList.remove("active"));
    document.querySelector('[data-target="decks"]').classList.add("active");
  }

  // CRUD Cards
  function openCardModal(card = null) {
    const modal = document.getElementById("modal-card");
    const title = document.getElementById("modal-card-title");
    const qInput = document.getElementById("card-question-input");
    const aInput = document.getElementById("card-answer-input");
    const idInput = document.getElementById("form-card-id");

    if (card) {
      title.textContent = "Editar Tarjeta";
      qInput.value = card.question;
      aInput.value = card.answer;
      idInput.value = card.id;
    } else {
      title.textContent = "Nueva Tarjeta";
      qInput.value = "";
      aInput.value = "";
      idInput.value = "";
    }

    modal.classList.add("active");
  }

  function saveCardFromForm() {
    const id = document.getElementById("form-card-id").value;
    const question = document.getElementById("card-question-input").value.trim();
    const answer = document.getElementById("card-answer-input").value.trim();
    
    if (!currentDeck) return;

    if (id) {
      // Edit
      const card = currentDeck.cards.find(c => c.id === id);
      if (card) {
        card.question = question;
        card.answer = answer;
      }
    } else {
      // Create
      currentDeck.cards.push({
        id: "card-" + Date.now(),
        question: question,
        answer: answer
      });
    }

    saveDecks();
    renderDecks();
    renderManagerCards(document.getElementById("cards-search-input").value);
    closeModals();
  }

  function deleteCard(cardId) {
    if (!currentDeck) return;
    if (!confirm("¿Eliminar esta tarjeta?")) return;
    
    currentDeck.cards = currentDeck.cards.filter(c => c.id !== cardId);
    saveDecks();
    renderDecks();
    renderManagerCards(document.getElementById("cards-search-input").value);
  }

  // ==========================================================================
  // 8. Import/Export Operations
  // ==========================================================================
  function exportDeck(deck) {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(deck, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    
    // File name format
    const name = deck.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    downloadAnchor.setAttribute("download", `brainflip-deck-${name}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  }

  function importDeck(type, rawData) {
    try {
      if (type === "json") {
        const imported = JSON.parse(rawData);
        if (!imported.title || !Array.isArray(imported.cards)) {
          throw new Error("Estructura JSON inválida. Debe incluir un título y una lista de tarjetas.");
        }
        
        const newDeck = {
          id: "deck-" + Date.now(),
          title: imported.title,
          description: imported.description || "Baraja importada.",
          icon: imported.icon || "book-open",
          cards: imported.cards.map(c => ({
            id: c.id || "card-" + Math.random().toString(36).substr(2, 9),
            question: c.question || "Pregunta vacía",
            answer: c.answer || "Respuesta vacía"
          }))
        };
        
        decks.push(newDeck);
        saveDecks();
        renderDecks();
        alert(`¡Importación exitosa! Se importó la baraja "${newDeck.title}" con ${newDeck.cards.length} tarjetas.`);
      } else if (type === "txt-tab") {
        // Tab-separated parser (or -> arrow parser)
        const lines = rawData.split("\n");
        const cards = [];
        
        lines.forEach(line => {
          if (!line.trim()) return;
          
          let parts = [];
          if (line.includes("\t")) {
            parts = line.split("\t");
          } else if (line.includes("->")) {
            parts = line.split("->");
          }
          
          if (parts.length >= 2) {
            cards.push({
              id: "card-" + Math.random().toString(36).substr(2, 9),
              question: parts[0].trim(),
              answer: parts.slice(1).join("->").trim()
            });
          }
        });

        if (cards.length === 0) {
          throw new Error("No se encontraron separadores tabulados (Tab) o flechas (->) para extraer tarjetas.");
        }

        const newDeck = {
          id: "deck-" + Date.now(),
          title: "Baraja Importada Texto - " + new Date().toLocaleDateString(),
          description: "Generada desde importación de texto.",
          icon: "book-open",
          cards: cards
        };

        decks.push(newDeck);
        saveDecks();
        renderDecks();
        alert(`¡Importación exitosa! Se creó la baraja con ${cards.length} tarjetas.`);
      }
      
      closeModals();
      switchSection("decks");
    } catch (e) {
      alert(`Error al importar: ${e.message}`);
    }
  }

  // ==========================================================================
  // 9. Event Listeners Config
  // ==========================================================================
  function setupEventListeners() {
    // Back navigation buttons
    document.getElementById("study-back").addEventListener("click", () => switchSection("dashboard"));
    document.getElementById("quiz-back").addEventListener("click", () => switchSection("dashboard"));
    document.getElementById("match-back").addEventListener("click", () => switchSection("dashboard"));
    
    // Card flipping interaction
    document.getElementById("flashcard").addEventListener("click", flipCard);
    
    // Evaluation rating clicks
    document.querySelectorAll(".feedback-btn").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation(); // Avoid triggering double flips
        const rating = parseInt(btn.getAttribute("data-score"));
        rateCard(rating);
      });
    });

    // Quiz next and retry actions
    document.getElementById("quiz-next-btn").addEventListener("click", nextQuizQuestion);
    document.getElementById("quiz-btn-restart").addEventListener("click", () => startQuiz(quizState.deck.id));
    document.getElementById("quiz-btn-exit").addEventListener("click", () => switchSection("dashboard"));

    // Match game victory actions
    document.getElementById("match-btn-restart").addEventListener("click", () => startMatch(matchState.deck.id));
    document.getElementById("match-btn-exit").addEventListener("click", () => switchSection("dashboard"));

    // Deck manager filters
    document.getElementById("cards-search-input").addEventListener("input", (e) => {
      renderManagerCards(e.target.value);
    });

    document.getElementById("add-card-btn").addEventListener("click", () => openCardModal(null));
    document.getElementById("manager-btn-export").addEventListener("click", () => {
      if (currentDeck) exportDeck(currentDeck);
    });
    
    document.getElementById("manager-btn-delete-deck").addEventListener("click", () => {
      if (currentDeck) deleteDeck(currentDeck.id);
    });

    // Modals visibility toggles
    document.getElementById("create-deck-btn").addEventListener("click", () => {
      document.getElementById("form-deck-id").value = "";
      document.getElementById("deck-title-input").value = "";
      document.getElementById("deck-desc-input").value = "";
      document.getElementById("deck-icon-input").value = "briefcase";
      document.getElementById("modal-deck-title").textContent = "Nueva Baraja";
      document.getElementById("modal-deck").classList.add("active");
    });

    document.getElementById("import-deck-btn").addEventListener("click", () => {
      document.getElementById("import-data-input").value = "";
      document.getElementById("modal-import").classList.add("active");
    });

    // Forms submissions
    document.getElementById("deck-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const title = document.getElementById("deck-title-input").value.trim();
      const desc = document.getElementById("deck-desc-input").value.trim();
      const icon = document.getElementById("deck-icon-input").value;
      createDeck(title, desc, icon);
      closeModals();
    });

    document.getElementById("card-form").addEventListener("submit", (e) => {
      e.preventDefault();
      saveCardFromForm();
    });

    document.getElementById("import-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const type = document.getElementById("import-type").value;
      const data = document.getElementById("import-data-input").value;
      importDeck(type, data);
    });

    // Close Modals buttons (cancel & times icons)
    document.querySelectorAll(".modal-close-btn, .modal-cancel-btn").forEach(btn => {
      btn.addEventListener("click", closeModals);
    });

    // Keyboard controls for Flashcards study mode
    document.addEventListener("keydown", (e) => {
      if (activeSection !== "study") return;
      
      // Ignore key events when user typing in fields
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      
      if (e.code === "Space") {
        e.preventDefault();
        flipCard();
      } else if (e.key === "1" || e.key === "2" || e.key === "3") {
        const ratingControls = document.getElementById("evaluation-controls");
        // Only allow rating if card is flipped (visible options)
        if (ratingControls.style.visibility === "visible") {
          rateCard(parseInt(e.key));
        }
      }
    });
  }

  function closeModals() {
    document.querySelectorAll(".modal-overlay").forEach(modal => {
      modal.classList.remove("active");
    });
  }
  
  // Launch App
  init();
});
