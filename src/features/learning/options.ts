export const grades = ["6", "7", "8", "9", "10"] as const;
export const boards = ["CBSE", "ICSE", "Karnataka State Board", "Other"] as const;
export const debate = "Debate & Communication Skills";
export const subjects = ["Maths", "Science", "SST", debate] as const;

export const expertise = {
  foundation_support: "Needs help with the foundations",
  developing: "Understands some concepts",
  grade_level: "Comfortable at class level",
  strong: "Strong in this subject",
};
export const challenge = {
  foundation: "Build strong foundations",
  balanced: "Stay confident at school level",
  stretch: "Take on more challenging problems",
};
export const goals = [
  "Strengthen fundamentals",
  "Improve school performance",
  "Prepare for tests and exams",
  "Build problem-solving confidence",
  "Revise the current syllabus",
  "Get help with difficult concepts",
  "Develop advanced subject understanding",
] as const;

export type Preference = {
  subject: string;
  current_expertise: string;
  desired_challenge: string;
};

export type LearningInput = {
  student_name: string;
  grade: string;
  board: string;
  subjects: Preference[];
  learning_goals: string[];
  learning_context: string;
};

export type Step = 1 | 2 | 3;

export function includesOption(options: readonly string[], value: unknown) {
  return typeof value === "string" && options.includes(value);
}

export function validateStep(input: LearningInput, step: Step) {
  if (step === 1) {
    const length = typeof input.student_name === "string" ? [...input.student_name.trim()].length : 0;
    if (length < 2 || length > 80) return "Enter a student name between 2 and 80 characters.";
    if (!includesOption(grades, input.grade)) return "Select the student’s class.";
    if (!includesOption(boards, input.board)) return "Select the student’s school board.";
  }
  if (step === 2) {
    if (!Array.isArray(input.subjects) || input.subjects.length === 0) return "Select at least one subject.";
    if (new Set(input.subjects.map((item) => item?.subject)).size !== input.subjects.length
      || input.subjects.some((item) => !item || !includesOption(subjects, item.subject))) {
      return "Select supported subjects.";
    }
    if (input.subjects.some((item) => !includesOption(Object.keys(expertise), item.current_expertise)
      || !includesOption(Object.keys(challenge), item.desired_challenge))) {
      return "Select current confidence and desired challenge for each subject.";
    }
  }
  if (step === 3) {
    if (!Array.isArray(input.learning_goals) || !input.learning_goals.length
      || input.learning_goals.length > goals.length
      || input.learning_goals.some((goal) => !includesOption(goals, goal))) {
      return "Select at least one learning goal.";
    }
    if (typeof input.learning_context !== "string" || [...input.learning_context].length > 1000) {
      return "Keep additional context to 1,000 characters or fewer.";
    }
  }
  return null;
}
