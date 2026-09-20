import { DEFAULT_PUBLIC_ORIGIN } from "./verdict";

/** Origin used in copy-paste workflows and gate URLs. */
export function publicGateOrigin(): string {
  return process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "") || DEFAULT_PUBLIC_ORIGIN;
}

export function keelGateWorkflowYaml(origin: string = publicGateOrigin()): string {
  return `name: Keel gate
on: [push, pull_request]

jobs:
  keel:
    name: Launch gate
    runs-on: ubuntu-latest
    steps:
      - name: Fail on P0 blockers
        env:
          KEEL_ORIGIN: ${origin}
        run: |
          set -euo pipefail
          OWNER="\${GITHUB_REPOSITORY%%/*}"
          REPO="\${GITHUB_REPOSITORY#*/}"
          RESP="\$(curl -sS "\${KEEL_ORIGIN}/api/gate?owner=\${OWNER}&repo=\${REPO}")"
          echo "\$RESP"
          LAUNCH="\$(printf '%s' "\$RESP" | python3 -c "import json,sys; print(json.load(sys.stdin).get('launch') or '')")"
          if [ "\$LAUNCH" != "go" ]; then
            echo "Keel launch gate: NO-GO"
            printf '%s' "\$RESP" | python3 -c "import json,sys
d=json.load(sys.stdin)
for b in d.get('blockers') or []:
    print('-', b.get('title') or b.get('id') or 'blocker')
"
            exit 1
          fi
          echo "Keel launch gate: GO"
`;
}
