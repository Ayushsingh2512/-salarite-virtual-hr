"use client";

import { allPages, api } from "./api";
import { useScopedQuery } from "./queries";
import type { CandidateFilters, OpeningStatus } from "./recruitment";

export function useOpenings(limit: number, offset: number) {
  return useScopedQuery(["openings", "list", limit, offset], (signal) => api.openings({ limit, offset }, signal), { poll: true, keep: true });
}

export function useOpeningOptions(status?: OpeningStatus, enabled = true) {
  return useScopedQuery(["openings", "options", status], (signal) =>
    allPages((offset) => api.openings({ limit: 100, offset, status }, signal)), { poll: true, enabled });
}

export function useOpening(id: number) {
  return useScopedQuery(["openings", "detail", id], (signal) => api.opening(id, signal), { poll: true });
}

export function useCandidates(filters: CandidateFilters) {
  return useScopedQuery(["candidates", "list", filters], (signal) => api.candidates(filters, signal), { poll: true, keep: true });
}

export function useCandidateOptions(employerId: number | null) {
  return useScopedQuery(["candidates", "booking-options", employerId], async (signal) => {
    if (employerId === null) return [];
    const lists = await Promise.all((["shortlisted", "interviewing"] as const).map((stage) =>
      allPages((offset) => api.candidates({ employer_id: employerId, stage, limit: 100, offset }, signal))));
    return lists.flat();
  }, { enabled: employerId !== null });
}

export function useCandidate(id: number) {
  return useScopedQuery(["candidates", "detail", id], (signal) => api.candidate(id, signal), { poll: true });
}

export function useCandidateHistory(id: number, offset: number) {
  return useScopedQuery(["candidates", "history", id, offset], (signal) => api.candidateHistory(id, offset, signal), { poll: true, keep: true });
}

export function useCandidateInterviews(id: number, offset: number) {
  return useScopedQuery(["interviews", "candidate", id, offset], (signal) => api.candidateInterviews(id, offset, signal), { poll: true, keep: true });
}
