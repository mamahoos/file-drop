export type Me = {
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
