export const stages = ["applied", "screening", "shortlisted", "interviewing", "selected", "rejected"] as const;
export type Stage = typeof stages[number];
export const employmentTypes = ["full_time", "part_time", "contract", "internship"] as const;
export type EmploymentType = typeof employmentTypes[number];
export type OpeningStatus = "open" | "closed";
export type StageCounts = Record<Stage, number>;

export const stageLabel: Record<Stage, string> = {
  applied: "Applied", screening: "Screening", shortlisted: "Shortlisted",
  interviewing: "Interviewing", selected: "Selected", rejected: "Rejected",
};

export const employmentLabel: Record<EmploymentType, string> = {
  full_time: "Full-time", part_time: "Part-time", contract: "Contract", internship: "Internship",
};

export interface OpeningFields {
  title: string;
  department: string;
  description: string;
  employment_type: EmploymentType;
}

export interface Opening extends OpeningFields {
  id: number;
  employer_id: number;
  status: OpeningStatus;
  created_at: string;
  updated_at: string;
}

export type OpeningDetail = Opening & { stage_counts: StageCounts };

export interface CandidateFields {
  full_name: string;
  email: string;
  phone: string | null;
  experience: string | null;
  skills: string | null;
  source: string | null;
  recruitment_notes: string | null;
}

export interface Candidate extends CandidateFields {
  id: number;
  employer_id: number;
  job_opening_id: number;
  job_title: string;
  stage: Stage;
  created_by_id: number;
  created_at: string;
  updated_at: string;
}

export type CandidateDetail = Candidate & { allowed_stages: Stage[] };

export interface StageEvent {
  id: number;
  candidate_id: number;
  previous_stage: Stage | null;
  new_stage: Stage;
  changed_by_id: number;
  note: string | null;
  created_at: string;
}

export type CandidateActivity = StageEvent & { candidate_name: string };
export interface CandidateFilters {
  limit?: number;
  offset?: number;
  job_opening_id?: number;
  employer_id?: number;
  stage?: Stage;
  q?: string;
}
