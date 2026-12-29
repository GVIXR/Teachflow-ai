//! Quiz Generator checks, ported from the TypeScript domain so that Rust can
//! check what an agent or an MCP client sends before it is stored:
//!
//! - `validate_quiz_input` = `validateQuizInput` (`src/domain/quiz/input.ts`)
//! - `validate_quiz` = `parseQuizOutput` / `parseStoredQuiz`
//!   (`src/domain/quiz/output.ts`)
//!
//! Both must reach the same verdict, with the same error codes and messages,
//! on the shared fixtures in `tests/fixtures/quiz/` (Vitest runs the TS side
//! in `src/domain/quiz/fixtures.test.ts`). String lengths count UTF-16 code
//! units and trimming follows JavaScript's `String.prototype.trim`, as in TS.

use serde::Serialize;
use serde_json::{Map, Value, json};

/// Lists and limits from `input.ts` and `education.ts`. Pinned against
/// `tests/fixtures/quiz/limits.json` by tests on both sides.
pub const QUESTION_TYPES: [&str; 4] = ["multiple-choice", "true-false", "short-answer", "essay"];
pub const DIFFICULTIES: [&str; 4] = ["easy", "medium", "hard", "mixed"];
pub const EDUCATION_LEVELS: [&str; 4] = [
    "primary",
    "lower-secondary",
    "upper-secondary",
    "vocational",
];
pub const OUTPUT_LANGUAGES: [&str; 2] = ["en", "id"];
pub const SUBJECT_MAX_LENGTH: usize = 80;
pub const TOPIC_MAX_LENGTH: usize = 200;
pub const MIN_QUESTIONS: i64 = 1;
pub const MAX_QUESTIONS: i64 = 50;
pub const MAX_LEARNING_OBJECTIVES: usize = 5;
pub const LEARNING_OBJECTIVE_MAX_LENGTH: usize = 200;
/// From `output.ts`.
pub const MAX_TEXT_LENGTH: usize = 4000;
/// A quiz title becomes the resource title, so it must fit there.
pub const MAX_TITLE_LENGTH: usize = crate::db::resources::MAX_TITLE_LENGTH;
pub const MIN_OPTIONS: usize = 2;
pub const MAX_OPTIONS: usize = 6;

/// School grades each education level covers (`gradeRanges`).
pub fn grade_range(level: &str) -> (i64, i64) {
    match level {
        "primary" => (1, 6),
        "lower-secondary" => (7, 9),
        "upper-secondary" | "vocational" => (10, 12),
        _ => (1, 12),
    }
}

/// A validated Quiz Generator request (`QuizInput`).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuizInput {
    pub subject: String,
    pub topic: String,
    pub education_level: String,
    pub grade: i64,
    pub question_count: i64,
    pub question_types: Vec<String>,
    pub difficulty: String,
    pub output_language: String,
    pub learning_objectives: Vec<String>,
}

/// A field problem: the same `field`/`code`/`params` as TS's `FieldError`,
/// plus an English sentence for an agent to read.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct FieldError {
    pub field: String,
    pub code: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub params: Option<Map<String, Value>>,
    #[serde(skip)]
    pub message: String,
}

/// JavaScript's whitespace for `trim()`: Unicode White_Space without U+0085,
/// plus U+FEFF.
fn js_space(c: char) -> bool {
    (c.is_whitespace() && c != '\u{85}') || c == '\u{feff}'
}

fn js_trim(text: &str) -> &str {
    text.trim_matches(js_space)
}

/// `String.prototype.length`: UTF-16 code units.
fn js_length(text: &str) -> usize {
    text.encode_utf16().count()
}

/// `Number.isInteger` for a JSON value.
fn js_integer(value: &Value) -> Option<f64> {
    let number = value.as_f64()?;
    (number.is_finite() && number.fract() == 0.0).then_some(number)
}

/// `String(value)` for the values an agent can send.
fn js_string(value: Option<&Value>) -> String {
    match value {
        None => "undefined".into(),
        Some(Value::Null) => "null".into(),
        Some(Value::Bool(b)) => b.to_string(),
        Some(Value::Number(n)) => match js_integer(&Value::Number(n.clone())) {
            Some(i) if i.abs() < 1e21 => format!("{i:.0}"),
            _ => n.to_string(),
        },
        Some(Value::String(s)) => s.clone(),
        Some(Value::Array(items)) => items
            .iter()
            .map(|item| match item {
                Value::Null => String::new(),
                other => js_string(Some(other)),
            })
            .collect::<Vec<_>>()
            .join(","),
        Some(Value::Object(_)) => "[object Object]".into(),
    }
}

/// Mirrors `FieldReader` in `src/domain/core/validation.ts`.
#[derive(Default)]
struct FieldReader {
    errors: Vec<FieldError>,
}

fn absent(raw: Option<&Value>) -> bool {
    matches!(raw, None | Some(Value::Null))
}

fn empty_string(raw: Option<&Value>) -> bool {
    matches!(raw, Some(Value::String(s)) if s.is_empty())
}

impl FieldReader {
    fn fail<T>(
        &mut self,
        field: &str,
        code: &'static str,
        params: Option<Value>,
        message: String,
    ) -> Option<T> {
        self.errors.push(FieldError {
            field: field.into(),
            code,
            params: params.and_then(|p| p.as_object().cloned()),
            message: format!("{field}: {message}"),
        });
        None
    }

    fn text(&mut self, raw: Option<&Value>, field: &str, max: usize) -> Option<String> {
        let Some(text) = raw
            .and_then(Value::as_str)
            .filter(|s| !js_trim(s).is_empty())
        else {
            return self.fail(field, "required", None, "is required.".into());
        };
        let value = js_trim(text);
        if js_length(value) > max {
            return self.fail(
                field,
                "too_long",
                Some(json!({ "max": max })),
                format!("must be at most {max} characters."),
            );
        }
        Some(value.to_owned())
    }

    fn integer(&mut self, raw: Option<&Value>, field: &str, min: i64, max: i64) -> Option<i64> {
        if absent(raw) || empty_string(raw) {
            return self.fail(field, "required", None, "is required.".into());
        }
        let Some(number) = raw.and_then(js_integer) else {
            return self.fail(field, "not_integer", None, "must be a whole number.".into());
        };
        if number < min as f64 || number > max as f64 {
            return self.fail(
                field,
                "out_of_range",
                Some(json!({ "min": min, "max": max })),
                format!("must be from {min} to {max}."),
            );
        }
        Some(number as i64)
    }

    fn one_of(&mut self, raw: Option<&Value>, field: &str, options: &[&str]) -> Option<String> {
        if absent(raw) || empty_string(raw) {
            return self.fail(field, "required", None, "is required.".into());
        }
        match raw.and_then(Value::as_str) {
            Some(value) if options.contains(&value) => Some(value.to_owned()),
            _ => self.fail(
                field,
                "invalid_option",
                None,
                format!("must be one of: {}.", options.join(", ")),
            ),
        }
    }

    /// Non-empty list of distinct options.
    fn some_of(
        &mut self,
        raw: Option<&Value>,
        field: &str,
        options: &[&str],
    ) -> Option<Vec<String>> {
        let Some(items) = raw
            .and_then(Value::as_array)
            .filter(|items| !items.is_empty())
        else {
            return self.fail(
                field,
                "required",
                None,
                "must list at least one value.".into(),
            );
        };
        let mut values: Vec<String> = Vec::with_capacity(items.len());
        for item in items {
            match item.as_str() {
                Some(value) if options.contains(&value) => values.push(value.to_owned()),
                _ => {
                    return self.fail(
                        field,
                        "invalid_option",
                        None,
                        format!("may only contain: {}.", options.join(", ")),
                    );
                }
            }
        }
        let mut distinct = values.clone();
        distinct.sort();
        distinct.dedup();
        if distinct.len() != values.len() {
            return self.fail(field, "duplicate", None, "must not repeat a value.".into());
        }
        Some(values)
    }

    fn optional_text_list(
        &mut self,
        raw: Option<&Value>,
        field: &str,
        max_items: usize,
        max_length: usize,
    ) -> Option<Vec<String>> {
        if absent(raw) {
            return Some(Vec::new());
        }
        let Some(items) = raw
            .and_then(Value::as_array)
            .filter(|items| items.iter().all(Value::is_string))
        else {
            return self.fail(
                field,
                "invalid_format",
                None,
                "must be a list of texts.".into(),
            );
        };
        let items: Vec<String> = items
            .iter()
            .filter_map(Value::as_str)
            .map(js_trim)
            .filter(|item| !item.is_empty())
            .map(str::to_owned)
            .collect();
        if items.len() > max_items {
            return self.fail(
                field,
                "out_of_range",
                Some(json!({ "min": 0, "max": max_items })),
                format!("may have at most {max_items} items."),
            );
        }
        if let Some(index) = items.iter().position(|item| js_length(item) > max_length) {
            return self.fail(
                field,
                "too_long",
                Some(json!({ "max": max_length, "index": index })),
                format!(
                    "item {} must be at most {max_length} characters.",
                    index + 1
                ),
            );
        }
        Some(items)
    }
}

/// Checks a Quiz Generator request; same checks as `validateQuizInput`.
pub fn validate_quiz_input(raw: &Value) -> Result<QuizInput, Vec<FieldError>> {
    let empty = Map::new();
    let data = raw.as_object().unwrap_or(&empty);
    let mut r = FieldReader::default();

    let subject = r.text(data.get("subject"), "subject", SUBJECT_MAX_LENGTH);
    let topic = r.text(data.get("topic"), "topic", TOPIC_MAX_LENGTH);
    let education_level = r.one_of(
        data.get("educationLevel"),
        "educationLevel",
        &EDUCATION_LEVELS,
    );
    let (min, max) = education_level
        .as_deref()
        .map(grade_range)
        .unwrap_or((1, 12));
    let grade = r.integer(data.get("grade"), "grade", min, max);
    let question_count = r.integer(
        data.get("questionCount"),
        "questionCount",
        MIN_QUESTIONS,
        MAX_QUESTIONS,
    );
    let question_types = r.some_of(data.get("questionTypes"), "questionTypes", &QUESTION_TYPES);
    let difficulty = r.one_of(data.get("difficulty"), "difficulty", &DIFFICULTIES);
    let output_language = r.one_of(
        data.get("outputLanguage"),
        "outputLanguage",
        &OUTPUT_LANGUAGES,
    );
    let learning_objectives = r.optional_text_list(
        data.get("learningObjectives"),
        "learningObjectives",
        MAX_LEARNING_OBJECTIVES,
        LEARNING_OBJECTIVE_MAX_LENGTH,
    );

    let (
        Some(subject),
        Some(topic),
        Some(education_level),
        Some(grade),
        Some(question_count),
        Some(question_types),
        Some(difficulty),
        Some(output_language),
        Some(learning_objectives),
    ) = (
        subject,
        topic,
        education_level,
        grade,
        question_count,
        question_types,
        difficulty,
        output_language,
        learning_objectives,
    )
    else {
        // Every missing value recorded an error.
        return Err(r.errors);
    };
    Ok(QuizInput {
        subject,
        topic,
        education_level,
        grade,
        question_count,
        question_types,
        difficulty,
        output_language,
        learning_objectives,
    })
}

/// Field errors as English sentences, one per line.
pub fn describe(errors: &[FieldError]) -> String {
    errors
        .iter()
        .map(|e| e.message.as_str())
        .collect::<Vec<_>>()
        .join("\n")
}

/// `text()` in output.ts: trimmed, non-empty, at most 4000 UTF-16 units.
fn output_text(raw: Option<&Value>) -> Option<String> {
    let value = js_trim(raw?.as_str()?);
    (!value.is_empty() && js_length(value) <= MAX_TEXT_LENGTH).then(|| value.to_owned())
}

/// `optionalText()`: `Ok(None)` when absent, `Err(())` when present but invalid.
fn optional_output_text(raw: Option<&Value>) -> Result<Option<String>, ()> {
    if absent(raw) || empty_string(raw) {
        return Ok(None);
    }
    output_text(raw).map(Some).ok_or(())
}

fn parse_question(raw: &Value, allowed: &[&str]) -> Result<Value, String> {
    let Some(raw) = raw.as_object() else {
        return Err("not an object".into());
    };
    let kind = raw.get("type").and_then(Value::as_str);
    let Some(kind) = kind.filter(|k| allowed.contains(k)) else {
        return Err(format!(
            "type \"{}\" not requested",
            js_string(raw.get("type"))
        ));
    };
    let Some(prompt) = output_text(raw.get("prompt")) else {
        return Err("missing prompt".into());
    };

    let mut question = Map::new();
    question.insert("type".into(), json!(kind));
    question.insert("prompt".into(), json!(prompt));
    match kind {
        "multiple-choice" => {
            let options: Vec<Option<String>> = raw
                .get("options")
                .and_then(Value::as_array)
                .map(|items| items.iter().map(|item| output_text(Some(item))).collect())
                .unwrap_or_default();
            if options.len() < MIN_OPTIONS || options.len() > MAX_OPTIONS {
                return Err(format!("needs {MIN_OPTIONS}–{MAX_OPTIONS} options"));
            }
            let Some(options) = options.into_iter().collect::<Option<Vec<String>>>() else {
                return Err("empty option".into());
            };
            let mut lowered: Vec<String> = options.iter().map(|o| o.to_lowercase()).collect();
            lowered.sort();
            lowered.dedup();
            if lowered.len() != options.len() {
                return Err("duplicate options".into());
            }
            let correct = raw
                .get("correctOption")
                .and_then(js_integer)
                .filter(|c| *c >= 0.0 && *c < options.len() as f64);
            let Some(correct) = correct else {
                return Err("correctOption out of range".into());
            };
            let explanation =
                optional_output_text(raw.get("explanation")).map_err(|()| "invalid explanation")?;
            question.insert("options".into(), json!(options));
            question.insert("correctOption".into(), json!(correct as i64));
            if let Some(explanation) = explanation {
                question.insert("explanation".into(), json!(explanation));
            }
        }
        "true-false" => {
            let Some(answer) = raw.get("answer").and_then(Value::as_bool) else {
                return Err("answer must be boolean".into());
            };
            let explanation =
                optional_output_text(raw.get("explanation")).map_err(|()| "invalid explanation")?;
            question.insert("answer".into(), json!(answer));
            if let Some(explanation) = explanation {
                question.insert("explanation".into(), json!(explanation));
            }
        }
        "short-answer" => {
            let Some(sample) = output_text(raw.get("sampleAnswer")) else {
                return Err("missing sampleAnswer".into());
            };
            question.insert("sampleAnswer".into(), json!(sample));
        }
        _ => {
            let guidance =
                optional_output_text(raw.get("guidance")).map_err(|()| "invalid guidance")?;
            if let Some(guidance) = guidance {
                question.insert("guidance".into(), json!(guidance));
            }
        }
    }
    Ok(Value::Object(question))
}

/// Checks a quiz and returns it cleaned (trimmed, unknown fields and empty
/// optional texts dropped). With `input` (a generated quiz), the questions
/// must match the requested count and types (`parseQuizOutput`); without it
/// (a stored or edited quiz), any count and type is allowed
/// (`parseStoredQuiz`).
pub fn validate_quiz(raw: &Value, input: Option<&QuizInput>) -> Result<Value, String> {
    let Some(raw) = raw.as_object() else {
        return Err("Quiz output is not an object.".into());
    };
    let Some(title) = output_text(raw.get("title")) else {
        return Err("Quiz output has no title.".into());
    };
    if js_length(&title) > MAX_TITLE_LENGTH {
        return Err(format!(
            "Quiz title is longer than {MAX_TITLE_LENGTH} characters."
        ));
    }
    let Some(items) = raw.get("questions").and_then(Value::as_array) else {
        return Err("Quiz output has no questions list.".into());
    };
    let allowed: Vec<&str> = match input {
        Some(input) => input.question_types.iter().map(String::as_str).collect(),
        None => QUESTION_TYPES.to_vec(),
    };
    if let Some(input) = input
        && items.len() as i64 != input.question_count
    {
        return Err(format!(
            "Expected {} questions, got {}.",
            input.question_count,
            items.len()
        ));
    }
    let mut questions = Vec::with_capacity(items.len());
    for (index, item) in items.iter().enumerate() {
        let question = parse_question(item, &allowed)
            .map_err(|problem| format!("Question {}: {problem}.", index + 1))?;
        questions.push(question);
    }
    Ok(json!({ "title": title, "questions": questions }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    fn fixtures_dir() -> std::path::PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/quiz")
    }

    #[test]
    fn lists_and_limits_match_the_typescript_domain() {
        let text = std::fs::read_to_string(fixtures_dir().join("limits.json")).unwrap();
        let limits: Value = serde_json::from_str(&text).unwrap();
        assert_eq!(limits["questionTypes"], json!(QUESTION_TYPES));
        assert_eq!(limits["difficulties"], json!(DIFFICULTIES));
        assert_eq!(limits["educationLevels"], json!(EDUCATION_LEVELS));
        assert_eq!(limits["outputLanguages"], json!(OUTPUT_LANGUAGES));
        for level in EDUCATION_LEVELS {
            let (min, max) = grade_range(level);
            assert_eq!(
                limits["gradeRanges"][level],
                json!({ "min": min, "max": max })
            );
        }
        let q = &limits["quizLimits"];
        assert_eq!(q["subjectMaxLength"], SUBJECT_MAX_LENGTH);
        assert_eq!(q["topicMaxLength"], TOPIC_MAX_LENGTH);
        assert_eq!(q["minQuestions"], MIN_QUESTIONS);
        assert_eq!(q["maxQuestions"], MAX_QUESTIONS);
        assert_eq!(q["maxLearningObjectives"], MAX_LEARNING_OBJECTIVES);
        assert_eq!(
            q["learningObjectiveMaxLength"],
            LEARNING_OBJECTIVE_MAX_LENGTH
        );
        let o = &limits["output"];
        assert_eq!(o["maxTextLength"], MAX_TEXT_LENGTH);
        assert_eq!(o["maxTitleLength"], MAX_TITLE_LENGTH);
        assert_eq!(o["minOptions"], MIN_OPTIONS);
        assert_eq!(o["maxOptions"], MAX_OPTIONS);
    }

    /// Every fixture: same verdict, errors and cleaned value as the TS side
    /// (`src/domain/quiz/fixtures.test.ts`).
    #[test]
    fn shared_fixtures_reach_the_expected_verdict() {
        let mut count = 0;
        let mut entries: Vec<_> = std::fs::read_dir(fixtures_dir())
            .unwrap()
            .filter_map(Result::ok)
            .map(|e| e.path())
            .filter(|p| {
                let name = p.file_name().unwrap().to_string_lossy();
                (name.starts_with("valid-") || name.starts_with("invalid-"))
                    && name.ends_with(".json")
            })
            .collect();
        entries.sort();
        for path in entries {
            let name = path.file_name().unwrap().to_string_lossy().into_owned();
            let fixture: Value =
                serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
            let expected = &fixture["expected"];
            let valid = expected["valid"].as_bool().unwrap();
            assert_eq!(
                valid,
                name.starts_with("valid-"),
                "{name}: file name and verdict"
            );
            match fixture["check"].as_str().unwrap() {
                "input" => match validate_quiz_input(&fixture["input"]) {
                    Ok(input) => {
                        assert!(valid, "{name}: accepted");
                        assert_eq!(
                            serde_json::to_value(input).unwrap(),
                            expected["value"],
                            "{name}"
                        );
                    }
                    Err(errors) => {
                        assert!(!valid, "{name}: rejected with {errors:?}");
                        assert_eq!(
                            serde_json::to_value(&errors).unwrap(),
                            expected["errors"],
                            "{name}"
                        );
                        assert!(errors.iter().all(|e| e.message.starts_with(&e.field)));
                    }
                },
                check @ ("output" | "stored") => {
                    let input = (check == "output").then(|| {
                        validate_quiz_input(&fixture["input"])
                            .unwrap_or_else(|e| panic!("{name}: fixture input invalid: {e:?}"))
                    });
                    match validate_quiz(&fixture["quiz"], input.as_ref()) {
                        Ok(quiz) => {
                            assert!(valid, "{name}: accepted");
                            assert_eq!(quiz, expected["value"], "{name}");
                        }
                        Err(error) => {
                            assert!(!valid, "{name}: rejected with {error}");
                            assert_eq!(error, expected["error"].as_str().unwrap(), "{name}");
                        }
                    }
                }
                other => panic!("{name}: unknown check {other}"),
            }
            count += 1;
        }
        assert!(count >= 20, "only {count} fixtures found");
    }

    #[test]
    fn trims_like_javascript() {
        assert_eq!(js_trim("\u{feff} a \u{3000}"), "a");
        assert_eq!(js_trim("\u{85}a"), "\u{85}a");
        assert_eq!(js_length("😀"), 2);
    }

    #[test]
    fn describes_errors_in_english() {
        let errors = validate_quiz_input(&json!({})).unwrap_err();
        let text = describe(&errors);
        assert!(text.contains("subject: is required."));
        assert!(text.contains("educationLevel: is required."));
    }

    #[test]
    fn js_string_matches_javascript() {
        assert_eq!(js_string(None), "undefined");
        assert_eq!(js_string(Some(&json!(null))), "null");
        assert_eq!(js_string(Some(&json!(5))), "5");
        assert_eq!(js_string(Some(&json!(5.0))), "5");
        assert_eq!(js_string(Some(&json!(1.5))), "1.5");
        assert_eq!(js_string(Some(&json!(["a", null, 1]))), "a,,1");
        assert_eq!(js_string(Some(&json!({"a": 1}))), "[object Object]");
    }
}
