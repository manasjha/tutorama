export function requestUrlForPath(path: string, requestUrl: string) {
  const stagingSiteUrl = process.env.TUTORAMA_STAGING === "1" ? process.env.NEXT_PUBLIC_SITE_URL : undefined;
  return new URL(path, stagingSiteUrl || requestUrl);
}
