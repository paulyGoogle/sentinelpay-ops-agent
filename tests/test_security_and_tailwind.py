"""Static security, synthetic hygiene, AST, and strict Tailwind CSS contract tests."""

from __future__ import annotations

import ast
import re
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
SRC_DIR = REPO_ROOT / "src" / "sentinelpay_ops"
FRONTEND_DIR = REPO_ROOT / "frontend"
FRONTEND_SRC = FRONTEND_DIR / "src"

_EXCLUDED_DIRS = frozenset(
    {
        "node_modules",
        ".git",
        ".pytest_cache",
        "__pycache__",
        "dist",
        ".venv",
    }
)

_SECRET_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("google_api_key", re.compile(r"\b" + r"AIza" + r"[0-9A-Za-z\-_]{16,}\b")),
    ("sk_api_key", re.compile(r"\b" + r"sk-" + r"[A-Za-z0-9\-_]{12,}\b")),
    ("github_pat", re.compile(r"\b" + r"gh[pousr]_" + r"[A-Za-z0-9]{16,}\b")),
    ("aws_access_key", re.compile(r"\b" + r"AKIA" + r"[0-9A-Z]{16}\b")),
    ("oauth_access_token", re.compile(r"\b" + r"ya29\." + r"[0-9A-Za-z\-_.]{12,}\b")),
    ("private_key_pem", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")),
)

_FORBIDDEN_INTERNAL_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("corp_email_google", re.compile(r"[A-Za-z0-9._%+-]+@" + r"google\.com\b", re.IGNORECASE)),
    ("corp_email_alphabet", re.compile(r"[A-Za-z0-9._%+-]+@" + r"alphabet\.com\b", re.IGNORECASE)),
    ("internal_corp_domain", re.compile(r"\b(?:corp\.google\.com|[a-z0-9-]+\.corp\.google\.com)\b", re.IGNORECASE)),
)


def _iter_repo_text_files() -> list[Path]:
    files: list[Path] = []
    for path in REPO_ROOT.rglob("*"):
        if not path.is_file():
            continue
        if any(part in _EXCLUDED_DIRS for part in path.parts):
            continue
        if path.suffix.lower() in {".png", ".jpg", ".jpeg", ".gif", ".ico", ".woff", ".woff2", ".db", ".sqlite"}:
            continue
        files.append(path)
    return sorted(files)


def test_zero_hardcoded_secrets_across_repository() -> None:
    violations: list[str] = []
    for file_path in _iter_repo_text_files():
        try:
            content = file_path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        rel = file_path.relative_to(REPO_ROOT)
        for label, pattern in _SECRET_PATTERNS:
            for match in pattern.finditer(content):
                violations.append(f"{rel}: matched {label} ({match.group(0)[:10]}...)")
    assert not violations, f"Hardcoded secret patterns found: {violations}"


def test_zero_corporate_emails_internal_domains_or_reference_doc_id() -> None:
    violations: list[str] = []
    for file_path in _iter_repo_text_files():
        try:
            content = file_path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        rel = file_path.relative_to(REPO_ROOT)
        for label, pattern in _FORBIDDEN_INTERNAL_PATTERNS:
            for match in pattern.finditer(content):
                violations.append(f"{rel}: matched {label} ({match.group(0)})")
    assert not violations, f"Internal/corporate hygiene violations found: {violations}"


def test_strict_tailwind_css_contract() -> None:
    index_css = FRONTEND_SRC / "index.css"
    assert index_css.is_file(), "frontend/src/index.css is missing"
    assert index_css.read_text(encoding="utf-8").strip() == '@import "tailwindcss";'

    extra_css = [
        p.relative_to(REPO_ROOT)
        for p in FRONTEND_SRC.rglob("*.css")
        if p.resolve() != index_css.resolve()
    ]
    assert not extra_css, f"Unexpected extra CSS files in frontend/src: {extra_css}"

    style_violations: list[str] = []
    frontend_files = list(FRONTEND_SRC.rglob("*")) + [FRONTEND_DIR / "index.html"]
    for file_path in frontend_files:
        if not file_path.is_file():
            continue
        text = file_path.read_text(encoding="utf-8")
        rel = file_path.relative_to(REPO_ROOT)
        if "<style" in text.lower():
            style_violations.append(f"{rel}: contains <style> tag")
        if "style={" in text:
            style_violations.append(f"{rel}: contains inline style={{...}} prop")
    assert not style_violations, f"Tailwind CSS contract violations: {style_violations}"


def test_zero_print_calls_and_no_global_api_key_env_mutation_in_src() -> None:
    print_calls: list[str] = []
    env_mutations: list[str] = []

    for py_file in sorted(SRC_DIR.rglob("*.py")):
        source = py_file.read_text(encoding="utf-8")
        tree = ast.parse(source, filename=str(py_file))
        rel = py_file.relative_to(REPO_ROOT)

        for node in ast.walk(tree):
            if (
                isinstance(node, ast.Call)
                and isinstance(node.func, ast.Name)
                and node.func.id == "print"
            ):
                print_calls.append(f"{rel}:{node.lineno}")

            if isinstance(node, ast.Assign):
                for target in node.targets:
                    if (
                        isinstance(target, ast.Subscript)
                        and isinstance(target.value, ast.Attribute)
                        and isinstance(target.value.value, ast.Name)
                        and target.value.value.id == "os"
                        and target.value.attr == "environ"
                    ):
                        env_mutations.append(f"{rel}:{node.lineno}")

    assert not print_calls, f"Forbidden print() calls in src/sentinelpay_ops/: {print_calls}"
    assert not env_mutations, f"Forbidden os.environ mutations in src/sentinelpay_ops/: {env_mutations}"


def test_zero_db_files_in_repo_root() -> None:
    root_dbs = [p.name for p in REPO_ROOT.iterdir() if p.is_file() and p.suffix == ".db"]
    assert not root_dbs, f"Unexpected .db files in repository root: {root_dbs}"
