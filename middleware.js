import { next, rewrite } from '@vercel/edge';

export const config = {
  matcher: '/',
};

export default function middleware(request) {
  const url = new URL(request.url);
  if (!url.searchParams.has('friend')) return next();
  return rewrite(new URL(`/api/friend${url.search}`, request.url));
}
