import { useEffect, useState, useRef } from 'react';
import { useDialog } from '../lib/useDialog';
import { Link } from 'react-router-dom';
import { api, type SavedBuild } from '../api';
import { ShareDialog } from './ShareDialog';

export function BuildsDialog({ onClose }: { onClose: () => void }) {
  const [builds, setBuilds] = useState<SavedBuild[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sharing, setSharing] = useState<SavedBuild | null>(null);
  const load = () => api.myBuilds().then((r) => setBuilds(r.builds), (e) => setError(e instanceof Error ? e.message : 'Could not load builds'));
  useEffect(() => { void load(); }, []);

  const remove = async (b: SavedBuild) => {
    if (!window.confirm(`Delete "${b.name}"? Its share link will stop working.`)) return;
    try {
      await api.deleteBuild(b.slug);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete');
    }
  };

  const boxRef = useRef<HTMLDivElement>(null);
  useDialog(boxRef, onClose);

  if (sharing) return <ShareDialog build={sharing} onClose={() => setSharing(null)} onShared={() => void load()} />;

  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={boxRef} className="box narrow" role="dialog" aria-modal="true" aria-label="My builds">
        <div className="mh"><h2 style={{ margin: 0 }}>My builds</h2><button className="ghost icon" onClick={onClose} aria-label="Close" title="Close"><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg></button></div>
        {error && <div className="chk bad">{error}</div>}
        {!builds ? <div className="hint">Loading…</div> : builds.length === 0 ? <div className="hint">No saved builds yet. Use Save build while logged in.</div> : (
          <table>
            <tbody>
              {builds.map((b) => (
                <tr key={b.slug}>
                  <td>
                    <Link to={`/b/${b.slug}`} onClick={onClose}><b>{b.name}</b></Link>
                    <div className="hint">Updated {new Date(b.updatedAt).toLocaleString('en-AU')}</div>
                    {b.share.public && <div className="hint small"><Link to={`/builds/${b.slug}`} onClick={onClose}>In the gallery</Link> · ♥ {b.share.likes} · 👁 {b.share.views}</div>}
                  </td>
                  <td className="ac"><div className="row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}><button onClick={() => setSharing(b)}>{b.share.public ? 'Listing' : 'Share'}</button><button onClick={() => remove(b)}>Delete</button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
