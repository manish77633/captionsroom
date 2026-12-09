$paths=@('/api/health','/api/local-preview/health')
foreach ($path in $paths) {
 $status=curl.exe -sS -o NUL -w '%{http_code}' ("http://localhost:3000"+$path)
 "$path HTTP $status"
}
git ls-files -- '.env*' '*/.env*' '*.pem' '*.key'
git check-ignore .env backend/.env worker/.env frontend/.env.local
docker version --format '{{.Server.Version}}'
