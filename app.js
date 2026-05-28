const questions = window.ITALIAN_A2_QUESTIONS || [];
const storageKey = "italian-a2-review-state";

const state = {
  order: questions.map((question) => question.id),
  index: 0,
  type: "all",
  topic: "all",
  selected: "",
  checked: false,
  streak: 0,
  history: {}
};

const refs = {
  statAccuracy: document.querySelector("#statAccuracy"),
  statAnswered: document.querySelector("#statAnswered"),
  statStreak: document.querySelector("#statStreak"),
  totalQuestions: document.querySelector("#totalQuestions"),
  choiceQuestions: document.querySelector("#choiceQuestions"),
  clozeQuestions: document.querySelector("#clozeQuestions"),
  topicFilters: document.querySelector("#topicFilters"),
  questionLevel: document.querySelector("#questionLevel"),
  questionTopic: document.querySelector("#questionTopic"),
  questionSource: document.querySelector("#questionSource"),
  questionCount: document.querySelector("#questionCount"),
  questionPrompt: document.querySelector("#questionPrompt"),
  questionBody: document.querySelector("#questionBody"),
  feedback: document.querySelector("#feedback"),
  checkBtn: document.querySelector("#checkBtn"),
  nextBtn: document.querySelector("#nextBtn"),
  shuffleBtn: document.querySelector("#shuffleBtn"),
  resetBtn: document.querySelector("#resetBtn"),
  weakTopics: document.querySelector("#weakTopics")
};

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
    const questionIds = questions.map((question) => question.id);
    const savedOrder = Array.isArray(saved.order)
      ? saved.order.filter((id) => questionIds.includes(id))
      : [];
    const newQuestionIds = questionIds.filter((id) => !savedOrder.includes(id));

    state.order = savedOrder.length ? [...savedOrder, ...newQuestionIds] : questionIds;
    state.index = Number.isInteger(saved.index) && saved.index >= 0 ? saved.index : 0;
    state.type = ["all", "choice", "cloze", "mistakes"].includes(saved.type) ? saved.type : "all";
    state.topic = getTopics().includes(saved.topic) ? saved.topic : "all";
    state.history = saved.history || {};
    state.streak = saved.streak || 0;
  } catch {
    state.order = questions.map((question) => question.id);
    state.index = 0;
    state.type = "all";
    state.topic = "all";
    state.history = {};
  }
}

function saveState() {
  localStorage.setItem(
    storageKey,
    JSON.stringify({
      order: state.order,
      index: state.index,
      type: state.type,
      topic: state.topic,
      history: state.history,
      streak: state.streak
    })
  );
}

function normalize(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\u2019/g, "'")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

function getTopics() {
  return ["all", ...Array.from(new Set(questions.map((question) => question.topic))).sort()];
}

function getFilteredQuestions() {
  return state.order
    .map((id) => questions.find((question) => question.id === id))
    .filter(Boolean)
    .filter((question) => {
      const typeMatch =
        state.type === "all" ||
        question.type === state.type ||
        (state.type === "mistakes" && state.history[question.id]?.lastCorrect === false);
      const topicMatch = state.topic === "all" || question.topic === state.topic;
      return typeMatch && topicMatch;
    });
}

function currentQuestion() {
  const filtered = getFilteredQuestions();
  if (!filtered.length) return null;
  if (state.index >= filtered.length) {
    state.index = 0;
    saveState();
  }
  return filtered[state.index];
}

function renderSummary() {
  refs.totalQuestions.textContent = String(questions.length);
  refs.choiceQuestions.textContent = String(questions.filter((question) => question.type === "choice").length);
  refs.clozeQuestions.textContent = String(questions.filter((question) => question.type === "cloze").length);
}

function renderTopics() {
  refs.topicFilters.innerHTML = "";
  getTopics().forEach((topic) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `topic-chip${state.topic === topic ? " active" : ""}`;
    button.textContent = topic === "all" ? "全部主题" : topic;
    button.addEventListener("click", () => {
      state.topic = topic;
      state.index = 0;
      state.selected = "";
      state.checked = false;
      saveState();
      render();
    });
    refs.topicFilters.appendChild(button);
  });
}

function renderQuestion() {
  const filtered = getFilteredQuestions();
  const question = currentQuestion();
  clearFeedback();
  refs.checkBtn.disabled = false;

  if (!question) {
    refs.questionLevel.textContent = "";
    refs.questionTopic.textContent = "";
    refs.questionSource.textContent = "";
    refs.questionCount.textContent = "0 / 0";
    refs.questionPrompt.textContent = "";
    refs.questionBody.innerHTML = '<div class="empty-state">当前筛选下还没有题目。</div>';
    refs.checkBtn.disabled = true;
    return;
  }

  refs.questionLevel.textContent = question.level;
  refs.questionTopic.textContent = question.topic;
  refs.questionSource.textContent = question.source;
  refs.questionCount.textContent = `${state.index + 1} / ${filtered.length}`;
  refs.questionPrompt.textContent = question.prompt;

  if (question.type === "choice") {
    renderChoice(question);
  } else {
    renderCloze(question);
  }
}

function renderChoice(question) {
  refs.questionBody.innerHTML = "";
  const sentence = document.createElement("div");
  sentence.className = "sentence";
  sentence.textContent = question.sentence;

  const options = document.createElement("div");
  options.className = "options";
  question.options.forEach((option) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "option";
    button.textContent = option;
    button.dataset.answer = option;
    button.addEventListener("click", () => {
      if (state.checked) return;
      state.selected = option;
      refs.questionBody.querySelectorAll(".option").forEach((node) => node.classList.remove("selected"));
      button.classList.add("selected");
    });
    options.appendChild(button);
  });

  refs.questionBody.append(sentence, options);
}

function renderCloze(question) {
  const container = document.createElement("div");
  container.className = "cloze-text";
  const line = document.createElement("div");
  line.className = "cloze-line";

  const parts = question.text.split(/(\{\{\d+\}\})/g);
  parts.forEach((part) => {
    const match = part.match(/\{\{(\d+)\}\}/);
    if (!match) {
      line.append(document.createTextNode(part));
      return;
    }
    const index = Number(match[1]);
    const input = document.createElement("input");
    input.className = "blank-input";
    input.dataset.blank = String(index);
    input.placeholder = question.blanks[index]?.hint || "答案";
    input.autocomplete = "off";
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") checkAnswer();
    });
    line.append(input);
  });

  container.appendChild(line);
  refs.questionBody.innerHTML = "";
  refs.questionBody.appendChild(container);
}

function checkAnswer() {
  const question = currentQuestion();
  if (!question || state.checked) return;

  if (!hasAttempt(question)) {
    showNotice("请先完成这道题。", "Completa prima l'esercizio.");
    return;
  }

  const result = question.type === "choice" ? checkChoice(question) : checkCloze(question);
  showFeedback(question, result);
  recordAttempt(question, result.correct);
  state.checked = true;
  refs.checkBtn.disabled = true;
  renderStats();
  renderWeakTopics();
  saveState();
}

function hasAttempt(question) {
  if (question.type === "choice") return Boolean(state.selected);
  return Array.from(refs.questionBody.querySelectorAll(".blank-input")).every((input) => input.value.trim());
}

function checkChoice(question) {
  const selected = state.selected;
  const correct = normalize(selected) === normalize(question.answer);
  refs.questionBody.querySelectorAll(".option").forEach((button) => {
    const isAnswer = normalize(button.dataset.answer) === normalize(question.answer);
    const isSelected = normalize(button.dataset.answer) === normalize(selected);
    button.classList.toggle("correct", isAnswer);
    button.classList.toggle("wrong", isSelected && !correct);
  });
  return {
    correct,
    answerText: question.answer
  };
}

function checkCloze(question) {
  let correctCount = 0;
  const inputs = Array.from(refs.questionBody.querySelectorAll(".blank-input"));
  inputs.forEach((input) => {
    const blank = question.blanks[Number(input.dataset.blank)];
    const accepted = blank.answer.map(normalize);
    const isCorrect = accepted.includes(normalize(input.value));
    input.classList.toggle("correct", isCorrect);
    input.classList.toggle("wrong", !isCorrect);
    if (isCorrect) correctCount += 1;
  });
  const correct = correctCount === question.blanks.length;
  return {
    correct,
    answerText: question.blanks.map((blank) => blank.answer[0]).join(" / ")
  };
}

function buildItalianExplanation(question, result) {
  if (question.explanationIt) return question.explanationIt;
  const topicNotes = {
    "Articoli": "Scegli l'articolo in base a genere, numero e suono iniziale del nome.",
    "Funzioni comunicative": "L'espressione deve essere adatta alla situazione comunicativa.",
    "Futuro": "Il futuro indica un'azione non ancora realizzata o un programma futuro.",
    "Imperativo": "L'imperativo cambia secondo la persona; con tu negativo si usa non + infinito.",
    "Imperfetto": "L'imperfetto descrive abitudini, situazioni o azioni ripetute nel passato.",
    "Lessico": "L'intruso non appartiene allo stesso campo semantico delle altre parole.",
    "Participio passato": "Il participio passato puo essere regolare o irregolare: va memorizzato.",
    "Passato prossimo": "Nel passato prossimo scegli ausiliare e participio secondo verbo e soggetto.",
    "Piacere": "Con piacere il verbo concorda con la cosa che piace.",
    "Plurale": "Il plurale dipende dalla desinenza del nome e dal suono da mantenere.",
    "Possessivi": "Il possessivo concorda con il nome posseduto; i nomi di famiglia hanno regole speciali.",
    "Preposizioni": "La preposizione dipende dal valore della frase: luogo, tempo, durata o relazione.",
    "Pronome ci": "Ci sostituisce un luogo o un'espressione gia menzionata.",
    "Pronome ne": "Ne sostituisce una quantita o una parte di qualcosa gia citato.",
    "Pronomi diretti": "Il pronome diretto sostituisce il complemento oggetto e concorda con il nome.",
    "Pronomi indiretti": "Il pronome indiretto indica a chi o per chi si fa l'azione.",
    "Stare + gerundio": "Stare + gerundio indica un'azione in corso in questo momento.",
    "Verbi riflessivi": "Nei verbi riflessivi il pronome si riferisce al soggetto.",
    "Volerci": "Volerci esprime il tempo o gli elementi necessari in modo impersonale."
  };
  const note = topicNotes[question.topic] || `Rivedi il tema: ${question.topic}.`;
  if (result.correct) {
    return `Esatto: "${result.answerText}" e la forma corretta. ${note}`;
  }
  return `La risposta corretta e "${result.answerText}". ${note}`;
}

function buildChineseExplanation(question, result) {
  if (question.explanationZh) return question.explanationZh;
  if (question.explanation) return question.explanation;
  return `正确答案是“${result.answerText}”。建议复习：${question.topic}。`;
}

function buildQuestionTranslation(question) {
  if (question.translationZh) return question.translationZh;

  const prompt = translatePrompt(question.prompt, question.topic);
  const body =
    question.type === "choice"
      ? question.sentence
      : question.text.replace(/\{\{\d+\}\}/g, "___");
  return `${prompt} 原文：${body}`;
}

function translatePrompt(prompt, topic) {
  const text = normalize(prompt);
  if (text.includes("intruso")) return "找出不同类的一项。";
  if (text.includes("plurale")) return "找出这个词的复数形式。";
  if (text.includes("passato prossimo")) return "用近过去时的正确形式补全句子。";
  if (text.includes("imperfetto")) return "用未完成过去时补全句子。";
  if (text.includes("futuro")) return "用将来时补全句子。";
  if (text.includes("preposizione")) return "用正确的介词补全句子。";
  if (text.includes("pronome indiretto")) return "用正确的间接宾语代词补全句子。";
  if (text.includes("pronome diretto")) return "用正确的直接宾语代词补全句子。";
  if (text.includes("possessivo")) return "用正确的物主形容词补全句子。";
  if (text.includes("imperativo")) return "用正确的命令式补全句子。";
  if (text.includes("parola appropriata")) return "选择合适的词补全句子。";
  if (text.includes("espressione appropriata")) return "选择适合该情景的表达。";
  if (text.includes("forma verbale")) return "用正确的动词形式补全句子。";
  if (text.includes("completa")) return "补全句子。";
  return `题目主题：${topic}。`;
}

function clearFeedback() {
  refs.feedback.className = "feedback";
  refs.feedback.innerHTML = "";
}

function showNotice(zh, it) {
  refs.feedback.className = "feedback show notice";
  refs.feedback.innerHTML = "";
  refs.feedback.append(createFeedbackRow("中文", zh), createFeedbackRow("Italiano", it));
}

function showFeedback(question, result) {
  refs.feedback.className = `feedback show ${result.correct ? "good" : "bad"}`;
  refs.feedback.innerHTML = "";
  const zhLead = result.correct ? "正确。" : `还差一点。正确答案：${result.answerText}。`;
  const itLead = result.correct ? "Corretto." : "Non ancora.";
  refs.feedback.append(
    createFeedbackRow("Italiano", `${itLead} ${buildItalianExplanation(question, result)}`),
    createFeedbackRow("题目翻译", buildQuestionTranslation(question)),
    createFeedbackRow("中文", `${zhLead}${buildChineseExplanation(question, result)}`)
  );
}

function createFeedbackRow(label, text) {
  const row = document.createElement("div");
  row.className = "feedback-row";

  const labelNode = document.createElement("span");
  labelNode.className = "feedback-label";
  labelNode.textContent = label;

  const textNode = document.createElement("span");
  textNode.textContent = text;

  row.append(labelNode, textNode);
  return row;
}

function recordAttempt(question, correct) {
  const previous = state.history[question.id] || { attempts: 0, correct: 0, lastCorrect: null, topic: question.topic };
  previous.attempts += 1;
  previous.correct += correct ? 1 : 0;
  previous.lastCorrect = correct;
  previous.topic = question.topic;
  state.history[question.id] = previous;
  state.streak = correct ? state.streak + 1 : 0;
}

function renderStats() {
  const entries = Object.values(state.history);
  const answered = entries.reduce((sum, item) => sum + item.attempts, 0);
  const correct = entries.reduce((sum, item) => sum + item.correct, 0);
  const accuracy = answered ? Math.round((correct / answered) * 100) : 0;
  refs.statAccuracy.textContent = `${accuracy}%`;
  refs.statAnswered.textContent = String(answered);
  refs.statStreak.textContent = String(state.streak);
}

function renderWeakTopics() {
  const topicStats = {};
  Object.values(state.history).forEach((item) => {
    topicStats[item.topic] ||= { attempts: 0, correct: 0 };
    topicStats[item.topic].attempts += item.attempts;
    topicStats[item.topic].correct += item.correct;
  });

  const weak = Object.entries(topicStats)
    .map(([topic, stats]) => ({
      topic,
      misses: stats.attempts - stats.correct,
      accuracy: stats.attempts ? Math.round((stats.correct / stats.attempts) * 100) : 0
    }))
    .filter((item) => item.misses > 0)
    .sort((a, b) => b.misses - a.misses)
    .slice(0, 5);

  refs.weakTopics.innerHTML = "";
  if (!weak.length) {
    refs.weakTopics.innerHTML = '<div class="weak-item"><span>暂无错题</span><strong>0</strong></div>';
    return;
  }

  weak.forEach((item) => {
    const row = document.createElement("div");
    row.className = "weak-item";
    row.innerHTML = `<span>${item.topic}</span><strong>${item.accuracy}%</strong>`;
    refs.weakTopics.appendChild(row);
  });
}

function nextQuestion() {
  const filtered = getFilteredQuestions();
  if (!filtered.length) return;
  state.index = (state.index + 1) % filtered.length;
  state.selected = "";
  state.checked = false;
  saveState();
  renderQuestion();
}

function shuffleQuestions() {
  state.order = [...state.order].sort(() => Math.random() - 0.5);
  state.index = 0;
  state.selected = "";
  state.checked = false;
  saveState();
  renderQuestion();
}

function resetProgress() {
  const ok = window.confirm("确认清空本浏览器里的答题记录？");
  if (!ok) return;
  state.history = {};
  state.streak = 0;
  state.index = 0;
  state.type = "all";
  state.topic = "all";
  state.order = questions.map((question) => question.id);
  localStorage.removeItem(storageKey);
  render();
}

function bindEvents() {
  document.querySelectorAll(".segment").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".segment").forEach((node) => node.classList.remove("active"));
      button.classList.add("active");
      state.type = button.dataset.type || "all";
      state.index = 0;
      state.selected = "";
      state.checked = false;
      saveState();
      renderQuestion();
    });
  });

  refs.checkBtn.addEventListener("click", checkAnswer);
  refs.nextBtn.addEventListener("click", nextQuestion);
  refs.shuffleBtn.addEventListener("click", shuffleQuestions);
  refs.resetBtn.addEventListener("click", resetProgress);
}

function renderSegments() {
  document.querySelectorAll(".segment").forEach((button) => {
    button.classList.toggle("active", (button.dataset.type || "all") === state.type);
  });
}

function render() {
  renderSegments();
  renderSummary();
  renderTopics();
  renderQuestion();
  renderStats();
  renderWeakTopics();
}

loadState();
bindEvents();
render();
