# SECURITY

Use HTTPS, private storage, explicit allowed origin, hashed credentials and expiring signed media links. Review [Gemini data use terms](https://aistudio.google.com/docs/terms) before sending confidential material.

Browser tabs store a random session scope in sessionStorage. Authentication uses HttpOnly cookies scoped to that API path, with the scope also checked on access and refresh. The scope is not a credential. The unscoped API remains available for existing API clients.
