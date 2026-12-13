import type { BuildData, CaseFacts, Offer, PartDto, Part, Problem } from '@pcbuilder/shared';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const issue = data?.issues?.[0];
    throw new ApiError(res.status, issue ? issue.message : (data?.error ?? `Request failed (${res.status})`));
  }
  return data as T;
}

export interface User { id: number; email: string }
export interface SavedBuild { slug: string; name: string; data: BuildData; createdAt: string; updatedAt: string; owned: boolean }
export interface RetailerInfo { slug: string; name: string; website: string | null; enabled: boolean; hasFeed: boolean; lastSuccessfulIngest: string | null; offerCount: number }

export interface AiLeft { fast: number; best: number }
export interface AiStatus { ready: boolean; problem: string | null; left: AiLeft; resetsAt: string }
export interface AiPhoto { image: string; quality: 'fast' | 'best'; downgraded?: boolean; cached?: boolean; left: AiLeft; resetsAt: string }

export interface Photo { mime: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }
export interface CaseAnalysis {
  identified: { brand: string | null; model: string | null; confidence: 'exact' | 'likely' | 'unsure' };
  summary: string;
  facts: CaseFacts;
  estimated: string[];
  sources: { title: string; url: string }[];
}
export interface MyCase extends Part { reviewNote: string | null; submittedAt: string }

export const api = {
  parts: (category: string) => request<{ items: PartDto[]; total: number }>('GET', `/api/parts?category=${category}&limit=500`),
  part: (slug: string) => request<{ part: Part; offers: Offer[] }>('GET', `/api/parts/${slug}`),
  retailers: () => request<{ retailers: RetailerInfo[] }>('GET', '/api/retailers'),
  me: () => request<{ user: User | null }>('GET', '/api/auth/me'),
  register: (email: string, password: string) => request<User>('POST', '/api/auth/register', { email, password }),
  login: (email: string, password: string) => request<User>('POST', '/api/auth/login', { email, password }),
  logout: () => request<{ ok: true }>('POST', '/api/auth/logout'),
  saveBuild: (name: string, data: BuildData) => request<SavedBuild>('POST', '/api/builds', { name, data }),
  updateBuild: (slug: string, name: string, data: BuildData) => request<SavedBuild>('PUT', `/api/builds/${slug}`, { name, data }),
  getBuild: (slug: string) => request<SavedBuild>('GET', `/api/builds/${slug}`),
  myBuilds: () => request<{ builds: SavedBuild[] }>('GET', '/api/me/builds'),
  deleteBuild: (slug: string) => request<{ ok: true }>('DELETE', `/api/builds/${slug}`),
  caseAi: () => request<{ available: boolean }>('GET', '/api/cases/ai'),
  analyseCase: (photos: Photo[], hint?: string, heightMm?: number) => request<CaseAnalysis>('POST', '/api/cases/analyse', { photos, hint, heightMm }),
  addCase: (facts: CaseFacts, photos: Photo[], ai: Omit<CaseAnalysis, 'facts'> | null) => request<PartDto>('POST', '/api/cases', { facts, photos, ai }),
  myCases: () => request<{ cases: MyCase[] }>('GET', '/api/me/cases'),
  checkCompat: (parts: BuildData['parts'], radPos: string | null) =>
    request<{ problems: Problem[]; notes: string[]; radiatorPosition: string | null }>('POST', '/api/compat/check', { parts, radPos }),
  /** Redraw a picture of the 3D model as a realistic photo. image is a JPEG data URL under 512 × 512. */
  aiRenderStatus: () => request<AiStatus>('GET', '/api/render/status'),
  aiRender: (image: string, description: string, aspect: number, quality: 'fast' | 'best' = 'fast', seed?: number, look?: 'studio-light' | 'studio-dark' | 'view') =>
    request<AiPhoto>('POST', '/api/render', { image, description, aspect, quality, seed, look }),
};
