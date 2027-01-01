from __future__ import annotations

import os
import secrets
from collections.abc import Iterator
from pathlib import Path

from app.config import AppConfig, StorageConfig


class ObjectStorage:
    def backend_name(self) -> str:
        raise NotImplementedError

    def ping(self) -> None:
        raise NotImplementedError

    def put(self, key: str, data: bytes, content_type: str | None) -> str:
        raise NotImplementedError

    def open_path(self, location: str) -> Path | None:
        raise NotImplementedError

    def iter_bytes(
        self, location: str, start: int | None = None, end: int | None = None
    ) -> Iterator[bytes]:
        raise NotImplementedError

    def delete(self, location: str) -> None:
        raise NotImplementedError

    def new_key(self, filename: str) -> str:
        ext = Path(filename).suffix[:16]
        return f"{secrets.token_hex(16)}{ext}"


class LocalStorage(ObjectStorage):
    def __init__(self, root: Path) -> None:
        self.root = root
        self.root.mkdir(parents=True, exist_ok=True)

    def backend_name(self) -> str:
        return "local"

    def ping(self) -> None:
        if not self.root.exists() or not os.access(self.root, os.W_OK):
            raise PermissionError("upload dir not writable")

    def put(self, key: str, data: bytes, content_type: str | None) -> str:
        path = self.root / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return str(path)

    def open_path(self, location: str) -> Path | None:
        path = Path(location)
        if path.exists():
            return path
        return None

    def iter_bytes(
        self, location: str, start: int | None = None, end: int | None = None
    ) -> Iterator[bytes]:
        path = Path(location)
        with path.open("rb") as handle:
            if start:
                handle.seek(start)
            remaining = None if end is None else end - (start or 0) + 1
            while True:
                chunk_size = 64 * 1024
                if remaining is not None:
                    if remaining <= 0:
                        break
                    chunk_size = min(chunk_size, remaining)
                chunk = handle.read(chunk_size)
                if not chunk:
                    break
                if remaining is not None:
                    remaining -= len(chunk)
                yield chunk

    def delete(self, location: str) -> None:
        path = Path(location)
        if path.exists():
            path.unlink()


class S3Storage(ObjectStorage):
    def __init__(self) -> None:
        import boto3
        from botocore.config import Config

        self.bucket = StorageConfig.s3_bucket
        self.client = boto3.client(
            "s3",
            endpoint_url=StorageConfig.s3_endpoint,
            region_name=StorageConfig.s3_region,
            aws_access_key_id=StorageConfig.s3_access_key,
            aws_secret_access_key=StorageConfig.s3_secret_key,
            config=Config(
                signature_version="s3v4",
                s3={"addressing_style": "path"},
                connect_timeout=3,
                read_timeout=10,
                retries={"max_attempts": 2, "mode": "standard"},
            ),
        )

    def backend_name(self) -> str:
        return "s3"

    def ping(self) -> None:
        self.client.head_bucket(Bucket=self.bucket)

    def put(self, key: str, data: bytes, content_type: str | None) -> str:
        extra = {}
        if content_type:
            extra["ContentType"] = content_type
        self.client.put_object(Bucket=self.bucket, Key=key, Body=data, **extra)
        return f"s3://{self.bucket}/{key}"

    def open_path(self, location: str) -> Path | None:
        return None

    def _key(self, location: str) -> str:
        prefix = f"s3://{self.bucket}/"
        if location.startswith(prefix):
            return location[len(prefix) :]
        return location

    def iter_bytes(
        self, location: str, start: int | None = None, end: int | None = None
    ) -> Iterator[bytes]:
        kwargs: dict = {"Bucket": self.bucket, "Key": self._key(location)}
        if start is not None:
            stop = "" if end is None else str(end)
            kwargs["Range"] = f"bytes={start}-{stop}"
        obj = self.client.get_object(**kwargs)
        body = obj["Body"]
        while True:
            chunk = body.read(64 * 1024)
            if not chunk:
                break
            yield chunk

    def delete(self, location: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=self._key(location))


def get_storage() -> ObjectStorage:
    if StorageConfig.backend.lower() == "s3":
        return S3Storage()
    return LocalStorage(Path(AppConfig.upload_dir))
