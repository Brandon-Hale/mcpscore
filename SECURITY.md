# Security policy

Please report vulnerabilities privately using GitHub's **Report a vulnerability** button on the Security tab of this repository. Do not open a public issue.

Areas of particular interest:

- Bypasses of the SSRF guard in `apps/api/src/lib/ssrf.ts`
- Ways to make the hosted scanner cause side effects on scanned servers
- Rule evasions that let a malicious server score well
