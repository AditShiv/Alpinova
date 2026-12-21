export const ADMIN_EMAIL = 'adityashiva19912021@gmail.com';

export function isAdminEmail(email?: string | null): boolean {
  return typeof email === 'string' && email.trim().toLowerCase() === ADMIN_EMAIL;
}

export function isAdminUser(
  user?: { email?: string | null; emailVerified?: boolean | null } | null
): boolean {
  return Boolean(user && user.emailVerified === true && isAdminEmail(user.email));
}
