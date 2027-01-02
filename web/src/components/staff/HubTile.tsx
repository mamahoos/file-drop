import type { LucideIcon } from "lucide-react";

type HubTileProps = {
  icon: LucideIcon;
  label: string;
  lede: string;
  onClick: () => void;
};

export function HubTile({ icon: Icon, label, lede, onClick }: HubTileProps) {
  return (
    <button type="button" className="hub-tile" onClick={onClick}>
      <span className="hub-icon" aria-hidden="true">
        <Icon size={18} strokeWidth={2} />
      </span>
      <strong>{label}</strong>
      <span>{lede}</span>
    </button>
  );
}
