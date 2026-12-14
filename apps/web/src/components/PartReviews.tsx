import { useEffect, useState, type FormEvent } from 'react';
import { api, type Review, type Reviews, type User } from '../api';
import { AuthDialog } from './AuthDialog';

/** Five stars, filled up to `value` (rounded to the nearest half star). */
export function Stars({ value, size = 15 }: { value: number; size?: number }) {
  const half = Math.round(value * 2) / 2;
  return (
    <span className="stars" style={{ fontSize: size }} aria-label={`${value} out of 5 stars`} role="img">
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={half >= n ? 'on' : half >= n - 0.5 ? 'half' : ''} aria-hidden="true">★</span>
      ))}
    </span>
  );
}

/** Loads a part's reviews once; shared by the summary under the price and the reviews section. */
export function useReviews(slug: string) {
  const [reviews, setReviews] = useState<Reviews | null>(null);
  useEffect(() => {
    let alive = true;
    setReviews(null);
    api.reviews(slug).then((r) => alive && setReviews(r), () => alive && setReviews({ average: null, count: 0, counts: [0, 0, 0, 0, 0], items: [] }));
    return () => { alive = false; };
  }, [slug]);
  return [reviews, setReviews] as const;
}

const LABELS = ['Poor', 'Not great', 'OK', 'Good', 'Excellent'];

/** Star ratings and short write-ups from people who have used the part. */
export function PartReviews({ slug, reviews, onChange }: { slug: string; reviews: Reviews | null; onChange: (r: Reviews) => void }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [login, setLogin] = useState(false);
  useEffect(() => { api.me().then((r) => setUser(r.user), () => setUser(null)); }, []);

  const mine = reviews?.items.find((r) => r.mine) ?? null;
  const others = reviews?.items.filter((r) => !r.mine) ?? [];

  if (!reviews) return <div className="hint">Loading reviews…</div>;
  return (
    <div className="reviews">
      {reviews.count > 0 ? (
        <div className="rv-sum">
          <div className="rv-avg">
            <b>{reviews.average!.toFixed(1)}</b>
            <Stars value={reviews.average!} size={18} />
            <span className="hint">{reviews.count} review{reviews.count === 1 ? '' : 's'}</span>
          </div>
          <div className="rv-bars" aria-label="How many of each star">
            {[5, 4, 3, 2, 1].map((n) => (
              <div key={n} className="rv-bar">
                <span>{n}★</span>
                <span className="rv-track"><span style={{ width: `${(reviews.counts[n - 1]! / reviews.count) * 100}%` }} /></span>
                <span className="hint">{reviews.counts[n - 1]}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="hint">No reviews yet. If you've used this part, be the first to say how it went.</div>
      )}

      {user === null ? (
        <div className="row" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="hint">You need an account to write a review.</span>
          <button onClick={() => setLogin(true)}>Log in to write a review</button>
        </div>
      ) : user && (editing || !mine) ? (
        <ReviewForm
          slug={slug}
          mine={mine}
          onSaved={(r) => { onChange(r); setEditing(false); }}
          onCancel={mine ? () => setEditing(false) : undefined}
        />
      ) : null}

      {mine && !editing && <ReviewItem r={mine} onEdit={() => setEditing(true)} onDelete={async () => onChange(await api.deleteReview(slug))} />}
      {others.map((r) => <ReviewItem key={r.id} r={r} />)}

      {login && <AuthDialog onDone={(u) => { setUser(u); setLogin(false); api.reviews(slug).then(onChange, () => {}); }} onClose={() => setLogin(false)} />}
    </div>
  );
}

function ReviewItem({ r, onEdit, onDelete }: { r: Review; onEdit?: () => void; onDelete?: () => void }) {
  const edited = r.updatedAt.slice(0, 16) !== r.createdAt.slice(0, 16);
  return (
    <article className="rv-item">
      <div className="rv-head">
        <Stars value={r.rating} />
        <b>{r.mine ? 'Your review' : (r.author ?? 'A Pick Me Mate user')}</b>
        <span className="hint">{new Date(r.updatedAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}{edited ? ' (edited)' : ''}</span>
        {onEdit && <span className="rv-acts"><button className="ghost sm" onClick={onEdit}>Edit</button><button className="ghost sm" onClick={onDelete}>Delete</button></span>}
      </div>
      {r.body && <p>{r.body}</p>}
    </article>
  );
}

function ReviewForm({ slug, mine, onSaved, onCancel }: { slug: string; mine: Review | null; onSaved: (r: Reviews) => void; onCancel?: () => void }) {
  const [rating, setRating] = useState(mine?.rating ?? 0);
  const [hover, setHover] = useState(0);
  const [body, setBody] = useState(mine?.body ?? '');
  const [author, setAuthor] = useState(mine?.author ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rating) return setError('Choose a star rating first');
    setBusy(true);
    setError(null);
    try {
      onSaved(await api.writeReview(slug, { rating, body: body.trim() || undefined, author: author.trim() || undefined }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your review');
    } finally {
      setBusy(false);
    }
  };

  const shown = hover || rating;
  return (
    <form className="rv-form" onSubmit={submit}>
      <div className="rv-pick" role="radiogroup" aria-label="Your rating" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n === 1 ? '' : 's'}`}
            className={shown >= n ? 'on' : ''} onClick={() => setRating(n)} onMouseEnter={() => setHover(n)}
          >★</button>
        ))}
        <span className="hint">{shown ? LABELS[shown - 1] : 'Your rating'}</span>
      </div>
      <textarea rows={3} maxLength={1500} placeholder="What was it like to build with and use? (optional)" value={body} onChange={(e) => setBody(e.target.value)} aria-label="Your review" />
      <div className="row">
        <input type="text" maxLength={40} placeholder="Name to show (optional)" value={author} onChange={(e) => setAuthor(e.target.value)} aria-label="Name to show" />
        <button className="pri" disabled={busy}>{mine ? 'Save review' : 'Post review'}</button>
        {onCancel && <button type="button" onClick={onCancel}>Cancel</button>}
      </div>
      {error && <div className="chk bad" role="alert">{error}</div>}
    </form>
  );
}
