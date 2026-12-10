import type { BuildData, Offer, PartDto, Part, Problem } from '@pcbuilder/shared';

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
  checkCompat: (parts: BuildData['parts'], radPos: string | null) =>
    request<{ problems: Problem[]; notes: string[]; radiatorPosition: string | null }>('POST', '/api/compat/check', { parts, radPos }),
  /** Redraw a picture of the 3D model as a realistic photo. image is a JPEG data URL under 512 × 512. */
  aiRender: (image: string, description: string, aspect: number) => request<{ image: string }>('POST', '/api/render', { image, description, aspect }),
};
