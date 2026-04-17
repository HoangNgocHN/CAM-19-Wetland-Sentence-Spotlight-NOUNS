/**
 * GAME.JS - Sentence Spotlight Game Logic
 * =========================================
 * Core mechanic: Chọn câu thể hiện đúng nghĩa từ vựng.
 * Key feature: Câu sai sẽ quay lại ngẫu nhiên trong queue.
 *
 * Phụ thuộc: data.js (phải load trước)
 */

// ══════════════════════════════════
//  GAME STATE
// ══════════════════════════════════
let queue = [];           // Hàng đợi câu hỏi (index vào QUESTIONS)
let completed = 0;        // Số từ đã trả lời đúng (unique)
let totalAnswered = 0;    // Tổng câu đã trả lời (kể cả retry)
let mistakes = 0;         // Tổng số lần sai
let mistakeMap = {};      // Đếm số lần sai mỗi từ: { "social media": 2, ... }
let answered = false;     // Cờ chống click nhiều lần
let completedSet = new Set(); // Tập các index đã trả lời đúng

// ══════════════════════════════════
//  UTILITY
// ══════════════════════════════════

/**
 * Fisher-Yates shuffle.
 */
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// (Spotlight effect is handled purely by CSS ::before beam)

// ══════════════════════════════════
//  GAME FLOW
// ══════════════════════════════════

function startGame() {
  // Reset state
  queue = [];
  completed = 0;
  totalAnswered = 0;
  mistakes = 0;
  mistakeMap = {};
  answered = false;
  completedSet = new Set();

  // Khởi tạo queue: 10 câu theo thứ tự slide (0-9)
  for (let i = 0; i < QUESTIONS.length; i++) {
    queue.push(i);
  }

  document.getElementById('start-screen').style.display = 'none';
  document.getElementById('win-screen').style.display = 'none';
  document.getElementById('game-screen').style.display = 'block';

  showQuestion();
}

/**
 * Cập nhật progress bar.
 * completed = số từ đã trả lời đúng (unique, max 10)
 */
function updateProgress() {
  document.getElementById('progress-label').textContent =
    `${completed} / ${QUESTIONS.length} completed`;
  document.getElementById('mistakes-label').textContent =
    `Mistakes: ${mistakes}`;
  document.getElementById('progress-fill').style.width =
    `${(completed / QUESTIONS.length) * 100}%`;
}

// ══════════════════════════════════
//  QUESTION RENDERING
// ══════════════════════════════════

function showQuestion() {
  answered = false;
  updateProgress();

  // Lấy câu hỏi đầu tiên trong queue
  const qIdx = queue[0];
  const q = QUESTIONS[qIdx];

  // Render word display
  const wordDisplay = document.getElementById('word-display');
  wordDisplay.innerHTML = `
    <div class="word-label">Which sentence shows</div>
    <div class="word-text">${q.word}</div>
    <div class="word-def">${q.def}</div>
  `;

  // Xáo trộn 4 lựa chọn (1 correct + 3 wrongs)
  const options = shuffle([
    { text: q.correct, isCorrect: true },
    { text: q.wrongs[0], isCorrect: false },
    { text: q.wrongs[1], isCorrect: false },
    { text: q.wrongs[2], isCorrect: false }
  ]);

  // Render options
  const optionsEl = document.getElementById('options');
  optionsEl.innerHTML = '';
  options.forEach(opt => {
    const btn = document.createElement('button');
    btn.className = 'option-card';
    btn.textContent = opt.text;
    btn.addEventListener('click', () => answerChoice(btn, opt.isCorrect, qIdx));
    optionsEl.appendChild(btn);
  });

  // Reset feedback & next btn
  document.getElementById('feedback').className = 'feedback';
  document.getElementById('feedback').innerHTML = '';
  document.getElementById('next-btn').className = 'next-btn';

  // Trigger fade animation
  const gameArea = document.getElementById('game-area');
  gameArea.style.animation = 'none';
  gameArea.offsetHeight;
  gameArea.style.animation = 'fadeIn 0.4s ease';

  // Spotlight beam effect is CSS-only (::before + ::after)
}

// ══════════════════════════════════
//  ANSWER HANDLER
// ══════════════════════════════════

function answerChoice(btn, isCorrect, qIdx) {
  if (answered) return;
  answered = true;
  totalAnswered++;

  const q = QUESTIONS[qIdx];

  // Disable all buttons
  document.querySelectorAll('.option-card').forEach(b => {
    b.classList.add('disabled');
  });

  const fb = document.getElementById('feedback');

  if (isCorrect) {
    btn.classList.add('correct');

    // Đánh dấu hoàn thành + xóa khỏi đầu queue
    completedSet.add(qIdx);
    queue.shift();
    completed = completedSet.size;

    fb.className = 'feedback show correct-fb';
    fb.innerHTML = `
      <div class="fb-title">&#10003; Correct!</div>
      <div class="fb-definition">
        <strong>${q.word}</strong> = ${q.def}
      </div>
    `;
  } else {
    btn.classList.add('wrong');
    mistakes++;

    // Track mistake per word
    mistakeMap[q.word] = (mistakeMap[q.word] || 0) + 1;

    // Highlight câu đúng
    document.querySelectorAll('.option-card').forEach(b => {
      if (b.textContent === q.correct) {
        b.classList.add('show-correct');
      }
    });

    // Xóa khỏi đầu queue, thêm lại vào vị trí ngẫu nhiên phía sau
    queue.shift();
    reinsertQuestion(qIdx);

    fb.className = 'feedback show wrong-fb';
    fb.innerHTML = `
      <div class="fb-title">&#10007; Not quite!</div>
      <div class="fb-definition">
        <strong>${q.word}</strong> = ${q.def}<br>
        The correct answer is: <strong>"${q.correct}"</strong>
      </div>
      <div class="fb-retry">This question will come back later — try again!</div>
    `;
  }

  updateProgress();
  document.getElementById('next-btn').className = 'next-btn show';
}

/**
 * Thêm câu hỏi sai trở lại queue ở vị trí ngẫu nhiên phía sau.
 * Đảm bảo cách vị trí hiện tại ít nhất 2 chỗ (không xuất hiện ngay câu tiếp).
 *
 * Ví dụ queue = [A, B, C, D] và câu X sai:
 *   - minPos = 2 (cách ít nhất 2 vị trí)
 *   - Random vị trí từ 2 đến length → chèn X vào đó
 *   - Kết quả có thể: [A, B, X, C, D] hoặc [A, B, C, X, D] hoặc [A, B, C, D, X]
 */
function reinsertQuestion(qIdx) {
  const minPos = Math.min(2, queue.length); // Cách ít nhất 2, hoặc cuối nếu queue ngắn
  const maxPos = queue.length;              // Vị trí cuối cùng
  const insertAt = minPos + Math.floor(Math.random() * (maxPos - minPos + 1));
  queue.splice(insertAt, 0, qIdx);
}

// ══════════════════════════════════
//  NAVIGATION
// ══════════════════════════════════

function nextStep() {
  if (queue.length === 0) {
    winGame();
  } else {
    showQuestion();
  }
}

function winGame() {
  document.getElementById('game-screen').style.display = 'none';
  const winScreen = document.getElementById('win-screen');
  winScreen.style.display = 'flex';

  document.getElementById('total-answered').textContent = totalAnswered;
  document.getElementById('total-mistakes').textContent = mistakes;

  // Render retry summary (chỉ hiện từ nào bị sai)
  const summaryEl = document.getElementById('retry-summary');
  const entries = Object.entries(mistakeMap).sort((a, b) => b[1] - a[1]);

  if (entries.length === 0) {
    summaryEl.innerHTML = `
      <h4>Perfect Score!</h4>
      <p style="color:#A5D6A7; font-size:0.95rem;">No mistakes — you know all the words!</p>
    `;
  } else {
    let html = `<h4>Words to Review</h4>`;
    entries.forEach(([word, count]) => {
      html += `
        <div class="retry-item">
          <span class="retry-word">${word}</span>
          <span class="retry-count">${count} mistake${count > 1 ? 's' : ''}</span>
        </div>
      `;
    });
    summaryEl.innerHTML = html;
  }
}
