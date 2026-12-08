import type { Subject, TransferSubject } from "./types";

export function transferAsSubject(subject: TransferSubject): Subject {
  return { ...subject, hours: 0, midterm_max: 70, final_max: 30, competency_text: "", is_active: subject.enabled };
}

export function curriculumTables(curriculum?: string) {
  const transfer = curriculum === "2560";
  return {
    subjects: transfer ? "transfer_subjects" : "subjects",
    scores: transfer ? "transfer_subject_scores" : "subject_scores",
    configs: transfer ? "transfer_learning_outcome_configs" : "learning_outcome_configs",
    indicators: transfer ? "transfer_learning_outcome_indicators" : "learning_outcome_indicators",
    outcomeScores: transfer ? "transfer_learning_outcome_scores" : "learning_outcome_scores",
  };
}
