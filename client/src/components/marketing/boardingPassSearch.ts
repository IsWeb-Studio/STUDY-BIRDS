import type { StudyField } from "../../types";

export type BoardingPassSelection = {
  /** Free text the visitor typed into the subject field. */
  subject: string;
  /** Country `_id`, empty when no destination has been picked yet. */
  countryId: string;
  /** Maximum tuition in USD, empty for "any tuition". */
  tuitionMax: string;
};

/**
 * ProgramsPage reads `fieldOfStudy` by exact study-field name and falls back to a
 * free-text `keyword`, so an exact match becomes a filter and anything else stays a search.
 */
export const findStudyFieldByName = (studyFields: StudyField[], subject: string) => {
  const normalized = subject.trim().toLocaleLowerCase();

  if (!normalized) {
    return undefined;
  }

  return studyFields.find((studyField) => studyField.name.trim().toLocaleLowerCase() === normalized);
};

export const buildProgramsSearchUrl = (
  selection: BoardingPassSelection,
  studyFields: StudyField[] = []
) => {
  const params = new URLSearchParams();
  const subject = selection.subject.trim();
  const matchedField = findStudyFieldByName(studyFields, subject);

  if (matchedField) {
    params.set("fieldOfStudy", matchedField.name);
  } else if (subject) {
    params.set("keyword", subject);
  }

  if (selection.countryId) {
    params.set("country", selection.countryId);
  }

  if (selection.tuitionMax) {
    params.set("tuitionMax", selection.tuitionMax);
  }

  const query = params.toString();
  return query ? `/programs?${query}` : "/programs";
};

/** Suggestion list stays short: the API returns well over a thousand fields. */
export const MAX_SUBJECT_SUGGESTIONS = 40;

export const filterStudyFieldSuggestions = (studyFields: StudyField[], subject: string) => {
  const normalized = subject.trim().toLocaleLowerCase();
  const matches = normalized
    ? studyFields.filter((studyField) => studyField.name.toLocaleLowerCase().includes(normalized))
    : studyFields;

  return matches.slice(0, MAX_SUBJECT_SUGGESTIONS);
};

export const TUITION_STEPS = [2000, 3000, 5000, 8000, 12000] as const;
