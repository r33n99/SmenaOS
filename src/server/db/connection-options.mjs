// postgres.js sslmode=require encrypts without authenticating the server.
// Remote databases always use Node's CA and hostname verification.
export function databaseTls(url) {
  const host = new URL(url).hostname;
  return ['localhost', '127.0.0.1', '[::1]'].includes(host)
    ? {}
    : { ssl: { rejectUnauthorized: true } };
}
