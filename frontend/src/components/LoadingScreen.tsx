export default function LoadingScreen() {
  return (
    <div className="app-loading" role="status" aria-live="polite">
      <div className="app-loading__mark" aria-hidden="true">
        <span className="app-loading__ring" />
        <span className="app-loading__center" />
      </div>
      <div className="app-loading__label">লোড হচ্ছে…</div>
      <div className="app-loading__dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}
