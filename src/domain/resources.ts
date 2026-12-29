import { err, ok, type Result } from "./core/result";
import { isRecord } from "./core/validation";
import {
  educationLevels,
  outputLanguages,
  type EducationLevel,
  type OutputLanguage,
} from "./education";
import type { ProviderSummary } from "./providers";
import type { QuizInput } from "./quiz/input";
import { parseStoredQuiz, type Quiz } from "./quiz/output";
import type { WorkflowId } from "./workflow/definition";

/** Content type per resource kind; new tools add an entry here. */
export interface ResourceContent {
  quiz: Quiz;
}
export type ResourceKind = keyof ResourceContent;
export const resourceKinds: readonly ResourceKind[] = ["quiz"];

/** Where a resource came from, kept for provenance and privacy disclosure. */
export interface ResourceOrigin {
  workflowId: WorkflowId;
  workflowVersion: number;
  executionId: string;
  /** Which provider and model generated it, and whether it was cloud or local. */
  provider: ProviderSummary;
}

export interface ResourceMetadata {
  createdAt: string;
  updatedAt: string;
  language: OutputLanguage;
  subject: string;
  topic: string;
  educationLevel: EducationLevel;
  grade: number;
  tags: string[];
  origin: ResourceOrigin;
}

export interface Resource<K extends ResourceKind = ResourceKind> {
  id: string;
  kind: K;
  title: string;
  content: ResourceContent[K];
  metadata: ResourceMetadata;
}

/** Turns an accepted quiz into a resource ready to be saved. */
export function createQuizResource(args: {
  id: string;
  now: string;
  input: QuizInput;
  quiz: Quiz;
  origin: ResourceOrigin;
}): Resource<"quiz"> {
  const { id, now, input, quiz, origin } = args;
  return {
    id,
    kind: "quiz",
    title: quiz.title,
    content: quiz,
    metadata: {
      createdAt: now,
      updatedAt: now,
      language: input.outputLanguage,
      subject: input.subject,
      topic: input.topic,
      educationLevel: input.educationLevel,
      grade: input.grade,
      tags: [],
      origin,
    },
  };
}

/** A row of the resource list, without the content. */
export interface ResourceSummary {
  id: string;
  kind: ResourceKind;
  title: string;
  subject: string;
  language: OutputLanguage;
  createdAt: string;
  updatedAt: string;
}

/** Mirrors `ResourceSort` in `src-tauri/src/db/resources.rs`. */
export const resourceSorts = [
  "updated-desc",
  "updated-asc",
  "created-desc",
  "created-asc",
  "title-asc",
  "title-desc",
] as const;
export type ResourceSort = (typeof resourceSorts)[number];

/**
 * Other metadata (topic, grade, tags) can't be filtered: it is stored as JSON
 * only, and summaries don't carry it.
 */
export interface ResourceQuery {
  /** Found in the title or subject. Blank means no filter. */
  search?: string;
  kind?: ResourceKind;
  language?: OutputLanguage;
  /** Default: most recently updated first. */
  sort?: ResourceSort;
  limit: number;
  offset: number;
}

export interface ResourcePage {
  items: ResourceSummary[];
  /** Matches across all pages, not just this one. */
  total: number;
}

const workflowIds: readonly WorkflowId[] = ["quiz-generator"];

function str(raw: unknown): string | undefined {
  return typeof raw === "string" && raw.trim() !== "" ? raw : undefined;
}

function member<T extends string>(
  raw: unknown,
  options: readonly T[],
): T | undefined {
  return options.includes(raw as T) ? (raw as T) : undefined;
}

function parseOrigin(raw: unknown): ResourceOrigin | undefined {
  if (!isRecord(raw) || !isRecord(raw.provider)) return undefined;
  const workflowId = member(raw.workflowId, workflowIds);
  const executionId = str(raw.executionId);
  const { workflowVersion } = raw;
  const p = raw.provider;
  const providerId = str(p.providerId);
  const label = str(p.label);
  const kind = member(p.kind, ["cloud", "local"] as const);
  const model = str(p.model);
  if (
    !workflowId ||
    !executionId ||
    !Number.isInteger(workflowVersion) ||
    !providerId ||
    !label ||
    !kind ||
    !model
  ) {
    return undefined;
  }
  return {
    workflowId,
    workflowVersion: workflowVersion as number,
    executionId,
    provider: { providerId, label, kind, model },
  };
}

function parseMetadata(raw: unknown): ResourceMetadata | undefined {
  if (!isRecord(raw)) return undefined;
  const createdAt = str(raw.createdAt);
  const updatedAt = str(raw.updatedAt);
  const language = member(raw.language, outputLanguages);
  const subject = str(raw.subject);
  const topic = str(raw.topic);
  const educationLevel = member(raw.educationLevel, educationLevels);
  const { grade, tags } = raw;
  const origin = parseOrigin(raw.origin);
  if (
    !createdAt ||
    !updatedAt ||
    !language ||
    !subject ||
    !topic ||
    !educationLevel ||
    !Number.isInteger(grade) ||
    !Array.isArray(tags) ||
    !tags.every((tag) => typeof tag === "string") ||
    !origin
  ) {
    return undefined;
  }
  return {
    createdAt,
    updatedAt,
    language,
    subject,
    topic,
    educationLevel,
    grade: grade as number,
    tags: [...(tags as string[])],
    origin,
  };
}

/** Checks a resource read back from storage; unknown fields are dropped. */
export function parseResource(raw: unknown): Result<Resource, string> {
  if (!isRecord(raw)) return err("Resource is not an object.");
  const id = str(raw.id);
  const title = str(raw.title);
  if (!id || !title) return err("Resource has no id or title.");
  if (raw.kind !== "quiz") return err(`Unknown resource kind.`);
  const metadata = parseMetadata(raw.metadata);
  if (!metadata) return err(`Resource ${id} has invalid metadata.`);
  const content = parseStoredQuiz(raw.content);
  if (!content.ok) return err(`Resource ${id}: ${content.error}`);
  return ok({ id, kind: "quiz", title, content: content.value, metadata });
}

export function parseResourceSummary(
  raw: unknown,
): Result<ResourceSummary, string> {
  if (!isRecord(raw)) return err("Resource summary is not an object.");
  const id = str(raw.id);
  const kind = member(raw.kind, ["quiz"] as const);
  const title = str(raw.title);
  const subject = str(raw.subject);
  const language = member(raw.language, outputLanguages);
  const createdAt = str(raw.createdAt);
  const updatedAt = str(raw.updatedAt);
  if (
    !id ||
    !kind ||
    !title ||
    !subject ||
    !language ||
    !createdAt ||
    !updatedAt
  ) {
    return err("Resource summary is incomplete.");
  }
  return ok({ id, kind, title, subject, language, createdAt, updatedAt });
}
