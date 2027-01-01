export type LinkLike = {
  is_active: boolean;
  expires_at: string | null;
  max_downloads: number | null;
  download_count: number;
};

export type LinkStatus = "revoked" | "expired" | "exhausted" | "open";

export function linkStatus(link: LinkLike): LinkStatus {
  if (!link.is_active) {
    return "revoked";
  }
  if (link.expires_at && new Date(link.expires_at).getTime() < Date.now()) {
    return "expired";
  }
  if (
    link.max_downloads != null &&
    link.download_count >= link.max_downloads
  ) {
    return "exhausted";
  }
  return "open";
}
