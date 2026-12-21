# Quiz page

`quiz.html` is one page that runs every quiz. Each quiz is a JSON file in `quizzes/`.
Open one with its id: `quiz/quiz.html?id=html-01` loads `quizzes/html-01.json`.

Run the project with Live Server

## Adding a quiz

1. Make `quizzes/html-02.json`. The `id` inside must match the file name.
2. Put a "Take the quiz" link at the end of that lesson: `quiz/quiz.html?id=html-02`.

## Quiz file

```json
{
  "id": "html-01",
  "course": "HTML Fundamentals",
  "label": "Lesson 1 Quiz",
  "passMark": 80,
  "maxAttempts": 3,
  "exitUrl": "../courses/coursespage/htmlcourse.html",
  "nextUrl": "../courses/courseslesson/html-lessons/lesson2.html",
  "questions": [
    {
      "question": "Which element is used for a paragraph?",
      "options": ["`<p>`", "`<h1>`", "`<body>`", "`<title>`"],
      "answer": 0,
      "explanation": "The lesson uses `<p>` for paragraphs.",
      "image": { "src": "images/pic.png", "alt": "What the picture shows" }
    }
  ]
}
```

- `passMark` is a percent. `maxAttempts: 0` means unlimited.
- `answer` is the position of the right option, starting at 0.
- 2 to 6 options per question.
- `nextUrl` and `image` are optional. If you add an image, `alt` is required.
- Backticks make inline code.
- `exitUrl`, `nextUrl` and image paths must point to pages on this site. They are relative to `quiz.html`. Anything else is rejected and the quiz tells you which field is wrong. Keep images in `quiz/images/`.

## Results are not official

Attempts, scores and passed status are saved in the browser (localStorage) and the score is worked out in the browser. Nothing goes to the backend, and a student can edit or clear it. It's fine for practice and for picking up where you left off, but it can't be trusted for certificates, verified course completion or restricted assessments.

Before the quiz is used for any of those, the backend needs to:

- work out the score itself
- check the submitted answers
- enforce the attempt limit
- save results against the logged-in user
- confirm completion before giving a certificate

When that happens, the places to change are `loadQuiz()`, `saveProgress()` and `finishQuiz()` in `quiz.js`.

Keep the JSON format as it is so an admin screen can manage the same files later!