#!/usr/bin/env bash
# Commit dan push perubahan ke origin main secara otomatis.
# Hanya berjalan jika npm run lint lolos.
set -u

cd "$(dirname "$0")/.." || exit 0

# Jangan berjalan saat operasi git lain sedang berlangsung.
if [ -d .git/rebase-merge ] || [ -d .git/rebase-apply ] || [ -f .git/MERGE_HEAD ]; then
  exit 0
fi

if ! git remote get-url origin >/dev/null 2>&1; then
  exit 0
fi

git fetch origin main >/dev/null 2>&1 || exit 0

dirty=0
if ! git diff --quiet || ! git diff --cached --quiet || [ -n "$(git ls-files --others --exclude-standard)" ]; then
  dirty=1
fi

if [ "$dirty" -eq 1 ]; then
  if ! npm run lint >/dev/null 2>&1; then
    echo "[auto-push] lint gagal; perubahan belum di-commit." >&2
    exit 0
  fi

  git add -A
  if git diff --cached --quiet; then
    exit 0
  fi

  stamp=$(date '+%Y-%m-%d %H:%M')
  git commit -m "chore: pembaruan otomatis $stamp" -m "🤖 Generated with Codebuff
Co-Authored-By: Codebuff <noreply@codebuff.com>" >/dev/null 2>&1 || exit 0
fi

ahead=$(git rev-list --count origin/main..HEAD 2>/dev/null || echo 0)
behind=$(git rev-list --count HEAD..origin/main 2>/dev/null || echo 0)

if [ "$ahead" -gt 0 ]; then
  if [ "$behind" -gt 0 ]; then
    if ! git pull --rebase --autostash origin main >/dev/null 2>&1; then
      git rebase --abort >/dev/null 2>&1 || true
      echo "[auto-push] gagal sinkron dengan origin/main; push ditunda." >&2
      exit 0
    fi
  fi
  if ! git push origin main >/dev/null 2>&1; then
    echo "[auto-push] push gagal; akan dicoba lagi saat perubahan berikutnya." >&2
  fi
fi

exit 0
