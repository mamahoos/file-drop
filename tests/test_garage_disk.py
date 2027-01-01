from app.services.garage_admin import disk_from_admin, strip_disk_secrets


def test_disk_from_admin_sums_capacity_and_bucket_bytes() -> None:
    used, assigned = disk_from_admin(
        layout={"roles": [{"capacity": 1_000_000_000}]},
        buckets=[{"bytes": 20}, {"bytes": 7}],
    )
    assert used == 27
    assert assigned == 1_000_000_000


def test_strip_disk_secrets_keeps_counts_drops_hosts() -> None:
    payload = strip_disk_secrets(
        {
            "used_bytes": 27,
            "assigned_bytes": 1_000_000_000,
            "ok": True,
            "node": "f022c66d",
            "hostname": "garage-1",
            "addr": "172.24.1.2:3901",
        }
    )
    assert payload == {"used_bytes": 27, "assigned_bytes": 1_000_000_000, "ok": True}
    blob = str(payload).lower()
    assert "hostname" not in blob
    assert "addr" not in blob
    assert "172." not in blob
