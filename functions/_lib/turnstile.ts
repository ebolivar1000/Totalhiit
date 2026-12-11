export async function verifyTurnstileToken(params: {
  token?: string;
  secret?: string;
  remoteIp?: string;
  requestUrl: string;
  allowedHostnames: string[];
}): Promise<boolean> {
  const { token, secret, remoteIp, requestUrl, allowedHostnames } = params;
  if (!secret || !secret.trim()) return true;
  if (typeof token !== 'string' || token.length === 0 || token.length > 2048) return false;

  const reqHost = new URL(requestUrl).hostname;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({
        secret: secret.trim(),
        response: token,
        remoteip: remoteIp || '',
      }),
    });
    if (!res.ok) return false;
    const result = (await res.json()) as { success?: boolean; hostname?: string };
    if (!result?.success || !result.hostname) return false;

    if (reqHost === 'localhost' || reqHost === '127.0.0.1') {
      return result.hostname === 'localhost' || result.hostname === '127.0.0.1';
    }
    return allowedHostnames.some((pattern) =>
      pattern.startsWith('*.')
        ? result.hostname!.endsWith(pattern.slice(1))
        : result.hostname === pattern
    );
  } catch {
    return false;
  }
}
