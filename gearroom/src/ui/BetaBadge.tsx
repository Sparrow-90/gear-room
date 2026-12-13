import './BetaBadge.css'

/** "BETA" tag next to the gearroom. wordmark: the app is a test version (course testing). */
export function BetaBadge() {
  return (
    <span className="beta-badge" title="Wersja testowa — mogą zdarzyć się błędy">
      BETA
    </span>
  )
}
