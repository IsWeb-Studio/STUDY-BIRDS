import { describe, expect, it } from "vitest";
import {
  buildProgramsSearchUrl,
  filterStudyFieldSuggestions,
  MAX_SUBJECT_SUGGESTIONS,
} from "./boardingPassSearch";
import type { StudyField } from "../../types";

const studyFields = [
  { _id: "1", name: "Pharmacy" },
  { _id: "2", name: "Computer Engineering" },
  { _id: "3", name: "Civil Engineering" },
] as StudyField[];

describe("buildProgramsSearchUrl", () => {
  it("sends an exact study field as fieldOfStudy", () => {
    const url = buildProgramsSearchUrl(
      { subject: "Pharmacy", countryId: "", tuitionMax: "" },
      studyFields
    );

    expect(url).toBe("/programs?fieldOfStudy=Pharmacy");
  });

  it("matches a study field regardless of casing and spacing", () => {
    const url = buildProgramsSearchUrl(
      { subject: "  computer engineering ", countryId: "", tuitionMax: "" },
      studyFields
    );

    expect(url).toBe("/programs?fieldOfStudy=Computer+Engineering");
  });

  it("falls back to keyword when the subject is not a known field", () => {
    const url = buildProgramsSearchUrl(
      { subject: "robotics", countryId: "", tuitionMax: "" },
      studyFields
    );

    expect(url).toBe("/programs?keyword=robotics");
  });

  it("still searches by keyword when the study field list failed to load", () => {
    const url = buildProgramsSearchUrl({ subject: "Pharmacy", countryId: "", tuitionMax: "" }, []);

    expect(url).toBe("/programs?keyword=Pharmacy");
  });

  it("combines subject, country and tuition", () => {
    const url = buildProgramsSearchUrl(
      { subject: "Pharmacy", countryId: "country-7", tuitionMax: "3000" },
      studyFields
    );

    expect(url).toBe("/programs?fieldOfStudy=Pharmacy&country=country-7&tuitionMax=3000");
  });

  it("sends only the country when nothing else is chosen", () => {
    const url = buildProgramsSearchUrl(
      { subject: "   ", countryId: "country-7", tuitionMax: "" },
      studyFields
    );

    expect(url).toBe("/programs?country=country-7");
  });

  it("returns the bare programs route for an empty pass", () => {
    const url = buildProgramsSearchUrl({ subject: "", countryId: "", tuitionMax: "" }, studyFields);

    expect(url).toBe("/programs");
  });
});

describe("filterStudyFieldSuggestions", () => {
  it("filters by substring", () => {
    const matches = filterStudyFieldSuggestions(studyFields, "engineering");

    expect(matches.map((field) => field.name)).toEqual(["Computer Engineering", "Civil Engineering"]);
  });

  it("caps the list the API can return in the thousands", () => {
    const many = Array.from({ length: 1700 }, (_, index) => ({
      _id: String(index),
      name: `Field ${index}`,
    })) as StudyField[];

    expect(filterStudyFieldSuggestions(many, "").length).toBe(MAX_SUBJECT_SUGGESTIONS);
    expect(filterStudyFieldSuggestions(many, "Field").length).toBe(MAX_SUBJECT_SUGGESTIONS);
  });
});
