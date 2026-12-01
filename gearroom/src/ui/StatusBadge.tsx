import './shared.css';
import { statusLabel } from '../domain/selectors';
import type { AssetStatus } from '../domain/types';

export function StatusBadge({ status }: { status: AssetStatus }) {
  return (
    <span className="status-badge" data-status={status}>
      {statusLabel(status)}
    </span>
  );
}
