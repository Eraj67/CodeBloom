(function () {
  "use strict";

  const stateRoot = document.getElementById("quiz-state");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const params = new URLSearchParams(window.location.search);
  const quizId = params.get("id");
  let quiz = null;
  let progress = null;
  let storageKey = "";

  function loadingScreen() {
    stateRoot.replaceChildren();
    const card = document.createElement("div");
    card.className = "quiz-loading card";
    const dot = document.createElement("span");
    dot.className = "quiz-loading-dot";
    const text = document.createElement("p");
    text.textContent = "Loading quiz...";
    card.append(dot, text);
    stateRoot.append(card);
  }

  // fallback value if a quiz link is missing or not allowed
  const FALLBACK_URL = "../courses.html";

  // Quiz links and imagesstay inside CodeBloom
  function resolveSameOriginUrl(url) {
    if (typeof url !== "string" || !url.trim()) return null;
    try {
      const parsedUrl = new URL(url.trim(), window.location.href);
      if (!["http:", "https:"].includes(parsedUrl.protocol)) return null;
      if (parsedUrl.origin !== window.location.origin) return null;
      return parsedUrl.href;
    } catch (error) {
      return null;
    }
  }

  function escapeSafeUrl(url, fallback) {
    return resolveSameOriginUrl(url) || fallback;
  }

  function safeImageUrl(src) {
    return resolveSameOriginUrl(src) || "";
  }

  function textWithCode(text) {
    const fragment = document.createDocumentFragment();
    if (typeof text !== "string") return fragment;
    const pieces = text.split("`");
    pieces.forEach((piece, index) => {
      if (!piece) return;
      if (index % 2 === 1) {
        const code = document.createElement("code");
        code.textContent = piece;
        fragment.append(code);
      } else {
        fragment.append(document.createTextNode(piece));
      }
    });
    return fragment;
  }

  function validateQuiz(data, fileId) {
    const problems = [];
    if (!data || typeof data !== "object") return ["The quiz file must contain a JSON object."];

    if (typeof data.id !== "string" || !data.id) problems.push("The quiz id is missing.");
    if (fileId && data.id !== fileId) problems.push(`The quiz id "${data.id}" must equal the file name "${fileId}".`);
    if (typeof data.course !== "string" || !data.course.trim()) problems.push("The course name is missing.");
    if (typeof data.label !== "string" || !data.label.trim()) problems.push("The quiz label is missing.");
    if (!Number.isFinite(data.passMark) || data.passMark < 0 || data.passMark > 100) problems.push("passMark must be a percent from 0 to 100.");
    if (!Number.isInteger(data.maxAttempts) || data.maxAttempts < 0) problems.push("maxAttempts must be 0 or a positive whole number.");
    if (typeof data.exitUrl !== "string" || !data.exitUrl.trim()) problems.push("exitUrl is missing.");
    else if (!resolveSameOriginUrl(data.exitUrl)) problems.push('exitUrl must be a link to a CodeBloom page, for example "../courses.html".');
    if (data.nextUrl !== undefined && data.nextUrl !== "" && !resolveSameOriginUrl(data.nextUrl)) problems.push("nextUrl must be empty or a link to a CodeBloom page.");
    if (!Array.isArray(data.questions) || data.questions.length < 1) problems.push("The quiz needs at least one question.");

    if (Array.isArray(data.questions)) {
      data.questions.forEach((question, questionIndex) => {
        const number = questionIndex + 1;
        if (!question || typeof question !== "object") {
          problems.push(`Question ${number}: the question must be an object.`);
          return;
        }
        if (typeof question.question !== "string" || !question.question.trim()) problems.push(`Question ${number}: question text is missing.`);
        if (!Array.isArray(question.options) || question.options.length < 2 || question.options.length > 6) {
          problems.push(`Question ${number}: provide between 2 and 6 options.`);
        } else if (!question.options.every((option) => typeof option === "string")) {
          problems.push(`Question ${number}: every option must be text.`);
        }
        if (!Number.isInteger(question.answer)) {
          problems.push(`Question ${number}: answer must be the number of the correct option.`);
        } else if (Array.isArray(question.options) && (question.answer < 0 || question.answer >= question.options.length)) {
          problems.push(`Question ${number}: answer must refer to one of the option numbers.`);
        }
        if (typeof question.explanation !== "string" || !question.explanation.trim()) problems.push(`Question ${number}: an explanation is missing.`);
        if (question.image !== undefined) {
          if (!question.image || typeof question.image !== "object") problems.push(`Question ${number}: image must be an object.`);
          else if (typeof question.image.src !== "string" || !question.image.src.trim()) problems.push(`Question ${number}: image src is missing.`);
          else if (!resolveSameOriginUrl(question.image.src)) problems.push(`Question ${number}: image src must be a picture on this site, for example "images/pic.png".`);
          else if (typeof question.image.alt !== "string" || !question.image.alt.trim()) problems.push(`Question ${number}: image alt text is required.`);
        }
      });
    }
    return problems;
  }

  function getStorage(key) {
    try {
      const value = window.localStorage.getItem(key);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      return null;
    }
  }

  function setStorage(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      // Storage can be blocked; the quiz remains usable in memory.
    }
  }

  function removeStorage(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (error) {
      // Storage can be blocked; no action is needed.
    }
  }

  function saveProgress() {
    setStorage(storageKey, progress);
  }

  function makeFingerprint() {
    return JSON.stringify(quiz.questions);
  }

  function freshProgress() {
    return {
      fingerprint: makeFingerprint(),
      currentIndex: 0,
      answers: new Array(quiz.questions.length).fill(null),
      checked: new Array(quiz.questions.length).fill(false),
      attempts: 0,
      bestScore: 0,
      passed: false,
      lastResult: null
    };
  }

  // NOTE: frontend-only. Progress, attempts and results live in localStorage, which a
  // student can edit or clear. They are for practice and are NOT authoritative.
  // Do not use them for certificates, verified course completion or restricted
  // assessments. See README.md ("Limitations") for what the backend must do first.
  function loadProgress() {
    storageKey = `codebloom.quiz.${quiz.id}`;
    const saved = getStorage(storageKey);
    if (!saved || saved.fingerprint !== makeFingerprint()) {
      progress = freshProgress();
      saveProgress();
      return;
    }
    progress = {
      fingerprint: makeFingerprint(),
      currentIndex: Number.isInteger(saved.currentIndex) ? Math.min(saved.currentIndex, quiz.questions.length - 1) : 0,
      answers: Array.isArray(saved.answers) ? saved.answers.slice(0, quiz.questions.length) : [],
      checked: Array.isArray(saved.checked) ? saved.checked.slice(0, quiz.questions.length) : [],
      attempts: Number.isInteger(saved.attempts) ? saved.attempts : 0,
      bestScore: Number.isFinite(saved.bestScore) ? saved.bestScore : 0,
      passed: Boolean(saved.passed),
      lastResult: saved.lastResult && typeof saved.lastResult === "object" ? saved.lastResult : null
    };
    while (progress.answers.length < quiz.questions.length) progress.answers.push(null);
    while (progress.checked.length < quiz.questions.length) progress.checked.push(false);
  }

  function showMessage(title, body, problems, backUrl) {
    stateRoot.replaceChildren();
    const card = document.createElement("section");
    card.className = "quiz-message card";
    const heading = document.createElement("h1");
    heading.textContent = title;
    heading.tabIndex = -1;
    card.append(heading);
    if (body) {
      const text = document.createElement("p");
      text.textContent = body;
      card.append(text);
    }
    if (Array.isArray(problems) && problems.length) {
      const list = document.createElement("ul");
      list.className = "quiz-error-list";
      problems.forEach((problem) => {
        const item = document.createElement("li");
        item.textContent = problem;
        list.append(item);
      });
      card.append(list);
    }
    if (backUrl) {
      const link = document.createElement("a");
      link.className = "quiz-button quiz-button-primary";
      link.href = escapeSafeUrl(backUrl, FALLBACK_URL);
      link.textContent = "Back to courses";
      card.append(link);
    }
    stateRoot.append(card);
  }

  async function loadQuiz() {
    loadingScreen();
    if (!quizId) {
      showMessage("Choose a quiz from your course", "Select a lesson and start its quiz.", null, FALLBACK_URL);
      return;
    }
    try {
      const response = await fetch(`quizzes/${encodeURIComponent(quizId)}.json`);
      if (!response.ok) throw new Error(`Quiz file could not be loaded (${response.status}).`);
      const data = await response.json();
      const problems = validateQuiz(data, quizId);
      if (problems.length) {
        showMessage("This quiz could not be loaded", "Please fix the following JSON problems:", problems, FALLBACK_URL);
        return;
      }
      quiz = data;
      loadProgress();
      const attemptsExhausted = quiz.maxAttempts > 0 && progress.attempts >= quiz.maxAttempts && !progress.passed;
      // Show the saved results only if a run has finished. A practice run that is
      // still in progress (lastResult is null) carries on where the student left off.
      if (progress.lastResult && (progress.passed || attemptsExhausted)) {
        showResults(false);
      } else {
        renderQuestion(progress.currentIndex, "none");
      }
    } catch (error) {
      showMessage("Quiz not found", "This quiz is missing or could not be read. Check the quiz id and JSON file.", null, FALLBACK_URL);
    }
  }

  function updateProgressBar() {
    const fill = document.querySelector(".quiz-progress-fill");
    const percent = ((progress.currentIndex + 1) / quiz.questions.length) * 100;
    if (fill) fill.style.width = `${percent}%`;
  }

  function createOption(question, questionIndex, optionIndex) {
    const label = document.createElement("label");
    label.className = "quiz-option";
    label.style.setProperty("--quiz-option-index", optionIndex);
    label.dataset.index = String(optionIndex);

    const input = document.createElement("input");
    input.type = "radio";
    input.name = `quiz-question-${questionIndex}`;
    input.value = String(optionIndex);
    input.checked = progress.answers[questionIndex] === optionIndex;
    input.disabled = progress.checked[questionIndex];
    input.setAttribute("aria-label", `${String.fromCharCode(65 + optionIndex)}: ${question.options[optionIndex]}`);

    const badge = document.createElement("span");
    badge.className = "quiz-badge";
    badge.textContent = String.fromCharCode(65 + optionIndex);

    const text = document.createElement("span");
    text.append(textWithCode(question.options[optionIndex]));

    label.append(input, badge, text);

    if (progress.checked[questionIndex]) {
      label.setAttribute("aria-disabled", "true");
      if (optionIndex === question.answer) label.classList.add("is-correct");
      if (progress.answers[questionIndex] === optionIndex && optionIndex !== question.answer) label.classList.add("is-wrong");
      if (optionIndex !== question.answer && progress.answers[questionIndex] !== optionIndex) label.classList.add("is-dimmed");
    } else if (progress.answers[questionIndex] === optionIndex) {
      label.classList.add("is-selected");
    }

    label.addEventListener("change", () => {
      if (progress.checked[questionIndex]) return;
      progress.answers[questionIndex] = optionIndex;
      saveProgress();
      document.querySelectorAll(".quiz-option").forEach((option) => option.classList.remove("is-selected"));
      label.classList.add("is-selected");
      const checkButton = document.getElementById("quiz-main-button");
      checkButton.disabled = false;
      if (!reducedMotion.matches) checkButton.classList.remove("is-enabled");
      void checkButton.offsetWidth;
      if (!reducedMotion.matches) checkButton.classList.add("is-enabled");
    });

    label.addEventListener("pointermove", (event) => {
      const rect = label.getBoundingClientRect();
      label.style.setProperty("--quiz-mouse-x", `${event.clientX - rect.left}px`);
      label.style.setProperty("--quiz-mouse-y", `${event.clientY - rect.top}px`);
    });

    label.addEventListener("pointerdown", (event) => {
      if (progress.checked[questionIndex] || reducedMotion.matches) return;
      const rect = label.getBoundingClientRect();
      const ripple = document.createElement("span");
      ripple.className = "quiz-ripple";
      ripple.style.left = `${event.clientX - rect.left}px`;
      ripple.style.top = `${event.clientY - rect.top}px`;
      label.append(ripple);
      window.setTimeout(() => ripple.remove(), 600);
    });

    return label;
  }

  function renderQuestion(index, direction) {
    progress.currentIndex = index;
    saveProgress();
    stateRoot.replaceChildren();

    const shell = document.createElement("div");
    shell.className = "quiz-shell";

    const topline = document.createElement("div");
    topline.className = "quiz-topline";
    const titleWrap = document.createElement("div");
    const course = document.createElement("p");
    course.className = "quiz-course";
    course.textContent = quiz.course;
    const label = document.createElement("h1");
    label.className = "quiz-label";
    label.textContent = quiz.label;
    titleWrap.append(course, label);

    const exitUrl = escapeSafeUrl(quiz.exitUrl, FALLBACK_URL);
    const exit = document.createElement("a");
    exit.className = "quiz-exit";
    exit.href = exitUrl;
    exit.textContent = "Exit";
    topline.append(titleWrap, exit);

    const progressRow = document.createElement("div");
    progressRow.className = "quiz-progress-row";
    const track = document.createElement("div");
    track.className = "quiz-progress-track";
    track.setAttribute("role", "progressbar");
    track.setAttribute("aria-valuemin", "0");
    track.setAttribute("aria-valuemax", String(quiz.questions.length));
    track.setAttribute("aria-valuenow", String(index + 1));
    const fill = document.createElement("div");
    fill.className = "quiz-progress-fill";
    fill.style.width = `${((index + 1) / quiz.questions.length) * 100}%`;
    track.append(fill);
    const count = document.createElement("span");
    count.className = "quiz-question-count";
    count.textContent = `Question ${index + 1} of ${quiz.questions.length}`;
    progressRow.append(track, count);

    const card = document.createElement("section");
    card.className = "quiz-card";
    if (direction === "next") card.classList.add("is-next");
    if (direction === "prev") card.classList.add("is-prev");

    const question = quiz.questions[index];
    const heading = document.createElement("h2");
    heading.className = "quiz-heading";
    heading.id = "quiz-question-heading";
    heading.tabIndex = -1;
    heading.append(textWithCode(question.question));

    card.append(heading);

    if (question.image && typeof question.image === "object") {
      const src = safeImageUrl(question.image.src);
      if (src) {
        const figure = document.createElement("figure");
        figure.className = "quiz-image";
        const image = document.createElement("img");
        image.src = src;
        image.alt = question.image.alt;
        image.addEventListener("error", () => figure.remove());
        figure.append(image);
        if (typeof question.image.caption === "string" && question.image.caption.trim()) {
          const caption = document.createElement("figcaption");
          caption.textContent = question.image.caption;
          figure.append(caption);
        }
        card.append(figure);
      }
    }

    const fieldset = document.createElement("fieldset");
    fieldset.className = "quiz-options";
    const legend = document.createElement("legend");
    legend.hidden = true;
    legend.textContent = "Choose one answer";
    fieldset.append(legend);
    question.options.forEach((option, optionIndex) => {
      fieldset.append(createOption(question, index, optionIndex));
    });
    card.append(fieldset);

    if (progress.checked[index]) {
      showFeedback(card, question, index);
    }

    const actions = document.createElement("div");
    actions.className = "quiz-actions";
    const previous = document.createElement("button");
    previous.type = "button";
    previous.className = "quiz-button";
    previous.textContent = "Previous";
    previous.disabled = index === 0;
    previous.addEventListener("click", () => renderQuestion(index - 1, "prev"));

    const right = document.createElement("div");
    right.className = "quiz-actions-right";
    const main = document.createElement("button");
    main.type = "button";
    main.id = "quiz-main-button";
    main.className = "quiz-button quiz-button-primary";

    if (progress.checked[index]) {
      main.textContent = index === quiz.questions.length - 1 ? "Finish" : "Next";
      main.disabled = false;
    } else {
      main.textContent = "Check";
      main.disabled = progress.answers[index] === null;
    }

    main.addEventListener("click", () => handleMainButton(index));
    right.append(main);
    actions.append(previous, right);
    card.append(actions);

    shell.append(topline, progressRow, card);
    stateRoot.append(shell);
    heading.focus({ preventScroll: true });
  }

  function showFeedback(card, question, index) {
    const selected = progress.answers[index];
    const correct = selected === question.answer;
    const feedback = document.createElement("div");
    feedback.className = `quiz-feedback ${correct ? "is-correct" : "is-wrong"}`;
    const copy = document.createElement("div");
    const title = document.createElement("h3");
    title.textContent = correct ? "Correct!" : "Not quite";
    const explanation = document.createElement("p");
    explanation.append(textWithCode(question.explanation));
    copy.append(title, explanation);
    const icon = document.createElement("span");
    icon.className = `quiz-status-icon ${correct ? "correct" : "wrong"}`;
    icon.textContent = correct ? "✓" : "×";
    feedback.append(copy, icon);
    card.append(feedback);
  }

  function handleCheck(index) {
    const selected = progress.answers[index];
    if (selected === null || progress.checked[index]) return;
    progress.checked[index] = true;
    saveProgress();
    const correct = selected === quiz.questions[index].answer;
    renderQuestion(index, "none");
    const card = document.querySelector(".quiz-card");
    if (card) card.classList.add(correct ? "is-correct-glow" : "is-wrong-glow");
    if (correct && !reducedMotion.matches) {
      const icon = card ? card.querySelector(".quiz-status-icon.correct") : null;
      if (icon) burstSparks(icon);
    }
  }

  function handleMainButton(index) {
    if (!progress.checked[index]) {
      handleCheck(index);
      return;
    }
    if (index < quiz.questions.length - 1) {
      renderQuestion(index + 1, "next");
    } else {
      finishQuiz();
    }
  }

  // NOTE: the score is calculated here in the browser and attempt limits are enforced
  // here too, so both are for practice only (see the note above loadProgress and README.md).
  function finishQuiz() {
    let correctCount = 0;
    quiz.questions.forEach((question, index) => {
      if (progress.answers[index] === question.answer) correctCount += 1;
    });
    const percent = Math.round((correctCount / quiz.questions.length) * 100);
    const wasPassed = progress.passed;

    if (!progress.passed) progress.attempts += 1;
    if (percent > progress.bestScore) progress.bestScore = percent;
    const passed = percent >= quiz.passMark;
    const freshPass = passed && !wasPassed;
    if (passed) progress.passed = true;

    progress.lastResult = {
      correctCount,
      total: quiz.questions.length,
      percent,
      passed,
      attempt: progress.attempts,
      completedAt: Date.now()
    };
    saveProgress();
    showResults(freshPass);
  }

  function showResults(freshPass) {
    stateRoot.replaceChildren();
    const result = progress.lastResult || {
      correctCount: quiz.questions.reduce((count, question, index) => count + (progress.answers[index] === question.answer ? 1 : 0), 0),
      total: quiz.questions.length,
      percent: 0,
      passed: false,
      attempt: progress.attempts
    };
    if (!result.percent && result.correctCount >= 0) {
      result.percent = Math.round((result.correctCount / result.total) * 100);
    }

    const results = document.createElement("section");
    results.className = "quiz-results";
    const heading = document.createElement("h1");
    heading.className = "quiz-results-heading";
    heading.id = "quiz-results-heading";
    heading.tabIndex = -1;
    heading.textContent = "Your results";

    const ring = document.createElement("div");
    ring.className = "quiz-score-ring";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 120 120");
    svg.setAttribute("aria-hidden", "true");
    const ringBackground = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    ringBackground.setAttribute("class", "ring-bg");
    ringBackground.setAttribute("cx", "60");
    ringBackground.setAttribute("cy", "60");
    ringBackground.setAttribute("r", "52");
    const ringValue = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    ringValue.setAttribute("class", "ring-value");
    ringValue.setAttribute("cx", "60");
    ringValue.setAttribute("cy", "60");
    ringValue.setAttribute("r", "52");
    svg.append(ringBackground, ringValue);
    ring.append(svg);
    const number = document.createElement("div");
    number.className = "quiz-score-number";
    number.textContent = "0%";
    ring.append(number);

    const details = document.createElement("p");
    details.className = "quiz-score-details";
    details.textContent = `${result.correctCount} / ${result.total} correct`;

    const status = document.createElement("span");
    status.className = `quiz-badge-status ${result.passed ? "pass" : "fail"}`;
    status.textContent = result.passed ? "Passed" : "Not passed";

    const passRule = document.createElement("p");
    passRule.className = "quiz-pass-rule";
    passRule.textContent = `Pass rule: ${quiz.passMark}% correct`;

    const attemptLine = document.createElement("p");
    attemptLine.className = "quiz-attempt-line";
    if (progress.passed) {
      attemptLine.textContent = `Attempt ${Math.max(1, result.attempt)} • Passed and kept for practice`;
    } else if (quiz.maxAttempts === 0) {
      attemptLine.textContent = `Attempt ${progress.attempts} • Unlimited attempts`;
    } else {
      attemptLine.textContent = `Attempt ${progress.attempts} of ${quiz.maxAttempts}`;
    }

    const actions = document.createElement("div");
    actions.className = "quiz-results-actions";

    const review = document.createElement("button");
    review.type = "button";
    review.className = "quiz-button";
    review.textContent = "Review answers";
    const reviewList = document.createElement("div");
    reviewList.className = "quiz-review";
    reviewList.hidden = true;

    quiz.questions.forEach((question, index) => {
      const item = document.createElement("article");
      item.className = "quiz-review-item";
      const title = document.createElement("h3");
      title.append(textWithCode(`Question ${index + 1}: ${question.question}`));
      const yourAnswer = document.createElement("p");
      const yourText = progress.answers[index] === null ? "No answer" : question.options[progress.answers[index]];
      const yourLabel = document.createElement("strong");
      yourLabel.textContent = "Your answer: ";
      yourAnswer.append(yourLabel, textWithCode(yourText));
      const correctAnswer = document.createElement("p");
      const correctLabel = document.createElement("strong");
      correctLabel.textContent = "Correct answer: ";
      correctAnswer.append(correctLabel, textWithCode(question.options[question.answer]));
      const explanation = document.createElement("p");
      const explanationLabel = document.createElement("strong");
      explanationLabel.textContent = "Explanation: ";
      explanation.append(explanationLabel, textWithCode(question.explanation));
      item.append(title, yourAnswer, correctAnswer, explanation);
      reviewList.append(item);
    });

    review.addEventListener("click", () => {
      reviewList.hidden = !reviewList.hidden;
      review.textContent = reviewList.hidden ? "Review answers" : "Hide review";
      if (!reviewList.hidden) {
        Array.from(reviewList.children).forEach((item, index) => {
          item.style.animationDelay = `${index * 0.07}s`;
        });
      }
    });

    actions.append(review);

    const attemptsExhausted = quiz.maxAttempts > 0 && progress.attempts >= quiz.maxAttempts && !progress.passed;
    if (!attemptsExhausted || progress.passed) {
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "quiz-button";
      retry.textContent = "Retry";
      retry.addEventListener("click", () => {
        progress.currentIndex = 0;
        progress.answers = new Array(quiz.questions.length).fill(null);
        progress.checked = new Array(quiz.questions.length).fill(false);
        progress.lastResult = null;
        saveProgress();
        renderQuestion(0, "next");
      });
      actions.append(retry);
    }

    const backUrl = escapeSafeUrl(quiz.exitUrl, FALLBACK_URL);
    const back = document.createElement("a");
    back.className = "quiz-button";
    back.href = backUrl;
    back.textContent = "Back to course";
    actions.append(back);

    if (progress.passed && typeof quiz.nextUrl === "string" && quiz.nextUrl.trim()) {
      const nextUrl = escapeSafeUrl(quiz.nextUrl, "");
      if (nextUrl) {
        const continueLink = document.createElement("a");
        continueLink.className = "quiz-button quiz-button-primary";
        continueLink.href = nextUrl;
        continueLink.textContent = "Continue";
        actions.append(continueLink);
      }
    }

    results.append(heading, ring, details, status, passRule, attemptLine, actions, reviewList);
    stateRoot.append(results);
    heading.focus({ preventScroll: true });

    if (!reducedMotion.matches) {
      ring.classList.add("is-filled");
      window.requestAnimationFrame(() => {
        const ringValue = ring.querySelector(".ring-value");
        ringValue.style.strokeDashoffset = String(326.73 - (326.73 * result.percent / 100));
        animateScore(number, result.percent);
      });
      if (freshPass) confetti();
    } else {
      number.textContent = `${result.percent}%`;
      const ringValue = ring.querySelector(".ring-value");
      ringValue.style.strokeDashoffset = String(326.73 - (326.73 * result.percent / 100));
    }
  }

  function animateScore(element, target) {
    if (reducedMotion.matches) {
      element.textContent = `${target}%`;
      return;
    }
    let frame = 0;
    const frames = 40;
    const timer = window.setInterval(() => {
      frame += 1;
      element.textContent = `${Math.round(target * frame / frames)}%`;
      if (frame >= frames) window.clearInterval(timer);
    }, 20);
  }

  function burstSparks(icon) {
    const rect = icon.getBoundingClientRect();
    for (let index = 0; index < 10; index += 1) {
      const angle = (Math.PI * 2 * index) / 10;
      const distance = 30 + Math.random() * 18;
      const spark = document.createElement("span");
      spark.className = "quiz-spark";
      spark.style.left = `${rect.left + rect.width / 2}px`;
      spark.style.top = `${rect.top + rect.height / 2}px`;
      spark.style.setProperty("--spark-x", `${Math.cos(angle) * distance}px`);
      spark.style.setProperty("--spark-y", `${Math.sin(angle) * distance}px`);
      document.body.append(spark);
      window.setTimeout(() => spark.remove(), 700);
    }
  }

  function confetti() {
    const colors = ["#f6d88f", "#4caf82", "#ffffff", "#e0645f"];
    for (let index = 0; index < 36; index += 1) {
      const piece = document.createElement("span");
      piece.className = "quiz-confetti";
      piece.style.left = `${20 + Math.random() * 60}%`;
      piece.style.top = "-20px";
      piece.style.background = colors[index % colors.length];
      piece.style.setProperty("--confetti-x", `${-120 + Math.random() * 240}px`);
      piece.style.animationDelay = `${Math.random() * 0.25}s`;
      document.body.append(piece);
      window.setTimeout(() => piece.remove(), 1700);
    }
  }

  document.addEventListener("keydown", (event) => {
    if (!quiz) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const activeTag = document.activeElement && document.activeElement.tagName;
    if (activeTag === "INPUT" && document.activeElement.type === "text") return;

    const key = event.key.toLowerCase();
    if (/^[a-f1-6]$/.test(key) && !progress.checked[progress.currentIndex]) {
      let optionIndex = -1;
      if (/^[a-f]$/.test(key)) optionIndex = key.charCodeAt(0) - 97;
      if (/^[1-6]$/.test(key)) optionIndex = Number(key) - 1;
      if (optionIndex >= 0 && optionIndex < quiz.questions[progress.currentIndex].options.length) {
        const input = document.querySelector(`.quiz-option[data-index="${optionIndex}"] input`);
        if (input) {
          input.checked = true;
          input.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }
    }
    if (event.key === "Enter") {
      const target = event.target;
      if (target && (target.tagName === "BUTTON" || target.tagName === "A")) return;
      const main = document.getElementById("quiz-main-button");
      if (main && !main.disabled) {
        event.preventDefault();
        main.click();
      }
    }
  });

  loadingScreen();
  loadQuiz();
})();