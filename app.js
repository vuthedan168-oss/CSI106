/**
 * Core Application Logic for Antigravity Quizizz
 */

// Sound Synthesizer using Web Audio API
const AudioSynth = {
  ctx: null,
  init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
  },
  playCorrect() {
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      
      // Arpeggio: C5 -> E5 -> G5
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.setValueAtTime(659.25, now + 0.08); // E5
      osc.frequency.setValueAtTime(783.99, now + 0.16); // G5
      
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.45);
      
      osc.start(now);
      osc.stop(now + 0.45);
    } catch (e) {
      console.warn("Audio Context error:", e);
    }
  },
  playWrong() {
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      
      // Slide down buzz: F3 (174Hz) -> C3 (130Hz)
      osc.frequency.setValueAtTime(174.61, now);
      osc.frequency.exponentialRampToValueAtTime(110.00, now + 0.35);
      
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
      
      osc.start(now);
      osc.stop(now + 0.35);
    } catch (e) {
      console.warn("Audio Context error:", e);
    }
  }
};

// Canvas Confetti Particles
const Confetti = {
  canvas: null,
  ctx: null,
  particles: [],
  animationId: null,
  colors: ['#8f43ff', '#ec4899', '#3b82f6', '#10b981', '#f59e0b', '#ff4500'],
  
  init() {
    this.canvas = document.getElementById('confetti-canvas');
    if (this.canvas) {
      this.ctx = this.canvas.getContext('2d');
      this.resizeCanvas();
      window.addEventListener('resize', () => this.resizeCanvas());
    }
  },
  
  resizeCanvas() {
    if (this.canvas) {
      this.canvas.width = window.innerWidth;
      this.canvas.height = window.innerHeight;
    }
  },
  
  spawn() {
    this.init();
    if (!this.canvas) return;
    
    this.particles = [];
    cancelAnimationFrame(this.animationId);
    
    // Spawn 150 particles
    for (let i = 0; i < 150; i++) {
      this.particles.push({
        x: Math.random() * this.canvas.width,
        y: Math.random() * this.canvas.height - this.canvas.height, // Spawn above screen
        r: Math.random() * 6 + 4,
        d: Math.random() * this.canvas.height,
        color: this.colors[Math.floor(Math.random() * this.colors.length)],
        tilt: Math.random() * 10 - 5,
        tiltAngleIncremental: Math.random() * 0.07 + 0.02,
        tiltAngle: 0,
        speedX: Math.random() * 4 - 2,
        speedY: Math.random() * 3 + 4
      });
    }
    
    this.loop();
  },
  
  loop() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    
    let active = false;
    this.particles.forEach(p => {
      p.tiltAngle += p.tiltAngleIncremental;
      p.y += p.speedY;
      p.x += p.speedX;
      p.tilt = Math.sin(p.tiltAngle) * 12;
      
      if (p.y <= this.canvas.height) {
        active = true;
      }
      
      this.ctx.beginPath();
      this.ctx.lineWidth = p.r;
      this.ctx.strokeStyle = p.color;
      this.ctx.moveTo(p.x + p.tilt + p.r / 2, p.y);
      this.ctx.lineTo(p.x + p.tilt, p.y + p.tilt + p.r / 2);
      this.ctx.stroke();
    });
    
    if (active) {
      this.animationId = requestAnimationFrame(() => this.loop());
    } else {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }
};

// State Manager
const State = {
  quizzes: [],
  currentEditingQuiz: null,
  
  // Game Play State variables
  activeQuiz: null,
  isMistakeRetryMode: false,
  originalQuizId: null, // Track parent quiz during retry
  currentQuestionIndex: 0,
  score: 0,
  streak: 0,
  maxStreak: 0,
  timerInterval: null,
  timeLeft: 30, // seconds per question
  timeStarted: null,
  totalTimeSpent: 0,
  userAnswers: [], // Array to log user inputs

  // Chế độ dịch song ngữ khi làm bài — bật/tắt bằng nút "Dịch" trong Play view
  translateMode: false,

  // Checkpoint (milestone every 10 questions) state
  lastCheckpointIndex: 0,
  checkpointPause: null,
  isCheckpointRetrySession: false,

  loadFromLocalStorage() {
    const rawData = localStorage.getItem('antigravity_quizzes');
    if (rawData) {
      try {
        this.quizzes = JSON.parse(rawData);
      } catch (e) {
        console.error("Failed to parse quizzes from local storage", e);
        this.quizzes = [];
      }
    } else {
      // Load sample quiz if empty to guide user
      this.quizzes = [this.getSampleQuiz()];
      this.saveToLocalStorage();
    }
  },

  saveToLocalStorage() {
    localStorage.setItem('antigravity_quizzes', JSON.stringify(this.quizzes));
  },

  deleteQuiz(id) {
    this.quizzes = this.quizzes.filter(q => q.id !== id);
    this.saveToLocalStorage();
    renderQuizzesList();
  },

  getSampleQuiz() {
    return {
      id: 'quiz_sample',
      title: 'Đề mẫu: Kiến thức tổng hợp',
      created: Date.now(),
      questions: [
        {
          id: 'q_sample_1',
          text: 'Thủ đô của Việt Nam là thành phố nào?',
          options: [
            { letter: 'A', text: 'Thành phố Hồ Chí Minh' },
            { letter: 'B', text: 'Đà Nẵng' },
            { letter: 'C', text: 'Hà Nội' },
            { letter: 'D', text: 'Hải Phòng' }
          ],
          correct: 'C'
        },
        {
          id: 'q_sample_2',
          text: 'Hành tinh nào trong hệ mặt trời được gọi là Hành tinh Đỏ?',
          options: [
            { letter: 'A', text: 'Kim tinh (Venus)' },
            { letter: 'B', text: 'Hỏa tinh (Mars)' },
            { letter: 'C', text: 'Mộc tinh (Jupiter)' },
            { letter: 'D', text: 'Thổ tinh (Saturn)' }
          ],
          correct: 'B'
        },
        {
          id: 'q_sample_3',
          text: 'Công thức hóa học của nước tinh khiết là gì?',
          options: [
            { letter: 'A', text: 'CO2' },
            { letter: 'B', text: 'NaCl' },
            { letter: 'C', text: 'H2O' },
            { letter: 'D', text: 'O2' }
          ],
          correct: 'C'
        }
      ]
    };
  }
};

// DOM Elements
const elements = {
  themeToggle: document.getElementById('theme-toggle-btn'),
  dropZone: document.getElementById('drop-zone'),
  fileInput: document.getElementById('file-input'),
  quizzesList: document.getElementById('quizzes-list'),
  quizCountBadge: document.getElementById('quiz-count-badge'),
  
  // Views
  dashboardView: document.getElementById('dashboard-view'),
  reviewView: document.getElementById('review-view'),
  playView: document.getElementById('play-view'),
  resultsView: document.getElementById('results-view'),
  
  // Review elements
  reviewBackBtn: document.getElementById('review-back-btn'),
  quizTitleInput: document.getElementById('quiz-title-input'),
  reviewQuestionsList: document.getElementById('review-questions-list'),
  addQuestionBtn: document.getElementById('add-question-btn'),
  cancelReviewBtn: document.getElementById('cancel-review-btn'),
  saveExitBtn: document.getElementById('save-exit-btn'),
  savePlayBtn: document.getElementById('save-play-btn'),
  
  // Play elements
  quitPlayBtn: document.getElementById('quit-play-btn'),
  playTitle: document.getElementById('play-title'),
  playScore: document.getElementById('play-score'),
  playStreak: document.getElementById('play-streak'),
  playStreakBadge: document.getElementById('play-streak-badge'),
  playProgress: document.getElementById('play-progress'),
  currentQuestionNum: document.getElementById('current-question-num'),
  totalQuestionsNum: document.getElementById('total-questions-num'),
  timeLeft: document.getElementById('time-left'),
  playQuestionText: document.getElementById('play-question-text'),
  playOptionsGrid: document.getElementById('play-options-grid'),
  questionCard: document.getElementById('question-card'),
  
  // Feedback panel
  feedbackPanel: document.getElementById('feedback-panel'),
  feedbackIcon: document.getElementById('feedback-icon'),
  feedbackIconWrap: document.getElementById('feedback-icon-wrap'),
  feedbackTitle: document.getElementById('feedback-title'),
  feedbackMessage: document.getElementById('feedback-message'),
  nextQuestionBtn: document.getElementById('next-question-btn'),
  
  // Results elements
  resultsHeading: document.getElementById('results-heading'),
  resultsSubheading: document.getElementById('results-subheading'),
  accuracyCircle: document.getElementById('accuracy-circle'),
  accuracyValue: document.getElementById('accuracy-value'),
  correctCount: document.getElementById('correct-count'),
  maxStreak: document.getElementById('max-streak'),
  timeSpent: document.getElementById('time-spent'),
  retryMistakesBtn: document.getElementById('retry-mistakes-btn'),
  restartQuizBtn: document.getElementById('restart-quiz-btn'),
  goHomeBtn: document.getElementById('go-home-btn'),
  resultsReviewList: document.getElementById('results-review-list'),

  // AI Settings Modal
  apiSettingsBtn: document.getElementById('api-settings-btn'),
  apiKeyModal: document.getElementById('api-key-modal'),
  closeModalBtn: document.getElementById('close-modal-btn'),
  geminiKeyInput: document.getElementById('gemini-key-input'),
  testApiBtn: document.getElementById('test-api-btn'),
  saveApiBtn: document.getElementById('save-api-btn'),
  apiStatusMsg: document.getElementById('api-status-msg'),
  timePerQuestionSelect: document.getElementById('time-per-question-select'),
  checkpointModal: document.getElementById('checkpoint-modal'),
  checkpointProgress: document.getElementById('checkpoint-progress'),
  checkpointStats: document.getElementById('checkpoint-stats'),
  checkpointRetryBtn: document.getElementById('checkpoint-retry-btn'),
  checkpointContinueBtn: document.getElementById('checkpoint-continue-btn'),

  // AI Chat Sidebar
  aiChatSidebar: document.getElementById('ai-chat-sidebar'),
  clearChatBtn: document.getElementById('clear-chat-btn'),
  closeChatBtn: document.getElementById('close-chat-btn'),
  aiChatMessages: document.getElementById('ai-chat-messages'),
  aiChatInput: document.getElementById('ai-chat-input'),
  aiChatSendBtn: document.getElementById('ai-chat-send-btn'),
  aiExplainBtn: document.getElementById('ai-explain-btn'),
  translateBtn: document.getElementById('translate-btn')
};
// Initialize App
window.addEventListener('DOMContentLoaded', () => {
  State.loadFromLocalStorage();
  initTheme();
  setupEventListeners();
  renderQuizzesList();
});

// Theme System
function initTheme() {
  const savedTheme = localStorage.getItem('theme') || 'dark';
  document.body.setAttribute('data-theme', savedTheme);
  updateThemeIcon(savedTheme);
}

function toggleTheme() {
  const currentTheme = document.body.getAttribute('data-theme') || 'dark';
  const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
  document.body.setAttribute('data-theme', newTheme);
  localStorage.setItem('theme', newTheme);
  updateThemeIcon(newTheme);
}

function updateThemeIcon(theme) {
  const icon = elements.themeToggle.querySelector('i');
  if (theme === 'dark') {
    icon.className = 'fa-solid fa-sun';
  } else {
    icon.className = 'fa-solid fa-moon';
  }
}

// View Controller
function showView(viewElement) {
  // Hide all views
  document.querySelectorAll('.view').forEach(v => {
    v.classList.remove('active');
    v.style.display = 'none';
  });
  
  // Show target view
  viewElement.style.display = 'block';
  setTimeout(() => {
    viewElement.classList.add('active');
  }, 50);
}

// Event Listeners Setup
function setupEventListeners() {
  // Theme Toggle
  elements.themeToggle.addEventListener('click', toggleTheme);

  // File Upload Handlers
  elements.dropZone.addEventListener('click', () => elements.fileInput.click());
  elements.fileInput.addEventListener('change', handleFileSelect);
  
  elements.dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    elements.dropZone.classList.add('dragover');
  });
  
  elements.dropZone.addEventListener('dragleave', () => {
    elements.dropZone.classList.remove('dragover');
  });
  
  elements.dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    elements.dropZone.classList.remove('dragover');
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      processFile(files[0]);
    }
  });

  // Review & Editor Action Events
  elements.reviewBackBtn.addEventListener('click', () => showView(elements.dashboardView));
  elements.cancelReviewBtn.addEventListener('click', () => {
    if (confirm("Bạn có chắc chắn muốn hủy bỏ các thay đổi?")) {
      showView(elements.dashboardView);
    }
  });
  
  elements.addQuestionBtn.addEventListener('click', () => {
    const newQ = {
      id: 'q_' + Math.random().toString(36).substr(2, 9),
      text: 'Câu hỏi mới là gì?',
      options: [
        { letter: 'A', text: 'Đáp án A' },
        { letter: 'B', text: 'Đáp án B' },
        { letter: 'C', text: 'Đáp án C' },
        { letter: 'D', text: 'Đáp án D' }
      ],
      correct: ['A']
    };
    State.currentEditingQuiz.questions.push(newQ);
    renderQuestionEditorCard(newQ, State.currentEditingQuiz.questions.length - 1);
    
    // Scroll to bottom
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  });

  elements.saveExitBtn.addEventListener('click', () => {
    if (saveCurrentEditingQuiz()) {
      renderQuizzesList();
      showView(elements.dashboardView);
    }
  });

  elements.savePlayBtn.addEventListener('click', () => {
    if (saveCurrentEditingQuiz()) {
      startQuiz(State.currentEditingQuiz, false, true);
    }
  });

  // Play controls
elements.quitPlayBtn.addEventListener('click', () => {
    if (confirm("Bạn có muốn thoát khỏi lượt chơi này không? Tiến trình sẽ không được lưu.")) {
        clearInterval(State.timerInterval);
        
        // Xóa tiến trình khi người dùng chủ động thoát
        clearProgress(State.activeQuiz.id);
        
        showView(elements.dashboardView);
    }
});
  elements.nextQuestionBtn.addEventListener('click', goToNextQuestion);

  // Result controls
  elements.goHomeBtn.addEventListener('click', () => {
    showView(elements.dashboardView);
    renderQuizzesList();
  });
  
  elements.restartQuizBtn.addEventListener('click', () => {
    const quizToPlay = State.isMistakeRetryMode 
      ? State.activeQuiz 
      : State.quizzes.find(q => q.id === State.activeQuiz.id);
    
    if (quizToPlay) {
      // "Làm lại từ đầu" nghĩa là bắt đầu MỚI HOÀN TOÀN: xóa tiến trình cũ
      // (nếu có) và không hỏi khôi phục, luôn xáo trộn câu hỏi lại từ đầu.
      if (!State.isMistakeRetryMode) {
        clearProgress(quizToPlay.id);
      }
      startQuiz(quizToPlay, State.isMistakeRetryMode, true);
    }
  });

  elements.retryMistakesBtn.addEventListener('click', startMistakeRetry);

  // Checkpoint milestone modal
  elements.checkpointContinueBtn.addEventListener('click', checkpointContinue);
  elements.checkpointRetryBtn.addEventListener('click', checkpointRetryMistakes);

  // AI Settings Modal Event Listeners
  elements.apiSettingsBtn.addEventListener('click', openApiModal);
  elements.closeModalBtn.addEventListener('click', closeApiModal);
  elements.testApiBtn.addEventListener('click', testGeminiConnection);
  elements.saveApiBtn.addEventListener('click', saveGeminiApiKey);
  
  // Close modal when clicking outside
  elements.apiKeyModal.addEventListener('click', (e) => {
    if (e.target === elements.apiKeyModal) closeApiModal();
  });

  // AI Chat Sidebar Event Listeners
  elements.aiExplainBtn.addEventListener('click', explainCurrentQuestionWithAi);

  if (elements.translateBtn) {
    elements.translateBtn.addEventListener('click', () => {
      if (!State.activeQuiz) return;
      const q = State.activeQuiz.questions[State.currentQuestionIndex];
      if (State.translateMode) {
        // Tắt dịch -> quay lại bản gốc ngay lập tức, không cần gọi AI lại
        State.translateMode = false;
        renderOriginalContent(q);
        updateTranslateButtonUI('idle');
      } else {
        State.translateMode = true;
        updateTranslateButtonUI('loading');
        applyTranslationView(q);
      }
    });
  }
  elements.closeChatBtn.addEventListener('click', closeAiSidebar);
  elements.clearChatBtn.addEventListener('click', clearAiChatHistory);
  elements.aiChatSendBtn.addEventListener('click', sendUserChatMessage);
  
  // Send chat on Enter key in textarea
  elements.aiChatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendUserChatMessage();
    }
  });
}

// --------------------------------------------------------------------------
// AI ASSISTANT (Google Gemini Integration)
// --------------------------------------------------------------------------

const GEMINI_STORAGE_KEY = 'antigravity_gemini_api_key';
const GEMINI_MODEL = 'gemini-2.5-flash';

// Renders LaTeX-style math (e.g. $O(n \log n)$) inside an element using KaTeX
function renderMathIn(el) {
  if (!el || !window.renderMathInElement) return;
  try {
    window.renderMathInElement(el, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false },
        { left: '\\(', right: '\\)', display: false },
        { left: '\\[', right: '\\]', display: true }
      ],
      throwOnError: false
    });
  } catch (e) {
    console.warn('KaTeX render failed:', e);
  }
}

// Holds info about which question is currently being discussed in the chat
let aiChatContext = null;
// Running history of the current chat conversation (for follow-up context)
let aiChatHistory = [];

function getGeminiApiKey() {
  return (localStorage.getItem(GEMINI_STORAGE_KEY) || '').trim();
}

function setApiStatus(message, type) {
  elements.apiStatusMsg.textContent = message;
  elements.apiStatusMsg.className = 'api-status-msg' + (type ? ' ' + type : '');
}

function openApiModal() {
  elements.geminiKeyInput.value = getGeminiApiKey();
  elements.timePerQuestionSelect.value = String(getTimePerQuestion());
  setApiStatus('', '');
  elements.apiKeyModal.classList.add('active');
}

function closeApiModal() {
  elements.apiKeyModal.classList.remove('active');
}

async function testGeminiConnection() {
  const key = elements.geminiKeyInput.value.trim();
  if (!key) {
    setApiStatus('Vui lòng nhập API Key trước khi kiểm tra.', 'error');
    return;
  }

  const originalHtml = elements.testApiBtn.innerHTML;
  elements.testApiBtn.disabled = true;
  elements.testApiBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang kiểm tra...';
  setApiStatus('Đang kết nối tới Gemini...', '');

  try {
    await callGeminiAPI('Trả lời đúng 1 từ: OK', key);
    setApiStatus('✅ Kết nối thành công! API Key hợp lệ.', 'success');
  } catch (err) {
    setApiStatus('❌ Kết nối thất bại: ' + err.message, 'error');
  } finally {
    elements.testApiBtn.disabled = false;
    elements.testApiBtn.innerHTML = originalHtml;
  }
}

function saveGeminiApiKey() {
  const timeVal = elements.timePerQuestionSelect.value;
  localStorage.setItem('antigravity_time_per_question', timeVal);

  const key = elements.geminiKeyInput.value.trim();
  if (!key) {
    setApiStatus('Đã lưu thời gian làm bài. (Chưa nhập API Key nên tính năng AI vẫn tắt)', 'error');
    setTimeout(closeApiModal, 1400);
    return;
  }
  localStorage.setItem(GEMINI_STORAGE_KEY, key);
  setApiStatus('✅ Đã lưu cài đặt thành công!', 'success');
  setTimeout(closeApiModal, 900);
}

// Core function to call the Gemini API. Returns the plain text response.
async function callGeminiAPI(prompt, apiKeyOverride) {
  const key = apiKeyOverride || getGeminiApiKey();
  if (!key) {
    const err = new Error('Chưa cấu hình API Key. Vui lòng bấm vào biểu tượng chìa khóa ở góc trên để thêm API Key Gemini.');
    err.code = 'NO_KEY';
    throw err;
  }

  let res;
  try {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }]
        })
      }
    );
  } catch (networkErr) {
    throw new Error('Không thể kết nối mạng tới Gemini. Kiểm tra lại kết nối Internet.');
  }

  let data;
  try {
    data = await res.json();
  } catch (e) {
    data = null;
  }

  if (!res.ok) {
    const msg = (data && data.error && data.error.message) || `Lỗi HTTP ${res.status}`;
    throw new Error(msg);
  }

  const text = data && data.candidates && data.candidates[0] &&
    data.candidates[0].content && data.candidates[0].content.parts
    ? data.candidates[0].content.parts.map(p => p.text || '').join('')
    : '';

  if (!text) {
    throw new Error('AI không trả về nội dung. Có thể câu hỏi bị chặn bởi bộ lọc an toàn, hãy thử lại.');
  }

  return text;
}

function renderAiMarkdown(text) {
  if (window.marked && typeof window.marked.parse === 'function') {
    try {
      return window.marked.parse(text);
    } catch (e) {
      // fall through to plain rendering
    }
  }
  return escapeHtml(text).replace(/\n/g, '<br>');
}

function openAiSidebar() {
  elements.aiChatSidebar.classList.add('active');
}

function closeAiSidebar() {
  elements.aiChatSidebar.classList.remove('active');
}

function clearAiChatHistory() {
  aiChatHistory = [];
  elements.aiChatMessages.innerHTML = '';
  appendAiWelcomeBubble();
}

function appendAiWelcomeBubble() {
  appendChatBubble(
    'ai',
    renderAiMarkdown('Chào bạn! Mình là trợ lý AI. Hãy hỏi mình bất cứ điều gì bạn chưa hiểu về câu hỏi này nhé.'),
    true
  );
}

function appendChatBubble(role, content, isHtml) {
  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble ' + (role === 'user' ? 'user' : 'ai');
  if (isHtml) {
    bubble.innerHTML = content;
  } else {
    bubble.textContent = content;
  }
  elements.aiChatMessages.appendChild(bubble);
  elements.aiChatMessages.scrollTop = elements.aiChatMessages.scrollHeight;
  return bubble;
}

function appendShimmerBubble() {
  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble ai shimmer';
  bubble.innerHTML = '<div class="shimmer-dot"></div><div class="shimmer-dot"></div><div class="shimmer-dot"></div>';
  elements.aiChatMessages.appendChild(bubble);
  elements.aiChatMessages.scrollTop = elements.aiChatMessages.scrollHeight;
  return bubble;
}

function buildOptionsText(options) {
  return options.map(o => `${o.letter}. ${o.text}`).join('\n');
}

// Triggered by the brain icon on the live Play screen
function explainCurrentQuestionWithAi() {
  if (!State.activeQuiz) return;
  const q = State.activeQuiz.questions[State.currentQuestionIndex];
  aiChatContext = {
    questionText: q.text,
    optionsText: buildOptionsText(q.options),
    correctLetter: getCorrectLetters(q).join(', '),
    chosenLetter: null
  };
  openChatWithContext();
}

// Triggered by the "Giải thích câu này bằng AI" button on the Results review sheet
function explainQuestionFromReviewSheet(idx) {
  const ans = State.userAnswers[idx];
  if (!ans) return;
  aiChatContext = {
    questionText: ans.questionText,
    optionsText: buildOptionsText(ans.options),
    correctLetter: getCorrectLetters(ans).join(', '),
    chosenLetter: ans.isCorrect ? null : getChosenLetters(ans).join(', ')
  };
  openChatWithContext();
}

function openChatWithContext() {
  if (!getGeminiApiKey()) {
    openApiModal();
    setApiStatus('Vui lòng nhập và lưu API Key để dùng Trợ lý AI.', 'error');
    return;
  }

  aiChatHistory = [];
  elements.aiChatMessages.innerHTML = '';
  openAiSidebar();
  requestAiExplanation();
}

async function requestAiExplanation() {
  const ctx = aiChatContext;
  if (!ctx) return;

  let prompt;
  if (ctx.chosenLetter) {
    prompt = `Bạn là một gia sư thân thiện, giải thích bằng tiếng Việt, ngắn gọn, dễ hiểu, dùng định dạng Markdown (in đậm ý chính, có thể dùng gạch đầu dòng).
Đây là một câu hỏi trắc nghiệm học sinh vừa làm SAI:
Câu hỏi: "${ctx.questionText}"
Các đáp án:
${ctx.optionsText}
Đáp án đúng: ${ctx.correctLetter}
Học sinh đã chọn: ${ctx.chosenLetter}

Hãy giải thích vì sao đáp án ${ctx.correctLetter} là đúng, và chỉ ra lý do khiến đáp án ${ctx.chosenLetter} sai (nếu có thể liên hệ hiểu lầm thường gặp). Trả lời trong khoảng 4-6 câu.`;
  } else {
    prompt = `Bạn là một gia sư thân thiện, giải thích bằng tiếng Việt, ngắn gọn, dễ hiểu, dùng định dạng Markdown (in đậm ý chính, có thể dùng gạch đầu dòng).
Đây là một câu hỏi trắc nghiệm:
Câu hỏi: "${ctx.questionText}"
Các đáp án:
${ctx.optionsText}
Đáp án đúng: ${ctx.correctLetter}

Hãy giải thích ngắn gọn vì sao đáp án đó đúng, giúp học sinh hiểu rõ bản chất kiến thức. Trả lời trong khoảng 3-5 câu.`;
  }

  const shimmer = appendShimmerBubble();
  try {
    const responseText = await callGeminiAPI(prompt);
    shimmer.remove();
    appendChatBubble('ai', renderAiMarkdown(responseText), true);
    aiChatHistory.push({ role: 'user', text: prompt });
    aiChatHistory.push({ role: 'model', text: responseText });
  } catch (err) {
    shimmer.remove();
    appendChatBubble('ai', renderAiMarkdown('⚠️ Không thể lấy giải thích từ AI: ' + err.message), true);
  }
}

async function sendUserChatMessage() {
  const text = elements.aiChatInput.value.trim();
  if (!text) return;

  if (!getGeminiApiKey()) {
    closeAiSidebar();
    openApiModal();
    setApiStatus('Vui lòng cấu hình API Key trước khi chat với AI.', 'error');
    return;
  }

  elements.aiChatInput.value = '';
  appendChatBubble('user', escapeHtml(text), true);

  let contextPrefix = '';
  if (aiChatContext) {
    contextPrefix = `Bối cảnh câu hỏi đang thảo luận:
Câu hỏi: "${aiChatContext.questionText}"
Các đáp án:
${aiChatContext.optionsText}
Đáp án đúng: ${aiChatContext.correctLetter}

`;
  }

  const historyText = aiChatHistory
    .map(h => (h.role === 'user' ? 'Người dùng: ' : 'Trợ lý: ') + h.text)
    .join('\n');

  const prompt = `${contextPrefix}${historyText ? historyText + '\n' : ''}Người dùng hỏi tiếp: ${text}

Hãy trả lời ngắn gọn, rõ ràng bằng tiếng Việt, dùng định dạng Markdown.`;

  const shimmer = appendShimmerBubble();
  try {
    const responseText = await callGeminiAPI(prompt);
    shimmer.remove();
    appendChatBubble('ai', renderAiMarkdown(responseText), true);
    aiChatHistory.push({ role: 'user', text });
    aiChatHistory.push({ role: 'model', text: responseText });
  } catch (err) {
    shimmer.remove();
    appendChatBubble('ai', renderAiMarkdown('⚠️ Lỗi: ' + err.message), true);
  }
}

// --------------------------------------------------------------------------
// ANSWER MODEL HELPERS
// Câu hỏi có thể có 1 hoặc NHIỀU đáp án đúng. Để tương thích ngược với các
// bộ đề cũ đã lưu (q.correct là chuỗi 1 ký tự, ví dụ 'C'), các hàm dưới đây
// luôn chuẩn hoá về dạng mảng chữ cái, dù dữ liệu gốc là chuỗi hay mảng.
// --------------------------------------------------------------------------
function toLetterArray(value) {
  if (Array.isArray(value)) {
    return value.map(v => String(v).toUpperCase()).filter(Boolean);
  }
  if (typeof value === 'string' && value.trim()) {
    return value.toUpperCase().split(/[,;\/\s]+/).filter(Boolean);
  }
  return [];
}

// Dùng cho cả object câu hỏi (q.correct) và log câu trả lời (ans.correct)
function getCorrectLetters(obj) {
  return toLetterArray(obj && obj.correct);
}

// Dùng cho log câu trả lời (ans.chosen)
function getChosenLetters(ans) {
  return toLetterArray(ans && ans.chosen);
}

// Một câu hỏi được coi là "nhiều đáp án đúng" khi có từ 2 đáp án đúng trở lên
function isMultiAnswer(q) {
  return getCorrectLetters(q).length > 1;
}

// So sánh 2 tập hợp chữ cái (không phân biệt thứ tự) — dùng để chấm đúng/sai
function letterSetsMatch(a, b) {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every(l => setB.has(l));
}

// --------------------------------------------------------------------------
// FILE PARSING ENGINE
// --------------------------------------------------------------------------


function handleFileSelect(e) {
  const files = e.target.files;
  if (files.length > 0) {
    processFile(files[0]);
  }
}

function processFile(file) {
  const fileName = file.name;
  const extension = fileName.split('.').pop().toLowerCase();
  
  if (extension !== 'txt' && extension !== 'docx') {
    alert("Chỉ hỗ trợ file .docx hoặc .txt!");
    return;
  }

  const reader = new FileReader();

  if (extension === 'txt') {
    reader.onload = function(e) {
      const text = e.target.result;
      parseQuizAndLoadEditor(text, fileName.replace(/\.[^/.]+$/, ""));
    };
    reader.readAsText(file, 'UTF-8');
  } else if (extension === 'docx') {
    reader.onload = function(e) {
      const arrayBuffer = e.target.result;
      
      // Mammoth options to convert docx to HTML
      mammoth.convertToHtml({ arrayBuffer: arrayBuffer })
        .then(function(result) {
          const html = result.value;
          parseQuizAndLoadEditorFromHtml(html, fileName.replace(/\.[^/.]+$/, ""));
        })
        .catch(function(err) {
          alert("Lỗi khi đọc file Word: " + err.message);
          console.error(err);
        });
    };
    reader.readAsArrayBuffer(file);
  }
}

// Text Parser (for .txt files)
function parseQuizAndLoadEditor(rawText, defaultTitle) {
  const lines = rawText.split('\n');
  const normalizedLines = lines.map(line => {
    return {
      text: line.trim(),
      html: line.trim() // for raw text, html is same as text
    };
  });
  
  const questions = parseQuizFromLines(normalizedLines);
  
  if (questions.length === 0) {
    alert("Không tìm thấy câu hỏi trắc nghiệm nào trong file! Vui lòng kiểm tra lại cấu trúc file.");
    return;
  }

  loadQuizIntoEditor({
    id: 'quiz_' + Date.now(),
    title: defaultTitle,
    created: Date.now(),
    questions: questions
  });
}

// HTML Parser (for Mammoth.js docx output)
function parseQuizAndLoadEditorFromHtml(html, defaultTitle) {
  const tempDiv = document.createElement('div');
  tempDiv.innerHTML = html;
  
  const normalizedLines = [];
  
  // Extract paragraphs, list items, and table rows
  tempDiv.querySelectorAll('p, li, tr').forEach(el => {
    const textContent = el.textContent.trim();
    const innerHTML = el.innerHTML.trim();
    if (textContent) {
      normalizedLines.push({
        text: textContent,
        html: innerHTML
      });
    }
  });
  
  const questions = parseQuizFromLines(normalizedLines);
  
  if (questions.length === 0) {
    alert("Không tìm thấy câu hỏi trắc nghiệm nào trong file! Vui lòng kiểm tra lại cấu trúc file.");
    return;
  }

  loadQuizIntoEditor({
    id: 'quiz_' + Date.now(),
    title: defaultTitle,
    created: Date.now(),
    questions: questions
  });
}

// core line parsing implementation
function parseQuizFromLines(rawLines) {
  const questions = [];
  let currentQuestion = null;
  
  // Helper to check if a string is bolded/underlined (has tags)
  function hasHighlight(html) {
    return html.includes('<strong>') || html.includes('<b>') || html.includes('<u>') || html.includes('style="text-decoration: underline');
  }

  for (let i = 0; i < rawLines.length; i++) {
    const lineObj = rawLines[i];
    const text = lineObj.text.trim();
    const html = lineObj.html.trim();
    
    if (!text) continue;
    
    // 1. Check if it's an answer line — hỗ trợ CẢ 1 lẫn NHIỀU đáp án,
    // ví dụ: "Đáp án: A", "Đáp án: A, C", "Đáp án: AC", "Answer: A and D"
    const ansMatch = text.match(/^(?:đáp\s*án|dap\s*an|đ\.?\s?a|d\.?\s?a|key|answer|correct\s*answer|correct|ans)\s*[:\-]?\s*([A-F](?:\s*(?:,|;|\/|&|\+|va|và|and)?\s*[A-F])*)\s*$/i);
    if (ansMatch && currentQuestion) {
      const letters = [...new Set((ansMatch[1].match(/[A-F]/gi) || []).map(l => l.toUpperCase()))];
      currentQuestion.correct = letters;
      continue;
    }
    
    // 2. Check if it's a question header
    // Examples: "Câu 1. ", "Question 12:", "12/"
    const qMatch = text.match(/^(?:câu|cau|question|q)\s*(\d+)\b[:\.\/\-\)\s]/i) || text.match(/^(\d+)[\.\/\-\)]\s+/);
    if (qMatch) {
      // Save current question before starting new one
      if (currentQuestion) {
        questions.push(currentQuestion);
      }
      
      // Extract question text
      const prefixRegex = /^(?:(?:câu|cau|question|q)\s*\d+\b[:\.\/\-\)\s]*|^\d+[\.\/\-\)]\s*)/i;
      const questionText = text.replace(prefixRegex, '').trim();
      
      currentQuestion = {
        id: 'q_' + Math.random().toString(36).substr(2, 9),
        text: questionText,
        options: [],
        correct: []
      };
      continue;
    }
    
    // 3. Check for inline options or single options
    // First, check if there are multiple options on this line (inline options)
    const inlineOptions = parseInlineOptions(text, html);
    if (inlineOptions.length > 0 && currentQuestion) {
      inlineOptions.forEach(opt => {
        currentQuestion.options.push(opt);
      });
      continue;
    }
    
    // Check for single option: e.g. "A. Hà nội"
    // LƯU Ý: bắt buộc có dấu câu (. ) : -) ngay sau chữ cái, KHÔNG coi
    // khoảng trắng đơn thuần là dấu phân cách. Nếu không, một dòng công
    // thức toán/logic bị ngắt giữa chừng (ví dụ "A ∨ B" hoặc "A \\lor B$")
    // sẽ bị hiểu nhầm thành đáp án mới "A" — đây chính là nguyên nhân gây
    // ra tình trạng đáp án bị trùng/vỡ vụn khi câu hỏi có Karnaugh map,
    // biểu thức logic, DeMorgan...
    const optMatch = text.match(/^([A-F])[\.\):\-]\s*(.*)/i);
    if (optMatch && currentQuestion) {
      const letter = optMatch[1].toUpperCase();
      let optText = optMatch[2].trim();
      
      // Kiểm tra dấu sao hoặc bôi đậm/gạch chân để xác định đáp án đúng
      // (có thể có NHIỀU đáp án được đánh dấu trong cùng 1 câu hỏi)
      const isCorrectByAsterisk = optText.includes('*') || hasHighlight(html);
      
      // Xóa dấu sao nếu có để lấy nội dung text sạch
      optText = optText.replace(/\*/g, '').trim();
      
      const optObj = {
        letter: letter,
        text: optText,
        highlighted: isCorrectByAsterisk
      };
      
      currentQuestion.options.push(optObj);
      continue;
    }
    
    // 4. Fallback: dòng không khớp mẫu nào cả (câu hỏi/đáp án/dòng đáp án).
    // Đây thường là phần TIẾP NỐI của công thức toán bị ngắt dòng khi
    // convert từ Word (equation bị tách thành nhiều đoạn). Thay vì bỏ mất
    // nội dung, nối nó vào chỗ gần nhất: nếu chưa có đáp án nào thì nối
    // vào câu hỏi, nếu đã có đáp án thì nối vào đáp án cuối cùng.
    if (currentQuestion) {
      if (currentQuestion.options.length === 0) {
        currentQuestion.text += (currentQuestion.text ? '\n' : '') + text;
      } else {
        const lastOpt = currentQuestion.options[currentQuestion.options.length - 1];
        lastOpt.text += (lastOpt.text ? ' ' : '') + text;
      }
    }
  }
  
  // Push the final question
  if (currentQuestion) {
    questions.push(currentQuestion);
  }
  
  // Post-process to find correct answers from bold/underlined highlights
  // hoặc dấu sao (*) — chấp nhận CẢ trường hợp có nhiều đáp án được đánh dấu
  questions.forEach(q => {
    if (getCorrectLetters(q).length === 0) {
      const highlightedOpts = q.options.filter(o => o.highlighted);
      if (highlightedOpts.length > 0) {
        q.correct = highlightedOpts.map(o => o.letter);
      }
    }
    // Clean up temporary highlight flag
    q.options.forEach(o => delete o.highlighted);
  });
  
  return questions;
}

function parseInlineOptions(text, html) {
  // Matches "A. text B. text"
  // QUAN TRỌNG:
  //  - Chỉ nhận chữ HOA A-F (không có cờ "i") để tránh nhầm các mạo từ/chữ
  //    thường trong câu tiếng Anh (vd: "with a single program") thành đáp án.
  //  - Bắt buộc phải có dấu câu thật sự ngay sau chữ cái (. ) : -) chứ KHÔNG
  //    chấp nhận khoảng trắng đơn thuần làm dấu phân cách, để tránh nhầm biến
  //    toán học kiểu "(A \lor B)" hay "$A$" thành mốc bắt đầu đáp án mới.
  //  - Chữ cái phải đứng sau khoảng trắng hoặc đầu dòng (không đứng ngay sau
  //    dấu "(" như trong biểu thức toán) nhờ (?:^|\s) ở đầu.
  //  - KHÔNG dùng dấu ")" làm dấu phân cách ở đây vì nó rất dễ trùng với dấu
  //    đóng ngoặc của biểu thức toán/logic, ví dụ "(A \lor B)" — chữ B đứng
  //    ngay trước dấu ")" đóng ngoặc sẽ bị nhầm là "đáp án B)". Định dạng
  //    phổ biến trong đề là "A." nên chỉ cần ".", ":" và "-" là đủ.
  const regex = /(?:^|\s)([A-F])[.:\-]\s*([^\s].*?)(?=\s[A-F][.:\-]\s|\s[A-F][.:\-]$|$)/g;
  const matches = [];
  let match;
  
  // Count options to verify this is indeed an inline line (needs >= 2 options)
  const testRegex = /(?:^|\s)([A-F])[.:\-]/g;
  let count = 0;
  while (testRegex.exec(text) !== null) {
    count++;
  }
  
  if (count >= 2) {
    while ((match = regex.exec(text)) !== null) {
      const letter = match[1].toUpperCase();
      let optText = match[2].trim();
      let isCorrectByAsterisk = false;
      
      if (optText.startsWith('*')) {
        isCorrectByAsterisk = true;
        optText = optText.substring(1).trim();
      } else if (optText.endsWith('*')) {
        isCorrectByAsterisk = true;
        optText = optText.slice(0, -1).trim();
      }
      
      matches.push({
        letter: letter,
        text: optText,
        highlighted: isCorrectByAsterisk
      });
    }
  }
  
  return matches;
}

// --------------------------------------------------------------------------
// DASHBOARD VIEW LOGIC
// --------------------------------------------------------------------------

function renderQuizzesList() {
  const container = elements.quizzesList;
  container.innerHTML = '';
  
  elements.quizCountBadge.textContent = `${State.quizzes.length} đề`;
  
  if (State.quizzes.length === 0) {
    container.innerHTML = `
      <div class="no-data">
        <i class="fa-regular fa-folder-open"></i>
        <p>Chưa có bộ đề nào được tạo. Hãy tải file lên ở trên để bắt đầu!</p>
      </div>
    `;
    return;
  }
  
  State.quizzes.forEach(quiz => {
    const card = document.createElement('div');
    card.className = 'quiz-card';
    
    const formattedDate = new Date(quiz.created).toLocaleDateString('vi-VN', {
      year: 'numeric', month: 'short', day: 'numeric'
    });
    
    card.innerHTML = `
      <div class="quiz-card-info">
        <h3>${escapeHtml(quiz.title)}</h3>
        <div class="quiz-card-meta">
          <span><i class="fa-regular fa-circle-question"></i> ${quiz.questions.length} câu hỏi</span>
          <span><i class="fa-regular fa-calendar"></i> ${formattedDate}</span>
        </div>
      </div>
      <div class="quiz-card-actions">
        <button class="btn btn-play" onclick="event.stopPropagation(); startPlayFromDashboard('${quiz.id}')">
          <i class="fa-solid fa-play"></i> Bắt đầu
        </button>
        <button class="btn btn-edit" onclick="event.stopPropagation(); startEditFromDashboard('${quiz.id}')">
          <i class="fa-solid fa-edit"></i> Sửa đề
        </button>
        <button class="btn btn-delete" title="Xóa đề" onclick="event.stopPropagation(); deleteQuizFromDashboard('${quiz.id}')">
          <i class="fa-solid fa-trash-can"></i>
        </button>
      </div>
    `;
    
    card.addEventListener('click', () => startPlayFromDashboard(quiz.id));
    container.appendChild(card);
  });
}

function startPlayFromDashboard(id) {
  const quiz = State.quizzes.find(q => q.id === id);
  if (quiz) {
    startQuiz(quiz);
  }
}

function startEditFromDashboard(id) {
  const quiz = State.quizzes.find(q => q.id === id);
  if (quiz) {
    loadQuizIntoEditor(JSON.parse(JSON.stringify(quiz))); // Deep clone
  }
}

function deleteQuizFromDashboard(id) {
  if (confirm("Bạn có chắc chắn muốn xóa bộ đề này?")) {
    State.deleteQuiz(id);
  }
}

// --------------------------------------------------------------------------
// REVIEW & EDITOR LOGIC
// --------------------------------------------------------------------------

function loadQuizIntoEditor(quiz) {
  State.currentEditingQuiz = quiz;
  elements.quizTitleInput.value = quiz.title;
  
  elements.reviewQuestionsList.innerHTML = '';
  
  quiz.questions.forEach((q, index) => {
    renderQuestionEditorCard(q, index);
  });
  
  showView(elements.reviewView);
}

function renderQuestionEditorCard(q, index) {
  const card = document.createElement('div');
  card.className = 'review-question-card card';
  card.id = `editor-card-${q.id}`;
  card.dataset.id = q.id;
  
  let optionsHtml = '';
  const correctLetters = getCorrectLetters(q);
  q.options.forEach((opt, oIdx) => {
    const isCorrect = correctLetters.includes(opt.letter);
    optionsHtml += `
      <div class="review-option-item" data-letter="${opt.letter}">
        <input type="checkbox" name="correct_${q.id}" id="correct_${q.id}_${opt.letter}" class="correct-radio" value="${opt.letter}" ${isCorrect ? 'checked' : ''}>
        <label for="correct_${q.id}_${opt.letter}" class="correct-radio-label" title="Đánh dấu là đáp án đúng (có thể chọn nhiều)">
          <i class="fa-solid fa-check"></i>
        </label>
        <span class="option-marker-lbl" style="font-weight:700; width:15px;">${opt.letter}</span>
        <input type="text" class="form-control option-text-input" value="${escapeHtml(opt.text)}" placeholder="Đáp án ${opt.letter}...">
        <button class="btn-remove-opt" onclick="deleteOption('${q.id}', '${opt.letter}')" title="Xóa đáp án">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>
    `;
  });

  card.innerHTML = `
    <div class="review-q-header">
      <span class="q-badge">Câu ${index + 1}</span>
      <button class="btn-text btn-delete-q" onclick="deleteQuestion('${q.id}')">
        <i class="fa-solid fa-trash-can"></i> Xóa câu này
      </button>
    </div>
    
    <div class="form-group">
      <label>Nội dung câu hỏi</label>
      <textarea class="form-control question-text-input" rows="3" placeholder="Nhập câu hỏi...">${escapeHtml(q.text)}</textarea>
    </div>
    
    <div class="form-group">
      <label>Danh sách đáp án <span style="text-transform:none; font-weight:500; opacity:0.75;">(tick chọn ô tròn để đánh dấu đáp án đúng — có thể chọn nhiều)</span></label>
      <div class="review-options-list" id="options-list-${q.id}">
        ${optionsHtml}
      </div>
      <div class="review-option-footer">
        <button class="btn-add-opt" onclick="addOptionToQuestion('${q.id}')">
          <i class="fa-solid fa-plus"></i> Thêm phương án lựa chọn
        </button>
      </div>
    </div>
  `;
  
  elements.reviewQuestionsList.appendChild(card);
}

function addOptionToQuestion(qId) {
  const q = State.currentEditingQuiz.questions.find(item => item.id === qId);
  if (!q) return;
  
  // Calculate next option letter
  const alphabet = 'ABCDEF';
  let nextLetter = 'A';
  
  if (q.options.length > 0) {
    const lastLetter = q.options[q.options.length - 1].letter;
    const lastIdx = alphabet.indexOf(lastLetter);
    if (lastIdx !== -1 && lastIdx < alphabet.length - 1) {
      nextLetter = alphabet[lastIdx + 1];
    } else {
      alert("Đã đạt giới hạn tối đa 6 phương án!");
      return;
    }
  }
  
  const newOpt = { letter: nextLetter, text: `Phương án ${nextLetter}` };
  q.options.push(newOpt);
  
  // Save current UI state first so we don't lose typed text
  syncEditorDomToState();
  
  // Rerender questions list to preserve index and state
  reloadEditorView();
  
  // Focus on the newly created input
  setTimeout(() => {
    const cardEl = document.getElementById(`editor-card-${qId}`);
    if (cardEl) {
      const inputs = cardEl.querySelectorAll('.option-text-input');
      if (inputs.length > 0) {
        inputs[inputs.length - 1].focus();
        inputs[inputs.length - 1].select();
      }
    }
  }, 100);
}

function deleteOption(qId, letter) {
  const q = State.currentEditingQuiz.questions.find(item => item.id === qId);
  if (!q) return;
  
  if (q.options.length <= 2) {
    alert("Một câu hỏi trắc nghiệm phải có ít nhất 2 phương án!");
    return;
  }
  
  syncEditorDomToState();
  
  // Filter out the option
  q.options = q.options.filter(o => o.letter !== letter);
  
  // Re-letter the remaining options (A, B, C, D...)
  const alphabet = 'ABCDEF';
  const oldCorrectLetters = getCorrectLetters(q);
  const letterMap = {};
  q.options.forEach((opt, idx) => {
    const oldLetter = opt.letter;
    const newLetter = alphabet[idx];
    opt.letter = newLetter;
    letterMap[oldLetter] = newLetter;
  });
  
  // Cập nhật lại toàn bộ danh sách đáp án đúng theo bảng ánh xạ chữ cái mới,
  // bỏ đáp án nào vừa bị xóa (không còn trong letterMap)
  q.correct = oldCorrectLetters
    .filter(l => letterMap[l])
    .map(l => letterMap[l]);
  
  reloadEditorView();
}

function deleteQuestion(qId) {
  if (State.currentEditingQuiz.questions.length <= 1) {
    alert("Bộ đề phải có ít nhất 1 câu hỏi!");
    return;
  }
  
  if (confirm("Bạn có thực sự muốn xóa câu hỏi này?")) {
    syncEditorDomToState();
    State.currentEditingQuiz.questions = State.currentEditingQuiz.questions.filter(q => q.id !== qId);
    reloadEditorView();
  }
}

function syncEditorDomToState() {
  if (!State.currentEditingQuiz) return;
  
  State.currentEditingQuiz.title = elements.quizTitleInput.value.trim() || "Bộ đề không tên";
  
  const questionCards = elements.reviewQuestionsList.querySelectorAll('.review-question-card');
  questionCards.forEach(card => {
    const qId = card.dataset.id;
    const q = State.currentEditingQuiz.questions.find(item => item.id === qId);
    if (!q) return;
    
    // Save question text
    q.text = card.querySelector('.question-text-input').value.trim();
    
    // Save options text
    const optRows = card.querySelectorAll('.review-option-item');
    q.options = [];
    
    optRows.forEach(row => {
      const letter = row.dataset.letter;
      const text = row.querySelector('.option-text-input').value.trim();
      q.options.push({ letter, text });
    });
    
    // Save correct answer(s) — có thể tick nhiều checkbox cho 1 câu hỏi
    const checkedBoxes = card.querySelectorAll('.correct-radio:checked');
    q.correct = Array.from(checkedBoxes).map(cb => cb.value);
  });
}

function reloadEditorView() {
  elements.reviewQuestionsList.innerHTML = '';
  State.currentEditingQuiz.questions.forEach((q, index) => {
    renderQuestionEditorCard(q, index);
  });
}

function saveCurrentEditingQuiz() {
  syncEditorDomToState();
  const quiz = State.currentEditingQuiz;
  
  // Validation checks
  if (!quiz.title) {
    alert("Vui lòng điền tên bộ đề!");
    elements.quizTitleInput.focus();
    return false;
  }
  
  let invalidQuestionIndex = -1;
  let missingCorrectIndex = -1;
  
  for (let i = 0; i < quiz.questions.length; i++) {
    const q = quiz.questions[i];
    if (!q.text) {
      invalidQuestionIndex = i;
      break;
    }
    if (q.options.length < 2 || q.options.some(o => !o.text)) {
      invalidQuestionIndex = i;
      break;
    }
    if (getCorrectLetters(q).length === 0) {
      missingCorrectIndex = i;
      break;
    }
  }
  
  if (invalidQuestionIndex !== -1) {
    alert(`Câu hỏi thứ ${invalidQuestionIndex + 1} chưa hoàn thiện nội dung hoặc phương án đáp án!`);
    const card = elements.reviewQuestionsList.children[invalidQuestionIndex];
    card.scrollIntoView({ behavior: 'smooth' });
    return false;
  }
  
  if (missingCorrectIndex !== -1) {
    alert(`Vui lòng chọn đáp án đúng cho Câu hỏi thứ ${missingCorrectIndex + 1}!`);
    const card = elements.reviewQuestionsList.children[missingCorrectIndex];
    card.scrollIntoView({ behavior: 'smooth' });
    return false;
  }
  
  // Check if we are updating an existing quiz or saving a new one
  const existingIdx = State.quizzes.findIndex(q => q.id === quiz.id);
  if (existingIdx !== -1) {
    State.quizzes[existingIdx] = quiz;
  } else {
    State.quizzes.unshift(quiz);
  }
  
  State.saveToLocalStorage();
  return true;
}

// --------------------------------------------------------------------------
// PLAY / GAMEPLAY SYSTEM
// --------------------------------------------------------------------------

// --- Quản lý tiến trình làm bài (lưu kèm THỨ TỰ đã xáo trộn) ---
// Trước đây chỉ lưu 1 con số (chỉ số câu đang làm), nên mỗi lần mở lại đề,
// hệ thống xáo trộn lại câu hỏi -> chỉ số cũ trỏ nhầm sang câu khác hoàn
// toàn. Giờ lưu cả thứ tự (danh sách id câu hỏi) để khi khôi phục, ta dựng
// lại ĐÚNG bộ câu hỏi theo ĐÚNG thứ tự cũ, không xáo trộn lại.
function getProgressKey(quizId) {
    return 'last_quiz_progress_' + quizId;
}

function loadSavedProgress(quizId) {
    const raw = localStorage.getItem(getProgressKey(quizId));
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.index === 'number' && Array.isArray(parsed.order)) {
            return parsed;
        }
    } catch (e) {
        // Dữ liệu từ phiên bản cũ chỉ là 1 con số thuần, không có thứ tự đi kèm
        const idx = parseInt(raw);
        if (!isNaN(idx)) return { index: idx, order: null };
    }
    return null;
}

function saveProgress(quizId, index, order) {
    localStorage.setItem(getProgressKey(quizId), JSON.stringify({ index, order }));
}

function clearProgress(quizId) {
    localStorage.removeItem(getProgressKey(quizId));
}

function startQuiz(quiz, isMistakeMode = false, forceFresh = false) {
    State.isMistakeRetryMode = isMistakeMode;
    
    // Tạo bản sao của bộ đề để xáo trộn mà không làm hỏng dữ liệu gốc
    let quizData = JSON.parse(JSON.stringify(quiz));

    if (!isMistakeMode) {
        State.originalQuizId = quiz.id;

        const saved = forceFresh ? null : loadSavedProgress(quiz.id);
        let resumed = false;

        if (saved && confirm("Bạn có muốn tiếp tục làm từ câu hỏi đang làm dở?")) {
            if (saved.order && saved.order.length === quizData.questions.length) {
                // Dựng lại ĐÚNG thứ tự đã lưu trước đó -> KHÔNG xáo trộn lại
                const byId = new Map(quizData.questions.map(q => [q.id, q]));
                const rebuilt = saved.order.map(id => byId.get(id)).filter(Boolean);
                if (rebuilt.length === quizData.questions.length) {
                    quizData.questions = rebuilt;
                    State.currentQuestionIndex = Math.min(saved.index, rebuilt.length - 1);
                    resumed = true;
                }
            }
            if (!resumed) {
                // Dữ liệu cũ không có thứ tự lưu kèm (tương thích ngược) -> đành
                // chấp nhận xáo trộn mới nhưng vẫn cố khôi phục đúng chỉ số
                shuffleArray(quizData.questions);
                State.currentQuestionIndex = Math.min(saved.index || 0, quizData.questions.length - 1);
                resumed = true;
            }
        }

        if (!resumed) {
            // Bắt đầu HOÀN TOÀN MỚI: chỉ lúc này mới xáo trộn lại vị trí câu hỏi
            shuffleArray(quizData.questions);
            State.currentQuestionIndex = 0;
        }

        State.activeQuiz = quizData;
        // Lưu lại ngay thứ tự + vị trí hiện tại để các lần khôi phục sau này chính xác
        saveProgress(quiz.id, State.currentQuestionIndex, quizData.questions.map(q => q.id));
    } else {
        State.activeQuiz = quizData;
        State.currentQuestionIndex = 0;
    }

    // Kiểm tra câu hỏi
    if (State.activeQuiz.questions.length === 0) {
        alert("Không có câu hỏi nào để chơi!");
        return;
    }

    // Reset game stats (KHÔNG reset lại currentQuestionIndex ở đây vì đã được
    // thiết lập đúng ở trên - có thể là 0 hoặc là vị trí khôi phục tiến trình)
    State.score = 0;
    State.streak = 0;
    State.maxStreak = 0;
    State.userAnswers = [];
    State.totalTimeSpent = 0;
    State.timeStarted = Date.now();
    State.lastCheckpointIndex = 0;

    // Setup interface
    elements.playTitle.textContent = State.activeQuiz.title + (isMistakeMode ? " (Luyện câu sai)" : "");
    elements.playScore.textContent = '0';
    elements.playStreak.textContent = '0';
    elements.playStreakBadge.style.display = 'none';
    elements.totalQuestionsNum.textContent = State.activeQuiz.questions.length;

    showView(elements.playView);
    loadPlayQuestion();
}

function loadPlayQuestion() {
  // Hide feedback overlay
  elements.feedbackPanel.classList.remove('active', 'correct-bar', 'wrong-bar');
  
  const q = State.activeQuiz.questions[State.currentQuestionIndex];
  
  // Update progress
  elements.currentQuestionNum.textContent = State.currentQuestionIndex + 1;
  const progressPercent = (State.currentQuestionIndex / State.activeQuiz.questions.length) * 100;
  elements.playProgress.style.width = `${progressPercent}%`;
  
  // Set question card content
  elements.playQuestionText.textContent = q.text;
  elements.questionCard.className = 'question-card card'; // reset anim classes
  
  // Render options in their original, sequential order (A, B, C, D...)
  const orderedOptions = [...q.options].sort((a, b) => a.letter.localeCompare(b.letter));
  const correctLetters = getCorrectLetters(q);
  const multi = correctLetters.length > 1;

  elements.playOptionsGrid.innerHTML = '';
  orderedOptions.forEach(opt => {
    const btn = document.createElement('button');
    btn.className = 'option-btn';
    btn.dataset.letter = opt.letter;
    btn.innerHTML = `
      <div class="option-marker">${opt.letter}</div>
      <div class="option-text">${escapeHtml(opt.text)}</div>
    `;
    if (multi) {
      btn.addEventListener('click', () => toggleMultiOption(btn));
    } else {
      btn.addEventListener('click', () => handleOptionClick(opt.letter));
    }
    elements.playOptionsGrid.appendChild(btn);
  });

  // Câu hỏi có nhiều đáp án đúng: thêm gợi ý + nút "Xác nhận đáp án"
  // vì người chơi cần chọn nhiều ô trước khi chấm điểm, không thể chấm
  // ngay khi vừa bấm chọn như câu hỏi 1 đáp án.
  if (multi) {
    const hint = document.createElement('div');
    hint.className = 'multi-answer-hint';
    hint.style.gridColumn = '1 / -1';
    hint.textContent = `Câu này có ${correctLetters.length} đáp án đúng — hãy chọn đủ rồi bấm "Xác nhận đáp án".`;
    elements.playOptionsGrid.appendChild(hint);

    const submitBtn = document.createElement('button');
    submitBtn.id = 'multi-submit-btn';
    submitBtn.className = 'btn btn-primary';
    submitBtn.style.gridColumn = '1 / -1';
    submitBtn.disabled = true;
    submitBtn.textContent = 'Xác nhận đáp án';
    submitBtn.addEventListener('click', submitMultiAnswer);
    elements.playOptionsGrid.appendChild(submitBtn);
  }

  renderMathIn(elements.questionCard);
  renderMathIn(elements.playOptionsGrid);

  // Nếu người dùng đang bật chế độ dịch, tự động dịch/hiển thị bản dịch
  // cho câu hỏi mới này (có cache nên không gọi lại AI nếu đã dịch trước đó)
  if (State.translateMode) {
    updateTranslateButtonUI('loading');
    applyTranslationView(q);
  } else {
    updateTranslateButtonUI('idle');
  }
}

// --------------------------------------------------------------------------
// TÍNH NĂNG DỊCH CÂU HỎI/ĐÁP ÁN (Anh <-> Việt) BẰNG AI
// Dùng chung API Gemini đã cấu hình cho tính năng "Hỏi AI". Bản dịch được
// cache trực tiếp trên object câu hỏi (q._translation) trong bộ nhớ của
// phiên làm bài hiện tại, để bật/tắt qua lại không phải gọi AI nhiều lần.
// --------------------------------------------------------------------------

// Gọi AI dịch 1 câu hỏi (kèm toàn bộ đáp án) — tự nhận diện chiều dịch:
// Anh -> Việt nếu nội dung gốc là tiếng Anh (hoặc ngôn ngữ khác), và
// Việt -> Anh nếu nội dung gốc đã là tiếng Việt. Bản dịch bám sát ngữ cảnh
// chuyên ngành của câu hỏi thay vì dịch máy móc từng chữ.
async function getOrFetchTranslation(q) {
  if (q._translation) return q._translation;

  const optionsBlock = q.options.map(o => `${o.letter}. ${o.text}`).join('\n');

  const prompt = `Bạn là trợ giảng song ngữ Anh-Việt chuyên dịch tài liệu học thuật/chuyên ngành (kỹ thuật, khoa học máy tính, toán, kinh tế, y khoa, v.v.) để hỗ trợ sinh viên ôn thi.

QUY TẮC BẮT BUỘC:
1. Xác định ngôn ngữ gốc của nội dung bên dưới. Nếu là tiếng Anh (hoặc bất kỳ ngôn ngữ nào khác tiếng Việt), dịch sang tiếng Việt học thuật tự nhiên. Nếu nội dung gốc đã là tiếng Việt, dịch sang tiếng Anh học thuật tự nhiên.
2. Dịch SÁT NGHĨA THEO ĐÚNG NGỮ CẢNH CHUYÊN MÔN của câu hỏi, KHÔNG dịch word-by-word/máy móc kiểu dịch tự động thông thường. Dùng đúng thuật ngữ chuyên ngành chuẩn, phổ biến trong tài liệu học thuật tiếng Việt (hoặc tiếng Anh) của đúng lĩnh vực đang được hỏi.
3. GIỮ NGUYÊN, KHÔNG dịch hay chỉnh sửa: công thức toán/logic viết dưới dạng LaTeX (mọi đoạn có $...$, \\neg, \\lor, \\land, \\frac, ký hiệu mũ/chỉ số...), số liệu, đơn vị đo, mã lệnh/code, tên riêng, và các từ viết tắt chuẩn ngành (CPU, RAM, TCP/IP, O(n log n)...).
4. Không thêm giải thích, không thêm chú thích, không thêm markdown, không thêm bất kỳ chữ nào ngoài nội dung đã dịch.
5. Chỉ trả lời DUY NHẤT một đối tượng JSON hợp lệ đúng cấu trúc bên dưới, không kèm lời dẫn, không bọc trong dấu backtick:
{"question": "câu hỏi đã dịch", "options": [{"letter": "A", "text": "đáp án đã dịch"}]}

NỘI DUNG CẦN DỊCH:
Câu hỏi: ${q.text}
Đáp án:
${optionsBlock}`;

  const raw = await callGeminiAPI(prompt);
  const cleaned = raw.trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/, '')
    .replace(/```\s*$/, '');

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch (e) {
    throw new Error('Không đọc được bản dịch trả về từ AI, vui lòng thử lại.');
  }

  if (!parsed || typeof parsed.question !== 'string' || !Array.isArray(parsed.options)) {
    throw new Error('Bản dịch trả về không đúng định dạng, vui lòng thử lại.');
  }

  q._translation = parsed;
  return parsed;
}

// Hiển thị lại nội dung GỐC (không cần gọi AI, chỉ đọc lại từ q.text/q.options)
function renderOriginalContent(q) {
  elements.playQuestionText.textContent = q.text;
  const buttons = elements.playOptionsGrid.querySelectorAll('.option-btn');
  buttons.forEach(btn => {
    const opt = q.options.find(o => o.letter === btn.dataset.letter);
    const textEl = btn.querySelector('.option-text');
    if (opt && textEl) textEl.textContent = opt.text;
  });
  renderMathIn(elements.questionCard);
  renderMathIn(elements.playOptionsGrid);
}

// Hiển thị nội dung ĐÃ DỊCH lên đúng các phần tử đang có sẵn trên giao diện
// (không tạo lại nút bấm, để không mất trạng thái đang chọn ở câu nhiều đáp án)
function renderTranslatedContent(tr) {
  elements.playQuestionText.textContent = tr.question;
  const buttons = elements.playOptionsGrid.querySelectorAll('.option-btn');
  buttons.forEach(btn => {
    const letter = btn.dataset.letter;
    const trOpt = tr.options.find(o => o.letter === letter);
    const textEl = btn.querySelector('.option-text');
    if (trOpt && textEl) textEl.textContent = trOpt.text;
  });
  renderMathIn(elements.questionCard);
  renderMathIn(elements.playOptionsGrid);
}

// Cập nhật giao diện nút "Dịch": idle (mặc định) / loading (đang gọi AI) / active (đang hiển thị bản dịch)
function updateTranslateButtonUI(stateName) {
  const btn = elements.translateBtn;
  if (!btn) return;
  btn.classList.remove('loading', 'active');
  if (stateName === 'loading') {
    btn.classList.add('loading');
    btn.innerHTML = '<span aria-hidden="true">🌐</span><span>Đang dịch...</span>';
  } else if (stateName === 'active') {
    btn.classList.add('active');
    btn.innerHTML = '<span aria-hidden="true">🌐</span><span>Bản gốc</span>';
  } else {
    btn.innerHTML = '<span aria-hidden="true">🌐</span><span>Dịch</span>';
  }
}

// Báo lỗi dịch cho người dùng qua khung chat AI có sẵn (ví dụ chưa cấu hình
// API Key, mất mạng...) — tái sử dụng đúng pattern báo lỗi AI đã có sẵn
function showTranslateError(message) {
  openAiSidebar();
  appendChatBubble('ai', renderAiMarkdown('⚠️ Không thể dịch câu hỏi này: ' + message), true);
}

// Gọi AI dịch (nếu chưa có cache) rồi áp dụng lên giao diện. Có kiểm tra lại
// xem người dùng có còn đang ở đúng câu hỏi này hay không trước khi áp dụng,
// để tránh trường hợp bấm chuyển câu quá nhanh trong lúc đang chờ AI trả lời.
async function applyTranslationView(q) {
  try {
    const tr = await getOrFetchTranslation(q);
    const stillSameQuestion = State.activeQuiz &&
      State.activeQuiz.questions[State.currentQuestionIndex] === q;
    if (State.translateMode && stillSameQuestion) {
      renderTranslatedContent(tr);
      updateTranslateButtonUI('active');
    }
  } catch (err) {
    State.translateMode = false;
    updateTranslateButtonUI('idle');
    showTranslateError(err.message);
  }
}

function getTimePerQuestion() {
  const stored = localStorage.getItem('antigravity_time_per_question');
  const val = stored === null ? 60 : parseInt(stored, 10);
  return isNaN(val) ? 60 : val;
}

function startQuestionTimer() {
    // Dừng mọi đồng hồ đang chạy (nếu có)
    clearInterval(State.timerInterval);
    
    // Thiết lập hiển thị vô cực
    State.timeLeft = -1;
    elements.timeLeft.textContent = '∞';
    
    // Kết thúc hàm tại đây, không thực hiện bất kỳ logic đếm ngược nào nữa
}

// Hàm chấm điểm & hiển thị phản hồi dùng CHUNG cho cả 2 trường hợp:
// câu hỏi 1 đáp án (chọn phát ngay) và câu hỏi nhiều đáp án (bấm Xác nhận).
function resolveAnswer(selectedLetters) {
  // Stop timer immediately
  clearInterval(State.timerInterval);

  const q = State.activeQuiz.questions[State.currentQuestionIndex];
  const correctLetters = getCorrectLetters(q);
  const isCorrect = letterSetsMatch(selectedLetters, correctLetters);

  // Disable option buttons click
  const buttons = elements.playOptionsGrid.querySelectorAll('.option-btn');
  buttons.forEach(btn => btn.classList.add('disabled'));
  const submitBtn = document.getElementById('multi-submit-btn');
  if (submitBtn) submitBtn.disabled = true;

  // Record user answer
  State.userAnswers.push({
    questionId: q.id,
    questionText: q.text,
    options: JSON.parse(JSON.stringify(q.options)),
    chosen: selectedLetters,
    correct: correctLetters,
    isCorrect: isCorrect
  });

  if (isCorrect) {
    // Correct Action
    AudioSynth.playCorrect();

    // Add correct class to all selected (correct) buttons, fade the rest
    buttons.forEach(btn => {
      if (selectedLetters.includes(btn.dataset.letter)) {
        btn.classList.add('correct');
      } else {
        btn.classList.add('fade-out');
      }
    });

    // Bounce animation on card
    elements.questionCard.classList.add('correct-pop');

    // Calculations
    State.streak++;
    if (State.streak > State.maxStreak) {
      State.maxStreak = State.streak;
    }

    // Points = 100 base + (streak * 10) up to 200 max, scaled by remaining time
    const timeBonus = State.timeLeft >= 0 ? Math.floor(State.timeLeft * 2) : 0;
    const streakBonus = Math.min((State.streak - 1) * 15, 100);
    const earnedPoints = 100 + timeBonus + streakBonus;
    State.score += earnedPoints;
    elements.playScore.textContent = State.score;

    // Streak indicators
    if (State.streak >= 2) {
      elements.playStreak.textContent = State.streak;
      elements.playStreakBadge.style.display = 'flex';
    }

    // Show Feedback bottom overlay
    setTimeout(() => {
      elements.feedbackPanel.className = 'feedback-panel active correct-bar';
      elements.feedbackIcon.className = 'fa-solid fa-check';
      elements.feedbackTitle.textContent = getRandomCorrectTitle();
      elements.feedbackMessage.textContent = `+${earnedPoints} điểm! ${State.streak >= 3 ? 'Đang có chuỗi cháy lửa! 🔥' : ''}`;
    }, 300);

  } else {
    // Incorrect Action
    AudioSynth.playWrong();

    // Đáp án đúng -> tô xanh; đáp án đã chọn nhưng sai -> tô đỏ; còn lại mờ đi
    buttons.forEach(btn => {
      const letter = btn.dataset.letter;
      if (correctLetters.includes(letter)) {
        btn.classList.add('correct');
      } else if (selectedLetters.includes(letter)) {
        btn.classList.add('wrong');
      } else {
        btn.classList.add('fade-out');
      }
    });

    // Shake card anim
    elements.questionCard.classList.add('shake');

    // Reset streak
    State.streak = 0;
    elements.playStreakBadge.style.display = 'none';

    // Show Feedback bottom overlay
    setTimeout(() => {
      elements.feedbackPanel.className = 'feedback-panel active wrong-bar';
      elements.feedbackIcon.className = 'fa-solid fa-xmark';
      elements.feedbackTitle.textContent = getRandomIncorrectTitle();

      const correctTexts = correctLetters
        .map(l => q.options.find(o => o.letter === l)?.text || '')
        .filter(Boolean);
      const correctLabel = correctLetters.length > 1
        ? `Các đáp án đúng là ${correctLetters.join(', ')}`
        : `Đáp án đúng là ${correctLetters[0]}`;
      elements.feedbackMessage.textContent = `${correctLabel}. ${correctTexts.join('; ')}`;
    }, 300);
  }
}

// Câu hỏi 1 đáp án: bấm là chấm điểm ngay (giữ nguyên trải nghiệm cũ)
function handleOptionClick(selectedLetter) {
  resolveAnswer([selectedLetter]);
}

// Câu hỏi nhiều đáp án: bấm để tick/bỏ tick chọn, chưa chấm điểm ngay
function toggleMultiOption(btn) {
  btn.classList.toggle('selected');
  const submitBtn = document.getElementById('multi-submit-btn');
  if (submitBtn) {
    const anySelected = elements.playOptionsGrid.querySelectorAll('.option-btn.selected').length > 0;
    submitBtn.disabled = !anySelected;
  }
}

// Câu hỏi nhiều đáp án: bấm "Xác nhận đáp án" mới thực sự chấm điểm
function submitMultiAnswer() {
  const buttons = elements.playOptionsGrid.querySelectorAll('.option-btn');
  const selectedLetters = Array.from(buttons)
    .filter(b => b.classList.contains('selected'))
    .map(b => b.dataset.letter);

  if (selectedLetters.length === 0) return;
  resolveAnswer(selectedLetters);
}

function handleTimeout() {
  const q = State.activeQuiz.questions[State.currentQuestionIndex];
  const correctLetters = getCorrectLetters(q);
  
  // Disable option buttons click
  const buttons = elements.playOptionsGrid.querySelectorAll('.option-btn');
  buttons.forEach(btn => btn.classList.add('disabled'));
  const submitBtn = document.getElementById('multi-submit-btn');
  if (submitBtn) submitBtn.disabled = true;
  
  // Record user answer (chosen empty to denote timeout)
  State.userAnswers.push({
    questionId: q.id,
    questionText: q.text,
    options: JSON.parse(JSON.stringify(q.options)),
    chosen: [],
    correct: correctLetters,
    isCorrect: false
  });
  
  // Highlight correct answer(s), fade others
  buttons.forEach(btn => {
    if (correctLetters.includes(btn.dataset.letter)) {
      btn.classList.add('correct');
    } else {
      btn.classList.add('fade-out');
    }
  });
  
  // Play buzz
  AudioSynth.playWrong();
  
  // Shake question card
  elements.questionCard.classList.add('shake');
  
  // Reset streak
  State.streak = 0;
  elements.playStreakBadge.style.display = 'none';
  
  // Show timeout feedback
  setTimeout(() => {
    elements.feedbackPanel.className = 'feedback-panel active wrong-bar';
    elements.feedbackIcon.className = 'fa-solid fa-clock';
    elements.feedbackTitle.textContent = 'Hết thời gian!';
    const correctTexts = correctLetters
      .map(l => q.options.find(o => o.letter === l)?.text || '')
      .filter(Boolean);
    const correctLabel = correctLetters.length > 1
      ? `Các đáp án đúng là ${correctLetters.join(', ')}`
      : `Đáp án đúng là ${correctLetters[0]}`;
    elements.feedbackMessage.textContent = `${correctLabel}. ${correctTexts.join('; ')}`;
  }, 300);
}

function goToNextQuestion() {
  State.currentQuestionIndex++;

  // CHỈ lưu tiến trình cho lượt chơi CHÍNH của đề gốc — không được lưu khi
  // đang ở chế độ "luyện lại toàn bộ câu sai" (isMistakeRetryMode) hay đang
  // ở mini-quiz "luyện câu sai tại checkpoint" (isCheckpointRetrySession),
  // vì cả 2 chế độ này dùng chung id với đề gốc và sẽ ghi đè sai tiến trình
  // thật nếu không được loại trừ ở đây.
  if (!State.isMistakeRetryMode && !State.isCheckpointRetrySession) {
    saveProgress(
      State.activeQuiz.id,
      State.currentQuestionIndex,
      State.activeQuiz.questions.map(q => q.id)
    );
  }
  
  if (State.currentQuestionIndex < State.activeQuiz.questions.length) {
    // Show a milestone checkpoint every 10 questions
    if (State.currentQuestionIndex > 0 && State.currentQuestionIndex % 10 === 0) {
      showCheckpoint(State.currentQuestionIndex);
    } else {
      loadPlayQuestion();
    }
  } else {
    finishQuiz();
  }
}

function showCheckpoint(index) {
  clearInterval(State.timerInterval);
  const segment = State.userAnswers.slice(State.lastCheckpointIndex, index);
  const correctInSeg = segment.filter(a => a.isCorrect).length;
  const wrongInSeg = segment.filter(a => !a.isCorrect);

  elements.checkpointProgress.textContent = `${index}/${State.activeQuiz.questions.length}`;
  elements.checkpointStats.textContent =
    `Câu ${State.lastCheckpointIndex + 1}–${index}: Đúng ${correctInSeg}/${segment.length} câu.` +
    (wrongInSeg.length > 0 ? ` Bạn có ${wrongInSeg.length} câu sai ở chặng này.` : ' Xuất sắc, không sai câu nào!');

  elements.checkpointRetryBtn.style.display = wrongInSeg.length > 0 ? 'inline-flex' : 'none';
  elements.checkpointModal.classList.add('active');
}

function checkpointContinue() {
  elements.checkpointModal.classList.remove('active');
  State.lastCheckpointIndex = State.currentQuestionIndex;
  loadPlayQuestion();
}

function checkpointRetryMistakes() {
  const index = State.currentQuestionIndex;
  const segment = State.userAnswers.slice(State.lastCheckpointIndex, index);
  const wrongInSeg = segment.filter(a => !a.isCorrect);
  
  if (wrongInSeg.length === 0) return;

  // 1. Lưu lại TOÀN BỘ trạng thái thật của lượt chơi chính để khôi phục
  //    đúng vị trí sau khi làm xong các câu sai vừa qua
  State.checkpointPause = {
    quiz: State.activeQuiz,
    index: State.currentQuestionIndex,
    score: State.score,
    streak: State.streak,
    maxStreak: State.maxStreak,
    userAnswers: State.userAnswers,
    totalTimeSpent: State.totalTimeSpent,
    timeStarted: State.timeStarted,
    lastCheckpointIndex: State.lastCheckpointIndex,
    title: elements.playTitle.textContent
  };
  State.isCheckpointRetrySession = true;

  // 2. TẠO BỘ ĐỀ MỚI CHỈ GỒM CÁC CÂU SAI
  const wrongQuestions = wrongInSeg.map(ans => 
    State.activeQuiz.questions.find(q => q.id === ans.questionId)
  );

  // 3. Chuyển sang chế độ "Retry" tạm thời (mini-quiz), reset các chỉ số
  //    hiển thị cho phiên tạm này (điểm/chuỗi thật đã được lưu ở bước 1)
  State.activeQuiz = { ...State.activeQuiz, questions: wrongQuestions };
  State.currentQuestionIndex = 0;
  State.lastCheckpointIndex = 0;
  State.score = 0;
  State.streak = 0;
  State.userAnswers = [];

  elements.checkpointModal.classList.remove('active');
  elements.playTitle.textContent = "Luyện câu sai vừa qua";
  elements.playScore.textContent = '0';
  elements.playStreak.textContent = '0';
  elements.playStreakBadge.style.display = 'none';
  elements.totalQuestionsNum.textContent = State.activeQuiz.questions.length;
  loadPlayQuestion();
}

function finishQuiz() {
  clearInterval(State.timerInterval);

  // If this was a mini "retry mistakes from this checkpoint" session,
  // resume the paused main quiz instead of showing full Results.
  if (State.isCheckpointRetrySession) {
    State.isCheckpointRetrySession = false;
    const pause = State.checkpointPause;
    State.checkpointPause = null;

    State.activeQuiz = pause.quiz;
    State.currentQuestionIndex = pause.index;
    State.score = pause.score;
    State.streak = pause.streak;
    State.maxStreak = pause.maxStreak;
    State.userAnswers = pause.userAnswers;
    State.totalTimeSpent = pause.totalTimeSpent;
    State.timeStarted = pause.timeStarted;
    State.lastCheckpointIndex = pause.lastCheckpointIndex;

    elements.playTitle.textContent = pause.title;
    elements.playScore.textContent = State.score;
    if (State.streak >= 2) {
      elements.playStreak.textContent = State.streak;
      elements.playStreakBadge.style.display = 'flex';
    } else {
      elements.playStreakBadge.style.display = 'none';
    }

    showView(elements.playView);

    if (State.currentQuestionIndex < State.activeQuiz.questions.length) {
      loadPlayQuestion();
    } else {
      finishQuiz();
    }
    return;
  }
  
  // Đề đã HOÀN THÀNH THẬT SỰ (không phải mini-quiz luyện câu sai tại
  // checkpoint) -> xóa tiến trình đã lưu, để lần chơi tiếp theo sẽ xáo trộn
  // câu hỏi mới và không hiện nhầm hộp thoại "tiếp tục làm dở" nữa.
  clearProgress(State.activeQuiz.id);

  // Calculate stats
  State.totalTimeSpent = Math.floor((Date.now() - State.timeStarted) / 1000);
  const correctAnswers = State.userAnswers.filter(ans => ans.isCorrect);
  const correctCount = correctAnswers.length;
  const totalCount = State.activeQuiz.questions.length;
  const accuracy = Math.round((correctCount / totalCount) * 100);
  
  // Set UI stats
  elements.correctCount.textContent = `${correctCount}/${totalCount}`;
  elements.maxStreak.textContent = State.maxStreak;
  elements.timeSpent.textContent = formatTime(State.totalTimeSpent);
  
  // Set accuracy circular slider conic-gradient
  elements.accuracyCircle.style.setProperty('--acc-percentage', `${accuracy}%`);
  elements.accuracyValue.textContent = `${accuracy}%`;
  
  // Choose congratulation heading
  if (accuracy === 100) {
    elements.resultsHeading.textContent = "Điểm Tuyệt Đối! 🏆";
    elements.resultsSubheading.textContent = "Thật không thể tin nổi! Bạn đã trả lời đúng tất cả các câu hỏi!";
    Confetti.spawn();
  } else if (accuracy >= 80) {
    elements.resultsHeading.textContent = "Hoàn Thành Xuất Sắc! 🎉";
    elements.resultsSubheading.textContent = "Bạn làm rất tốt, hãy giữ vững phong độ này nhé!";
    Confetti.spawn();
  } else if (accuracy >= 50) {
    elements.resultsHeading.textContent = "Đạt Yêu Cầu! 👍";
    elements.resultsSubheading.textContent = "Khá tốt! Bạn hãy tiếp tục luyện tập để đạt điểm cao hơn.";
  } else {
    elements.resultsHeading.textContent = "Cần Cố Gắng Hơn! 💪";
    elements.resultsSubheading.textContent = "Đừng nản lòng! Ôn luyện lại các câu sai để ghi nhớ bài sâu hơn nhé.";
  }
  
  // Enable retry mistakes button if mistakes exist
  const mistakes = State.userAnswers.filter(ans => !ans.isCorrect);
  if (mistakes.length > 0) {
    elements.retryMistakesBtn.removeAttribute('disabled');
    elements.retryMistakesBtn.style.display = 'inline-flex';
  } else {
    elements.retryMistakesBtn.setAttribute('disabled', 'true');
    elements.retryMistakesBtn.style.display = 'none';
  }
  
  // Render results review cards list
  renderResultsReviewSheet();
  
  // Show results view
  showView(elements.resultsView);
}

function renderResultsReviewSheet() {
  const container = elements.resultsReviewList;
  container.innerHTML = '';
  
  State.userAnswers.forEach((ans, idx) => {
    const card = document.createElement('div');
    card.className = `review-sheet-card card ${ans.isCorrect ? 'correct-card' : 'wrong-card'}`;
    
    const correctLetters = getCorrectLetters(ans);
    const chosenLetters = getChosenLetters(ans);
    
    let optionsHtml = '';
    ans.options.forEach(opt => {
      let optClass = '';
      let icon = '';
      
      // Draw green check on correct answer(s), red cross on chosen-wrong answer(s)
      if (correctLetters.includes(opt.letter)) {
        optClass = 'correct-answer';
        icon = '<i class="fa-solid fa-circle-check text-success"></i>';
      } else if (chosenLetters.includes(opt.letter) && !ans.isCorrect) {
        optClass = 'chosen-wrong';
        icon = '<i class="fa-solid fa-circle-xmark text-danger"></i>';
      } else {
        icon = `<span style="font-weight:700; color:var(--text-muted); width:15px; margin-right:5px;">${opt.letter}</span>`;
      }
      
      optionsHtml += `
        <div class="review-sheet-opt ${optClass}">
          ${icon}
          <div>${escapeHtml(opt.text)}</div>
        </div>
      `;
    });
    
    const iconHeader = ans.isCorrect 
      ? '<span class="text-success"><i class="fa-solid fa-circle-check"></i> Đúng</span>'
      : '<span class="text-danger"><i class="fa-solid fa-circle-xmark"></i> Sai</span>';
      
    card.innerHTML = `
      <div class="review-sheet-q">
        <span style="color: var(--primary-hover);">Câu ${idx + 1}:</span> ${escapeHtml(ans.questionText)}
        <div style="float: right; font-size: 0.85rem;">${iconHeader}</div>
      </div>
      <div class="review-sheet-opts">
        ${optionsHtml}
      </div>
      <button class="btn-ai-q" onclick="explainQuestionFromReviewSheet(${idx})">
        <i class="fa-solid fa-brain"></i> 🧠 Giải thích câu này bằng AI
      </button>
    `;
    container.appendChild(card);
    renderMathIn(card);
  });
}

function startMistakeRetry() {
  const incorrectAnswers = State.userAnswers.filter(ans => !ans.isCorrect);
  if (incorrectAnswers.length === 0) return;
  
  // Extract the original full quiz questions that were wrong
  // Find original quiz
  const parentQuiz = State.quizzes.find(q => q.id === State.originalQuizId);
  if (!parentQuiz) return;
  
  const wrongIds = incorrectAnswers.map(ans => ans.questionId);
  const wrongQuestions = parentQuiz.questions.filter(q => wrongIds.includes(q.id));
  
  const retryQuiz = {
    id: State.originalQuizId, // keep same id reference for restart logic
    title: parentQuiz.title,
    created: parentQuiz.created,
    questions: JSON.parse(JSON.stringify(wrongQuestions))
  };
  
  startQuiz(retryQuiz, true);
}

// --------------------------------------------------------------------------
// HELPER FUNCTIONS
// --------------------------------------------------------------------------

function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatTime(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

function shuffleArray(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
}

// Funny messages for quizizz gamification
function getRandomCorrectTitle() {
  const titles = [
    "Độc chiêu! 💫", "Quá chuẩn! 🎯", "Tuyệt chiêu! 🔥", "Chính xác! 🌟", 
    "Đỉnh của chóp! ⚡", "Không thể cản phá! 🚀", "Thông thái quá! 🧠"
  ];
  return titles[Math.floor(Math.random() * titles.length)];
}

function getRandomIncorrectTitle() {
  const titles = [
    "Suýt trúng! 😅", "Tiếc quá! 💔", "Ối giời ơi! 😮", "Nhầm một chút! 🛠️", 
    "Đừng nản chí! 💪", "Hãy cố lên! ⚡", "Cố gắng ở câu sau! 🎯"
  ];
  return titles[Math.floor(Math.random() * titles.length)];
}
