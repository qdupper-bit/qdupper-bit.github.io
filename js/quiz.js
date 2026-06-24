/* =====================================================================
   CLEAR CUT CFI — FOI quiz engine
   ---------------------------------------------------------------------
   Each quiz page defines a global before loading this file:

     window.CCFI_QUIZ = {
       task:  "A",
       title: "Human Behavior & Communication",
       area:  "FOI · ACS Area I · Task A",
       serve: 10,                  // questions per session (optional, default 10)
       questions: [
         {
           q: "Question text?",
           choices: ["A text", "B text", "C text"],
           answer: 0,              // index of the correct choice
           ref: "Aviation Instructor's Handbook, Ch. 2",
           explain: "Why the answer is correct."
         },
         ...
       ]
     };

   Questions and choices are shuffled on every attempt, and a random
   subset of `serve` questions is drawn from the bank — so each run is a
   fresh test, not a memory exercise.
   ===================================================================== */
(function () {
  "use strict";
  var Q = window.CCFI_QUIZ;
  var root = document.getElementById("quiz");
  if (!Q || !root || !Array.isArray(Q.questions) || !Q.questions.length) return;

  var SERVE = Math.min(Q.serve || 10, Q.questions.length);
  var KEYS = ["A", "B", "C", "D", "E", "F"];

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  var session, idx, score;

  function buildSession() {
    session = shuffle(Q.questions).slice(0, SERVE).map(function (item) {
      var choices = item.choices.map(function (text, i) {
        return { text: text, correct: i === item.answer };
      });
      choices = shuffle(choices);
      return {
        q: item.q,
        ref: item.ref || "",
        explain: item.explain || "",
        choices: choices,
        correctIdx: choices.findIndex(function (c) { return c.correct; }),
        picked: null
      };
    });
    idx = 0;
    score = 0;
  }

  function renderQuestion() {
    var item = session[idx];
    var pct = Math.round((idx / SERVE) * 100);

    var html = '' +
      '<div class="quiz-head">' +
        '<div class="row">' +
          '<span>Question <b>' + (idx + 1) + '</b> / ' + SERVE + '</span>' +
          '<span class="score">Score <b>' + score + '</b></span>' +
        '</div>' +
        '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
      '</div>' +
      '<div class="q-card">' +
        (item.ref ? '<p class="q-ref">' + esc(item.ref) + '</p>' : '') +
        '<p class="q-text">' + esc(item.q) + '</p>' +
        '<ul class="choices">' +
          item.choices.map(function (c, i) {
            return '<li><button class="choice" data-i="' + i + '">' +
              '<span class="key">' + KEYS[i] + '</span>' +
              '<span class="label">' + esc(c.text) + '</span>' +
            '</button></li>';
          }).join('') +
        '</ul>' +
        '<div class="explain" id="explain" hidden></div>' +
      '</div>' +
      '<div class="quiz-actions">' +
        '<a class="btn btn-ghost btn-sm" href="/resources/">Exit to all quizzes</a>' +
        '<button class="btn btn-primary" id="next" hidden>Next question →</button>' +
      '</div>';

    root.innerHTML = html;

    var buttons = root.querySelectorAll(".choice");
    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () { onPick(parseInt(btn.dataset.i, 10)); });
    });

    var next = root.querySelector("#next");
    next.addEventListener("click", advance);
    // focus management for keyboard users
    if (buttons[0]) buttons[0].focus();
  }

  function onPick(i) {
    var item = session[idx];
    if (item.picked !== null) return;
    item.picked = i;

    var buttons = root.querySelectorAll(".choice");
    var correct = item.correctIdx;
    buttons.forEach(function (btn, bi) {
      btn.disabled = true;
      if (bi === correct) btn.classList.add("correct");
      else if (bi === i) btn.classList.add("wrong");
    });

    var right = i === correct;
    if (right) score++;

    var box = root.querySelector("#explain");
    box.hidden = false;
    box.className = "explain show " + (right ? "right" : "miss");
    box.innerHTML =
      '<span class="verdict">' + (right ? "Correct" : "Not quite") + '</span>' +
      (right ? '' : '<strong>Answer: ' + KEYS[correct] + '.</strong> ') +
      esc(item.explain) +
      (item.ref ? '<span class="src">Reference: ' + esc(item.ref) + '</span>' : '');

    var next = root.querySelector("#next");
    next.hidden = false;
    if (idx === SERVE - 1) next.textContent = "See your results →";
    next.focus();
  }

  function advance() {
    idx++;
    if (idx >= SERVE) renderResults();
    else renderQuestion();
  }

  function renderResults() {
    var pct = Math.round((score / SERVE) * 100);
    var verdict, klass;
    if (pct >= 90) { verdict = "Checkride-sharp. You know this task cold — keep it warm with a re-shuffle now and then."; }
    else if (pct >= 70) { verdict = "Solid working knowledge. Review the misses below, then re-shuffle until you're clearing 90%+."; }
    else if (pct >= 50) { verdict = "You've got the foundation but there are gaps. Study the explanations below and run it again."; }
    else { verdict = "This task needs real study time. Read the explanations, hit the Aviation Instructor's Handbook, then come back."; }

    var review = session.map(function (item, n) {
      var got = item.picked === item.correctIdx;
      var yourText = item.picked === null ? "— (skipped)" : item.choices[item.picked].text;
      var correctText = item.choices[item.correctIdx].text;
      return '' +
        '<div class="review-item">' +
          '<p class="q"><span class="tag ' + (got ? 'ok">✓' : 'no">✗') + '</span>' +
            '<span>' + (n + 1) + '. ' + esc(item.q) + '</span></p>' +
          (got
            ? '<p class="ans good"><span class="lbl">Your answer (correct):</span> ' + esc(correctText) + '</p>'
            : '<p class="ans bad"><span class="lbl">You chose:</span> ' + esc(yourText) + '</p>' +
              '<p class="ans good"><span class="lbl">Correct:</span> ' + esc(correctText) + '</p>') +
          '<p class="ans"><span class="lbl">Why:</span> ' + esc(item.explain) + '</p>' +
        '</div>';
    }).join('');

    root.innerHTML = '' +
      '<div class="q-card result-card">' +
        '<div class="result-score">' + score + '<span class="of"> / ' + SERVE + '</span></div>' +
        '<p class="result-pct">' + pct + '% CORRECT · FOI TASK ' + esc(Q.task) + '</p>' +
        '<p class="result-verdict">' + verdict + '</p>' +
        '<div class="result-actions">' +
          '<button class="btn btn-primary" id="retake">Re-shuffle &amp; retake</button>' +
          '<a class="btn btn-ghost" href="/resources/">Try another task</a>' +
        '</div>' +
      '</div>' +
      '<div class="review">' +
        '<h2>Review every question</h2>' +
        review +
      '</div>';

    root.querySelector("#retake").addEventListener("click", function () {
      buildSession();
      renderQuestion();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  // Start button on the intro screen
  var startBtn = document.getElementById("quiz-start");
  if (startBtn) {
    startBtn.addEventListener("click", function () {
      var intro = document.getElementById("quiz-intro");
      if (intro) intro.hidden = true;
      buildSession();
      renderQuestion();
    });
  } else {
    // No intro screen — start immediately
    buildSession();
    renderQuestion();
  }
})();
