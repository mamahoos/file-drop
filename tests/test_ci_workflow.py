from pathlib import Path

WORKFLOW = Path(__file__).resolve().parents[1] / ".github/workflows/ci.yml"


def test_ci_runs_quality_and_image_gates() -> None:
    text = WORKFLOW.read_text()
    assert "\n  quality:\n" in text
    assert "\n  image:\n" in text
    assert "ruff check" in text
    assert "pip-audit" in text
    assert "docker build -t fus:ci ." in text
    assert "poetry lock" in text
    assert "permissions:" in text
    assert "contents: read" in text


def test_ci_publishes_ghcr_and_github_release_from_main() -> None:
    text = WORKFLOW.read_text()
    assert "\n  publish:\n" in text
    assert "ghcr.io/${{ github.repository }}" in text
    assert "docker push" in text
    assert "gh release create" in text
    assert "--notes-file docs/CHANGELOG.md" in text
    assert "github.ref == 'refs/heads/main'" in text
    assert "--provenance=false" in text
    assert "--sbom=false" in text
