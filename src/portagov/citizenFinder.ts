/* Citizen service finder filtering, pure so it can be tested on its own.
   Search covers the need in plain words, the ministry, the documents
   required and the collection point. Filters narrow by ministry, fee
   band and visit type. No data is invented here: every field comes from
   the public catalogue. */

export interface FinderService {
  id: string;
  name: string;
  ministryId: string;
  blurb: string;
  about: string;
  requirements: string[];
  visitType: string;
}

export interface FinderFilters {
  query: string;
  ministryId: string;
  feeBand: string;
  visitType: string;
}

export const FEE_BANDS = [
  { value: "", label: "Any fee" },
  { value: "free", label: "Free" },
  { value: "low", label: "US$1 to US$10" },
  { value: "mid", label: "US$11 to US$50" },
  { value: "high", label: "Over US$50" },
] as const;

export function feeInBand(feeUsd: number, band: string): boolean {
  if (!band) return true;
  if (band === "free") return feeUsd === 0;
  if (band === "low") return feeUsd >= 1 && feeUsd <= 10;
  if (band === "mid") return feeUsd >= 11 && feeUsd <= 50;
  if (band === "high") return feeUsd > 50;
  return false;
}

export function finderActive(f: FinderFilters): boolean {
  return Boolean(f.query.trim() || f.ministryId || f.feeBand || f.visitType);
}

export function filterServices<T extends FinderService>(
  services: T[],
  filters: FinderFilters,
  ministryName: (id: string) => string,
  feeUsd: (id: string) => number,
  collectionPoint: (id: string) => string,
): T[] {
  const q = filters.query.trim().toLowerCase();
  return services.filter((s) => {
    if (filters.ministryId && s.ministryId !== filters.ministryId) return false;
    if (filters.visitType && s.visitType !== filters.visitType) return false;
    if (!feeInBand(feeUsd(s.id), filters.feeBand)) return false;
    if (!q) return true;
    const haystack = [
      s.name,
      s.blurb,
      s.about,
      ministryName(s.ministryId),
      s.requirements.join(" "),
      collectionPoint(s.id),
      s.visitType,
    ]
      .join(" ")
      .toLowerCase();
    return q.split(/\s+/).every((word) => haystack.includes(word));
  });
}
