# Security policy

## Intended deployment model

1.777 Casting Director is designed as a **local-first studio** run on your own machine (or a trusted private LAN via `ALLOWED_HOSTS`). It does not include user authentication or multi-tenant isolation, so you should not expose it directly to the public internet without placing an authentication layer in front of it.

Built-in local hardening includes:

- **Server-side API keys**: `OPENAI_API_KEY`, `FAL_API_KEY`, `REPLICATE_API_TOKEN`, `PIKA_API_KEY`, and `SUNRA_API_KEY` are read only in Next.js server routes and never sent to the browser. Optional provider keys (fal, Replicate, Pika API, Sunra) entered in the top-bar UI is stored server-side with `0600` file permissions in the user's local config directory (`~/.config/1.777-casting-director/credentials.json`) and only non-sensitive masked status metadata is returned to the client.
- **Isolated optional `codex app-server` subprocess**: When the optional `codex` provider is used, `CODEX_BIN` is resolved strictly server-side (`shell: false`), launched in an empty `0700` temporary working directory with external MCP servers and built-in shell tools disabled (`mcp_servers={}`, `features.shell_tool=false`, `features.unified_exec=false`), ephemeral `read-only` threads (`approvalPolicy: "never"`), automatic denial of any unexpected host approval/elicitation requests, per-turn temp image cleanup, and fail-fast error handling without exposing credentials or filesystem paths to the client.
- **Host, Origin, and Content-Type checks**: Every JSON API route validates `Content-Type: application/json`, `Host` against loopback (or `ALLOWED_HOSTS`), `Sec-Fetch-Site`, and `Origin` to block cross-site requests and DNS rebinding (and `GET /api/agent-provider` and `/api/provider-keys` and `/api/provider-balances` enforce the same `Host`, `Sec-Fetch-Site`, and `Origin` checks).
- **Media SSRF allowlist**: Remote media downloads and client media rendering are restricted to trusted provider hosts (`fal.ai`, `fal.media`, `replicate.com`, `replicate.delivery`, `pika.art`, `sunra.ai`) plus local `/generated/` files.
- **Security headers**: Responses include a Content Security Policy, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, and a restrictive `Permissions-Policy`.

## Reporting a vulnerability

If you find a security issue, please do not open a public GitHub issue. Instead, report it privately using one of these channels:

1. **GitHub Security Advisories**: Open a private advisory on the [repository Security tab](https://github.com/httpstersk/1.777-casting-director/security/advisories/new).
2. **Email**: Send details (affected files, reproduction steps, and impact) to `hello@1777.studio`.

You can expect an acknowledgment within a few days, and we will coordinate a fix before public disclosure.
