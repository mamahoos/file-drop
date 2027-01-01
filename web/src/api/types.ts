export type Me = {
  id: number;
  username: string;
  role: string;
  allow_uploads: boolean;
  max_file_size_bytes: number;
  effective_mime_types: string;
  allowed_mime_types: string | null;
  uploaded_bytes: number;
  upload_count: number;
  upload_quota_bytes: number | null;
  upload_quota_count: number | null;
};

export type TokenResponse = {
  access_token: string;
  token_type: string;
};

export type InvitePublic = {
  role: string;
  upload_quota_bytes: number | null;
  upload_quota_count: number | null;
  allowed_mime_types: string | null;
  expires_at: string | null;
  valid: boolean;
};

export type StoredFile = {
  id: number;
  filename: string;
  size_bytes: number;
  mime_type: string | null;
  created_at: string;
  uploader_id: number | null;
  uploader_username: string | null;
};

export type DownloadLink = {
  id: number;
  token: string;
  download_url: string;
  expires_at: string | null;
  max_downloads: number | null;
  download_count: number;
  is_active: boolean;
  has_password: boolean;
};

export type UserRecord = {
  id: number;
  username: string;
  email: string | null;
  role: string;
  is_active: boolean;
  upload_quota_bytes: number | null;
  upload_quota_count: number | null;
  uploaded_bytes: number;
  upload_count: number;
  allowed_mime_types: string | null;
};

export type InviteRecord = {
  id: number;
  token: string;
  role: string;
  upload_quota_bytes: number | null;
  upload_quota_count: number | null;
  allowed_mime_types: string | null;
  expires_at: string | null;
  used_at: string | null;
  used_by_username: string | null;
  is_revoked: boolean;
  status: string;
  invite_path: string;
};

export type FileUploadResponse = {
  file: {
    id: number;
    filename: string;
    size_bytes: number;
  };
  download_link: {
    token: string;
    has_password: boolean;
    max_downloads: number | null;
  };
};
