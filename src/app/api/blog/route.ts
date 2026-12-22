import { type NextRequest } from "next/server";
import { getPublishedBlogPosts } from "@/lib/catalog/service";
import { resolveRequestId, secureJsonResponse } from "@/lib/security/session";

export async function GET(request: NextRequest) {
  const requestId = resolveRequestId(request);
  const posts = await getPublishedBlogPosts();
  return secureJsonResponse({ posts }, { requestId });
}
