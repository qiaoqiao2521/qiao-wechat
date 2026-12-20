#!/usr/bin/env bash
set -euo pipefail

SOURCE_PATH="${BASH_SOURCE[0]}"
while [[ -L "${SOURCE_PATH}" ]]; do
  SOURCE_DIR="$(cd -P "$(dirname "${SOURCE_PATH}")" && pwd)"
  SOURCE_PATH="$(readlink "${SOURCE_PATH}")"
  [[ "${SOURCE_PATH}" != /* ]] && SOURCE_PATH="${SOURCE_DIR}/${SOURCE_PATH}"
done
ROOT_DIR="$(cd -P "$(dirname "${SOURCE_PATH}")/.." && pwd)"
STUDIO_ENV_FILE="${QIAO_STUDIO_ENV_FILE:-${XDG_CONFIG_HOME:-${HOME}/.config}/qiao-wechat/studio.env}"
if [[ -f "${STUDIO_ENV_FILE}" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "${STUDIO_ENV_FILE}"
  set +a
fi
VENV_UVICORN="${ROOT_DIR}/.venv/bin/uvicorn"
HOST="${QIAO_STUDIO_HOST:-127.0.0.1}"
PORT="${QIAO_STUDIO_PORT:-8790}"
RUN_DIR="${ROOT_DIR}/.run"
PID_FILE="${RUN_DIR}/local_studio.pid"
LOG_FILE="${RUN_DIR}/local_studio.log"

if [[ ! -x "${VENV_UVICORN}" ]]; then
  echo "ERROR: ${VENV_UVICORN} not found. Run 'uv venv --python 3.12 .venv && uv pip install -e .[dev] premailer' in ${ROOT_DIR}." >&2
  exit 1
fi

case "${1:-}" in
  --bg|--background)
    mkdir -p "${RUN_DIR}"
    if [[ -f "${PID_FILE}" ]]; then
      OLD_PID="$(cat "${PID_FILE}" 2>/dev/null || true)"
      if [[ -n "${OLD_PID}" ]] && kill -0 "${OLD_PID}" 2>/dev/null; then
        echo "qiao-wechat local studio already running (PID=${OLD_PID}) at http://${HOST}:${PORT}/"
        exit 0
      fi
    fi
    cd "${ROOT_DIR}"
    nohup "${VENV_UVICORN}" qiao_wechat.local_studio:app \
      --host "${HOST}" --port "${PORT}" \
      >>"${LOG_FILE}" 2>&1 </dev/null &
    NEW_PID=$!
    echo "${NEW_PID}" > "${PID_FILE}"
    for _ in $(seq 1 30); do
      if curl -fsS "http://${HOST}:${PORT}/api/health" >/dev/null 2>&1; then
        echo "qiao-wechat local studio started (PID=${NEW_PID}) at http://${HOST}:${PORT}/"
        exit 0
      fi
      sleep 0.2
    done
    echo "ERROR: qiao-wechat local studio failed to become healthy on http://${HOST}:${PORT}/. Check ${LOG_FILE}" >&2
    exit 1
    ;;
  --stop)
    if [[ -f "${PID_FILE}" ]]; then
      OLD_PID="$(cat "${PID_FILE}" 2>/dev/null || true)"
      if [[ -n "${OLD_PID}" ]] && kill -0 "${OLD_PID}" 2>/dev/null; then
        kill "${OLD_PID}"
        rm -f "${PID_FILE}"
        echo "Stopped qiao-wechat local studio (PID=${OLD_PID})"
        exit 0
      fi
      rm -f "${PID_FILE}"
    fi
    echo "qiao-wechat local studio is not running."
    ;;
  --status)
    if curl -fsS "http://${HOST}:${PORT}/api/health"; then
      echo ""
      exit 0
    fi
    echo "qiao-wechat local studio is not reachable at http://${HOST}:${PORT}/" >&2
    exit 1
    ;;
  "")
    cd "${ROOT_DIR}"
    exec "${VENV_UVICORN}" qiao_wechat.local_studio:app --host "${HOST}" --port "${PORT}"
    ;;
  *)
    echo "Usage: $0 [--bg|--stop|--status]" >&2
    exit 2
    ;;
esac
