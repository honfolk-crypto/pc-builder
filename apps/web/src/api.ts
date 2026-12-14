import type { BuildData, CaseFacts, Category, Offer, PartDto, Part, PgridHistoryRow, PgridTrend, PriceTrend, Problem } from '@pcbuilder/shared';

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

/** emailVerified is false until the person follows the link emailed at sign-up (only asked for when the site can send email). */
export interface User { id: number; email: string; username: string | null; emailVerified?: boolean }
export interface SignUpResult extends User { verificationSent: boolean }
export interface SignUp { username: string; email: string; password: string; confirmPassword: string; acceptTerms: boolean; acceptConduct: boolean }
/** How a build is shared in the gallery. priceCents is the parts total the server worked out (AUD cents). */
export interface BuildShare { public: boolean; author: string | null; description: string | null; publishedAt: string | null; priceCents: number | null; views: number; likes: number; liked: boolean; hasPhoto: boolean }
export interface SavedBuild { slug: string; name: string; data: BuildData; createdAt: string; updatedAt: string; owned: boolean; share: BuildShare }
export interface GalleryPart { slug: string; name: string; image: string | null }
export interface GalleryItem { slug: string; name: string; updatedAt: string; owned: boolean; share: BuildShare; partCount: number; highlights: { case: GalleryPart | null; cpu: GalleryPart | null; gpu: GalleryPart | null } }
export type GallerySort = 'popular' | 'new' | 'price-low' | 'price-high';
export interface GalleryFilter { sort: GallerySort; q?: string; min?: number; max?: number; offset?: number }
export interface ShareInput { public: boolean; author?: string; description?: string; photo?: string | null }
/** The address of a build's cover picture; the version busts the browser cache after a new picture is chosen. */
export const buildPhotoUrl = (slug: string, version = '') => `/api/builds/${slug}/photo${version ? `?v=${encodeURIComponent(version)}` : ''}`;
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
export interface Review { id: number; rating: number; body: string; author: string | null; createdAt: string; updatedAt: string; mine: boolean }
export interface Reviews { average: number | null; count: number; counts: number[]; items: Review[] }
export interface ReviewInput { rating: number; body?: string; author?: string }

export interface MyCase extends Part { reviewNote: string | null; submittedAt: string }

/** One Pgrid product on the Price history page, with the parts on this site that take their price from it. */
export interface PriceHistoryItem extends Omit<PgridHistoryRow, 'parts'> {
  pgridUrl: string;
  trend: PgridTrend;
  parts: { slug: string; name: string; brand: string; category: Category; image: string | null }[];
}

export const api = {
  priceHistoryAll: () => request<{ checked: string | null; items: PriceHistoryItem[] }>('GET', '/api/price-history'),
  parts: (category: string) => request<{ items: PartDto[]; total: number }>('GET', `/api/parts?category=${category}&limit=500`),
  part: (slug: string) => request<{ part: Part; offers: Offer[] }>('GET', `/api/parts/${slug}`),
  priceHistory: (slug: string, days: number) => request<{ trend: PriceTrend }>('GET', `/api/parts/${slug}/history?days=${days}`),
  reviews: (slug: string) => request<Reviews>('GET', `/api/parts/${slug}/reviews`),
  writeReview: (slug: string, r: ReviewInput) => request<Reviews>('PUT', `/api/parts/${slug}/review`, r),
  deleteReview: (slug: string) => request<Reviews>('DELETE', `/api/parts/${slug}/review`),
  retailers: () => request<{ retailers: RetailerInfo[] }>('GET', '/api/retailers'),
  me: () => request<{ user: User | null; emailEnabled?: boolean }>('GET', '/api/auth/me'),
  authConfig: () => request<{ emailEnabled: boolean }>('GET', '/api/auth/config'),
  register: (form: SignUp) => request<SignUpResult>('POST', '/api/auth/register', form),
  verifyEmail: (token: string) => request<User>('POST', '/api/auth/verify-email', { token }),
  resendVerification: () => request<{ ok: true; alreadyVerified?: boolean }>('POST', '/api/auth/resend-verification', {}),
  forgotPassword: (email: string) => request<{ ok: true }>('POST', '/api/auth/forgot-password', { email }),
  resetPassword: (token: string, password: string, confirmPassword: string) => request<User>('POST', '/api/auth/reset-password', { token, password, confirmPassword }),
  login: (email: string, password: string) => request<User>('POST', '/api/auth/login', { email, password }),
  updateAccount: (username: string) => request<User>('PATCH', '/api/auth/account', { username }),
  changePassword: (currentPassword: string, password: string, confirmPassword: string) => request<{ ok: true }>('POST', '/api/auth/change-password', { currentPassword, password, confirmPassword }),
  changeEmail: (email: string, currentPassword: string) => request<User & { verificationSent: boolean }>('POST', '/api/auth/change-email', { email, currentPassword }),
  logout: () => request<{ ok: true }>('POST', '/api/auth/logout'),
  saveBuild: (name: string, data: BuildData) => request<SavedBuild>('POST', '/api/builds', { name, data }),
  updateBuild: (slug: string, name: string, data: BuildData) => request<SavedBuild>('PUT', `/api/builds/${slug}`, { name, data }),
  getBuild: (slug: string) => request<SavedBuild>('GET', `/api/builds/${slug}`),
  myBuilds: () => request<{ builds: SavedBuild[] }>('GET', '/api/me/builds'),
  shareBuild: (slug: string, share: ShareInput) => request<SavedBuild>('PUT', `/api/builds/${slug}/share`, share),
  likeBuild: (slug: string, like: boolean) => request<{ liked: boolean; likes: number }>(like ? 'POST' : 'DELETE', `/api/builds/${slug}/like`),
  gallery: (f: GalleryFilter) => {
    const qs = new URLSearchParams({ sort: f.sort, limit: '24', offset: String(f.offset ?? 0) });
    if (f.q) qs.set('q', f.q);
    if (f.min != null) qs.set('min', String(f.min));
    if (f.max != null) qs.set('max', String(f.max));
    return request<{ items: GalleryItem[]; total: number }>('GET', `/api/gallery?${qs}`);
  },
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
